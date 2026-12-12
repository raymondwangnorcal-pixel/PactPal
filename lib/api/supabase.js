// Supabase backend. Reads go through row-level security (see
// supabase/migrations); creating a Pact calls the `create_pact` database
// function so the Pact, its milestones and its breaks save together or not at all.

import { ApiError, looksLikeNetworkError } from './errors.js';
import { todayString } from '../pact/dates.js';
import {
  LOCATION_LABEL, clockString, nextSessionLabel, pickDueSession, sessionTimeLabel, weekOf,
} from '../checkin/sessions.js';

const STATUS_BY_MODE = { current: 'pending', match: 'matching', invite: 'invited' };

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

        const { data: links, error: linkError } = await supabase
          .from('partnerships')
          .select('partner_id')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(1);
        if (linkError) throw linkError;

        let currentPartner = null;
        if (links.length > 0) {
          const { data: partnerRow, error: partnerError } = await supabase
            .from('profiles')
            .select('id, display_name, year, major')
            .eq('id', links[0].partner_id)
            .maybeSingle();
          if (partnerError) throw partnerError;
          if (partnerRow) {
            currentPartner = {
              id: partnerRow.id,
              displayName: partnerRow.display_name,
              year: partnerRow.year,
              major: partnerRow.major,
            };
          }
        }

        return { profile: toProfile(profileRow), currentPartner };
      } catch (error) {
        throw fail(error, loadMessage);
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
