import { ApiError } from './errors.js';
import { signedInUser } from './profile.js';
import { upcomingPact } from '../chat/model.js';
import { addDays, todayString } from '../pact/dates.js';
import { chooseHomeSession, homeSessionView, localClock, meetingUrl } from '../home/model.js';

const SESSION = 'id, pact_id, session_date, start_time, end_time, location_type, planned_tasks, check_ins(user_id, kind, tasks, created_at)';
const orderSessions = (query, ascending) => query
  .order('session_date', { ascending }).order('start_time', { ascending }).limit(1).maybeSingle();
const optionalSchema = (error) => ['PGRST200', 'PGRST205', '42P01'].includes(error?.code);

export function supabaseHomeApi(supabase) {
  return {
    async loadHome(now = new Date()) {
      const userId = await signedInUser(supabase, 'Sign in to see your dashboard.');
      const day = todayString(now);
      const clock = localClock(now);
      const [identity, active] = await Promise.all([
        supabase.from('profiles').select('display_name').eq('id', userId).maybeSingle(),
        supabase.from('pacts').select('id, name, start_date, end_date, length_weeks, status, times, location_type, location_text, creator_id, partner_id, pact_milestones(week, title), pact_breaks(start_date, end_date)')
          .eq('status', 'active').gte('end_date', day),
      ]);
      if (identity.error) throw identity.error;
      if (active.error) throw active.error;
      const base = { displayName: identity.data?.display_name, now, hasPact: active.data.length > 0 };
      if (!base.hasPact) return base;

      const query = () => supabase.from('sessions').select(SESSION)
        .in('pact_id', active.data.map(({ id }) => id));
      const [started, upcoming] = await Promise.all([
        orderSessions(query().or(`session_date.lt.${day},and(session_date.eq.${day},start_time.lte.${clock})`), false),
        orderSessions(query().or(`session_date.gt.${day},and(session_date.eq.${day},start_time.gt.${clock})`), true),
      ]);
      for (const result of [started, upcoming]) {
        if (result.error && !optionalSchema(result.error)) throw result.error;
      }

      const session = chooseHomeSession(started.data, upcoming.data, userId, now);
      if (!session) return { ...base, planned: upcomingPact(active.data, now) };
      const pact = active.data.find(({ id }) => id === session.pact_id);
      const view = homeSessionView(session, pact, userId, now);
      const partnerId = pact.creator_id === userId ? pact.partner_id : pact.creator_id;
      if (!partnerId) return { ...base, session: view };

      const [partner, latest] = await Promise.all([
        supabase.from('profiles').select('display_name').eq('id', partnerId).maybeSingle(),
        supabase.from('partnerships').select('partner_id').eq('user_id', userId)
          .order('created_at', { ascending: false }).order('partner_id').limit(1).maybeSingle(),
      ]);
      if (partner.error) throw partner.error;
      if (latest.error) throw latest.error;
      const current = latest.data?.partner_id === partnerId;
      const canAssociateLink = current && view.today && view.virtual &&
        active.data.filter((item) => item.creator_id === partnerId || item.partner_id === partnerId).length === 1;
      let link = null;
      if (canAssociateLink) {
        // Only look in this pair's recent messages, and only recognize conferencing URLs.
        const { data, error } = await supabase.from('chat_messages').select('body')
          .or(`and(sender_id.eq.${userId},recipient_id.eq.${partnerId}),and(sender_id.eq.${partnerId},recipient_id.eq.${userId})`)
          .gte('created_at', new Date(`${addDays(day, -1)}T${localClock(now)}:00`).toISOString())
          .order('created_at', { ascending: false }).limit(30);
        if (error && !optionalSchema(error)) throw error;
        link = meetingUrl(data ?? []);
      }
      return { ...base, session: view, partner: partner.data?.display_name, canChat: current, link };
    },
  };
}

export function demoHomeApi(profile, partner, { fail, homeState, latency }) {
  return {
    async loadHome() {
      await new Promise((resolve) => setTimeout(resolve, latency));
      if (fail === 'load') throw new ApiError('network', "Couldn't load your dashboard. Try again.");
      const now = new Date(2026, 10, 10, homeState === 'due' ? 20 : 17, homeState === 'due' ? 5 : 45);
      const base = { displayName: profile.displayName, now, hasPact: homeState !== 'empty' };
      if (!base.hasPact) return base;
      const session = homeSessionView({
        id: 'sample-session', session_date: '2026-11-10', start_time: '18:00', end_time: '20:00', location_type: 'virtual',
      }, { name: 'CS 101 Final Prep', start_date: '2026-11-09', length_weeks: 4 }, profile.id, now);
      return {
        ...base,
        partner: partner.displayName,
        canChat: true,
        link: homeState === 'no-link' ? null : 'demo',
        session: {
          ...session,
          milestone: 'Finish recursion notes',
          tasks: [
            { title: 'Review recursion notes', done: true },
            { title: 'Practice problems 1–10', done: false },
            { title: 'Summarize key formulas', done: false },
          ],
        },
      };
    },
  };
}
