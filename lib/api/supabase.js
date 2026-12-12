// Supabase backend. Reads go through row-level security (see
// supabase/migrations); creating a Pact calls the `create_pact` database
// function so the Pact, its milestones and its breaks save together or not at all.

import { ApiError, looksLikeNetworkError } from './errors.js';
import { messageBody, upcomingPact } from '../chat/model.js';
import { todayString } from '../pact/dates.js';

const STATUS_BY_MODE = { current: 'pending', match: 'matching', invite: 'invited' };
const MESSAGE_COLUMNS = 'id, sender_id, recipient_id, body, created_at';

function toProfile(row) {
  return {
    id: row.id,
    displayName: row.display_name,
    year: row.year,
    major: row.major,
    goals: row.goals ?? [],
    preferredTimes: row.preferred_times ?? [],
    studyFormat: row.study_format,
    checkinFreq: row.checkin_freq,
    pressure: row.pressure,
  };
}

function fail(error, fallbackMessage) {
  if (error instanceof ApiError) return error;
  if (looksLikeNetworkError(error)) {
    return new ApiError('network', `${fallbackMessage} Check your connection and try again.`, error);
  }
  return new ApiError('server', fallbackMessage, error);
}

async function loadCurrentPartner(supabase, userId) {
  const { data: links, error: linkError } = await supabase
    .from('partnerships')
    .select('partner_id')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .order('partner_id')
    .limit(1);
  if (linkError) throw linkError;
  if (!links.length) return null;

  const { data: partner, error: partnerError } = await supabase
    .from('profiles')
    .select('id, display_name, year, major')
    .eq('id', links[0].partner_id)
    .maybeSingle();
  if (partnerError) throw partnerError;
  if (!partner) return null;

  return { id: partner.id, displayName: partner.display_name, year: partner.year, major: partner.major };
}

function pairFilter(first, second, userId, partnerId) {
  return `and(${first}.eq.${userId},${second}.eq.${partnerId}),and(${first}.eq.${partnerId},${second}.eq.${userId})`;
}

async function loadMessages(supabase, userId, partnerId) {
  const messages = [];
  const pageSize = 100;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from('chat_messages')
      .select(MESSAGE_COLUMNS)
      .or(pairFilter('sender_id', 'recipient_id', userId, partnerId))
      .order('created_at')
      .order('id')
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    messages.push(...data);
    if (data.length < pageSize) return messages;
  }
}

export function createSupabaseApi(supabase) {
  return {
    mode: 'supabase',

    async loadCreatePactContext() {
      const loadMessage = "Couldn't load your Pact settings.";
      try {
        const { data: auth, error: authError } = await supabase.auth.getUser();
        if (authError || !auth?.user) {
          throw new ApiError('auth', 'Sign in to create a Pact.', authError);
        }
        const userId = auth.user.id;

        const { data: profileRow, error: profileError } = await supabase
          .from('profiles')
          .select('id, display_name, year, major, goals, preferred_times, study_format, checkin_freq, pressure')
          .eq('id', userId)
          .maybeSingle();
        if (profileError) throw profileError;
        if (!profileRow) {
          throw new ApiError('server', "We couldn't find your Profile. Set it up first, then come back.");
        }

        const currentPartner = await loadCurrentPartner(supabase, userId);
        return { profile: toProfile(profileRow), currentPartner };
      } catch (error) {
        throw fail(error, loadMessage);
      }
    },

    async loadChat() {
      try {
        const { data: auth, error: authError } = await supabase.auth.getUser();
        if (authError && looksLikeNetworkError(authError)) throw authError;
        if (authError && authError.name !== 'AuthSessionMissingError' && ![401, 403].includes(authError.status)) {
          throw authError;
        }
        if (!auth?.user) throw new ApiError('auth', 'Sign in to open Chat.');

        const userId = auth.user.id;
        const partner = await loadCurrentPartner(supabase, userId);
        if (!partner) return { userId, partner, messages: [], pact: null };

        const [messages, pacts] = await Promise.all([
          loadMessages(supabase, userId, partner.id),
          supabase
            .from('pacts')
            .select('name, status, start_date, end_date, length_weeks, times, location_type, pact_breaks(start_date, end_date)')
            .or(pairFilter('creator_id', 'partner_id', userId, partner.id))
            .in('status', ['pending', 'active'])
            .gte('end_date', todayString()),
        ]);

        return {
          userId,
          partner,
          messages,
          pact: pacts.error ? null : upcomingPact(pacts.data),
          pactUnavailable: Boolean(pacts.error),
        };
      } catch (error) {
        throw fail(error, "Couldn't load the conversation.");
      }
    },

    async sendMessage(message) {
      const body = messageBody(message.body);
      if (!body) throw new ApiError('server', 'Enter a message of 1–2,000 characters.');
      try {
        // Retrying the same ID after a lost response leaves the original row intact.
        const { data, error } = await supabase
          .from('chat_messages')
          .upsert({ ...message, body }, { onConflict: 'id', ignoreDuplicates: true, defaultToNull: false })
          .select(MESSAGE_COLUMNS)
          .maybeSingle();
        if (error) throw error;
        if (data) return data;

        const previous = await supabase
          .from('chat_messages')
          .select(MESSAGE_COLUMNS)
          .eq('id', message.id)
          .eq('sender_id', message.sender_id)
          .eq('recipient_id', message.recipient_id)
          .maybeSingle();
        if (previous.error) throw previous.error;
        if (previous.data?.body !== body) throw new Error('Message could not be verified.');
        return previous.data;
      } catch (error) {
        throw fail(error, "Couldn't send the message.");
      }
    },

    async createPact(payload) {
      try {
        const { data, error } = await supabase.rpc('create_pact', { p: payload });
        if (error) {
          // P0001 = a message raised on purpose inside create_pact; show it.
          if (error.code === 'P0001' && error.message) {
            throw new ApiError('server', `Couldn't send. ${error.message}`, error);
          }
          throw error;
        }
        return { id: data, status: STATUS_BY_MODE[payload.partner_mode] };
      } catch (error) {
        throw fail(error, "Couldn't send. Try again.");
      }
    },
  };
}
