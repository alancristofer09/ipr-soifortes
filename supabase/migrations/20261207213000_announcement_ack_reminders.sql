alter table public.announcements add column if not exists ack_reminders_enabled boolean not null default false;

create table if not exists public.announcement_ack_reminder_log (
  announcement_id uuid not null references public.announcements(id) on delete cascade,
  participant_id uuid not null references public.participants(id) on delete cascade,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (announcement_id, participant_id)
);

alter table public.announcement_ack_reminder_log enable row level security;
revoke all on public.announcement_ack_reminder_log from anon, authenticated;
grant all on public.announcement_ack_reminder_log to service_role;
