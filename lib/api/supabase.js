// Supabase backend. Reads go through row-level security (see
// supabase/migrations); creating a Pact calls the `create_pact` database
// function so the Pact, its milestones and its breaks save together or not at all.

import { ApiError, looksLikeNetworkError } from './errors.js';
import { todayString } from '../pact/dates.js';
import {
  LOCATION_LABEL, clockString, nextSessionLabel, pickDueSession, sessionTimeLabel, weekOf,
} from '../checkin/sessions.js';
import { messageBody, upcomingPact } from '../chat/model.js';

const STATUS_BY_MODE = { current: 'pending', match: 'matching', invite: 'invited' };
const MESSAGE_COLUMNS = 'id, sender_id, recipient_id, body, created_at';

export function toProfile(row) {
  return {
    id: row.id,
    displayName: row.display_name,
    year: row.year,
    major: row.major,
    goals: row.goals ?? [],
    preferredTimes: row.preferred_times ?? [],
    partnerPreference: row.partner_preference ?? 'match',
    studyFormat: row.study_format,
    checkinFreq: row.checkin_freq,
    pressure: row.pressure,
  };
}

function toCheckIn(row) {
  return {
    id: row.id,
    created_at: row.created_at,
    kind: row.kind,
    attendance: row.attendance,
    tasks: row.tasks ?? [],
    note: row.note,
    photo_name: null, // photos aren't uploaded yet
  };
}

async function requireUser(supabase, message) {
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth?.user) throw new ApiError('auth', message, authError);
  return auth.user.id;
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

    /**
     * Everything the Check-in screen needs. Same shape as the demo backend:
     * { pact, partner, session, partnerCheckIn, milestone, tasks, myCheckIn },
     * with `pact: null` when there is no active Pact and `session: null`
     * (plus `nextSession`) when no session has started yet.
     */
    async loadCheckInContext(today = todayString(), clock = clockString()) {
      const loadMessage = "Couldn't load your check-in.";
      try {
        const userId = await requireUser(supabase, 'Sign in to check in.');

        // Row-level security only returns Pacts this user is part of.
        const { data: pacts, error: pactError } = await supabase
          .from('pacts')
          .select('id, name, start_date, length_weeks, creator_id, partner_id')
          .eq('status', 'active');
        if (pactError) throw pactError;
        if (pacts.length === 0) return { pact: null, partner: null, session: null };
        const pactIds = pacts.map((p) => p.id);

        // A few recent sessions are enough to find the latest one that has started.
        const { data: recent, error: sessionError } = await supabase
          .from('sessions')
          .select('id, pact_id, session_date, start_time, end_time, location_type, planned_tasks')
          .in('pact_id', pactIds)
          .lte('session_date', today)
          .order('session_date', { ascending: false })
          .order('start_time', { ascending: false })
          .limit(6);
        if (sessionError) throw sessionError;
        const due = pickDueSession(recent, today, clock);

        const pactRow = pacts.find((p) => p.id === due?.pact_id) ?? pacts[0];
        const partnerId = pactRow.creator_id === userId ? pactRow.partner_id : pactRow.creator_id;
        let partner = null;
        if (partnerId) {
          const { data: partnerRow, error: partnerError } = await supabase
            .from('profiles')
            .select('id, display_name')
            .eq('id', partnerId)
            .maybeSingle();
          if (partnerError) throw partnerError;
          if (partnerRow) partner = { id: partnerRow.id, displayName: partnerRow.display_name };
        }
        // A Pact row can outlive its partner's account; keep the screen usable.
        partner ??= { id: null, displayName: 'Your partner' };

        if (!due) {
          const { data: upcoming, error: upcomingError } = await supabase
            .from('sessions')
            .select('session_date, start_time, end_time')
            .in('pact_id', pactIds)
            .gte('session_date', today)
            .order('session_date', { ascending: true })
            .order('start_time', { ascending: true })
            .limit(1);
          if (upcomingError) throw upcomingError;
          return {
            pact: { id: pactRow.id, name: pactRow.name, week: 1, lengthWeeks: pactRow.length_weeks },
            partner,
            session: null,
            nextSession: upcoming[0] ? nextSessionLabel(upcoming[0]) : null,
          };
        }

        const week = weekOf(pactRow.start_date, due.session_date);
        const [checkIns, milestones] = await Promise.all([
          supabase.from('check_ins')
            .select('id, user_id, kind, attendance, tasks, note, created_at')
            .eq('session_id', due.id),
          supabase.from('pact_milestones')
            .select('title')
            .eq('pact_id', pactRow.id)
            .eq('week', week)
            .limit(1),
        ]);
        if (checkIns.error) throw checkIns.error;
        if (milestones.error) throw milestones.error;

        const mine = checkIns.data.find((c) => c.user_id === userId);
        const theirs = checkIns.data.find((c) => c.user_id !== userId);

        return {
          pact: { id: pactRow.id, name: pactRow.name, week, lengthWeeks: pactRow.length_weeks },
          partner,
          partnerCheckIn: theirs ? { at: theirs.created_at, kind: theirs.kind } : null,
          session: {
            id: due.id,
            date: due.session_date,
            timeLabel: sessionTimeLabel(due),
            location: LOCATION_LABEL[due.location_type] ?? due.location_type,
            status: 'due',
          },
          milestone: milestones.data[0]?.title ?? null,
          tasks: (due.planned_tasks ?? []).map((title, i) => ({ id: `task-${i}`, title, done: false })),
          myCheckIn: mine ? toCheckIn(mine) : null,
        };
      } catch (error) {
        throw fail(error, loadMessage);
      }
    },

    async submitCheckIn(payload) {
      const saveMessage = "Couldn't submit your check-in.";
      try {
        const userId = await requireUser(supabase, 'Sign in to check in.');
        const { data, error } = await supabase
          .from('check_ins')
          .insert({
            session_id: payload.session_id,
            user_id: userId,
            kind: payload.kind,
            attendance: payload.attendance,
            tasks: payload.tasks,
            note: payload.note,
            // payload.photo_name is not stored: there is no photo upload yet.
          })
          .select('id, kind, attendance, tasks, note, created_at')
          .single();
        if (error) {
          // 23505 = unique (session_id, user_id): already checked in elsewhere.
          if (error.code === '23505') {
            throw new ApiError('server', "You've already checked in for this session. Reload to see it.", error);
          }
          throw error;
        }
        return toCheckIn(data);
      } catch (error) {
        throw fail(error, `${saveMessage} Try again.`);
      }
    },

    async undoCheckIn(sessionId) {
      try {
        const userId = await requireUser(supabase, 'Sign in to check in.');
        const { error } = await supabase
          .from('check_ins')
          .delete()
          .eq('session_id', sessionId)
          .eq('user_id', userId);
        if (error) throw error;
      } catch (error) {
        throw fail(error, "Couldn't undo your check-in. Try again.");
      }
    },
  };
}
