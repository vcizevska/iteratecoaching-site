-- Iterate Coaching client app. Run once in the Supabase SQL editor.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.coaches (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table if not exists public.programs (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  data jsonb not null,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles (id) on delete cascade,
  program_id uuid references public.programs (id) on delete set null,
  day_id text not null,
  date date not null,
  sets jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique (client_id, day_id, date)
);

-- Intake answers, one row per client.
create table if not exists public.intakes (
  client_id uuid primary key references public.profiles (id) on delete cascade,
  answers jsonb not null default '{}'::jsonb,
  submitted_at timestamptz,
  updated_at timestamptz not null default now()
);

-- People the coach has added ahead of time, by email. kind 'plan' = 8-week plan customer (skips the coaching intake).
create table if not exists public.invites (
  email text primary key check (email = lower(email)),
  kind text not null check (kind in ('plan', 'coaching')),
  created_at timestamptz not null default now(),
  program jsonb  -- optional: a program attached ahead of time, assigned when they sign up
);

create index if not exists sessions_client_date on public.sessions (client_id, date desc);
create index if not exists programs_client on public.programs (client_id);

-- A profile row is made automatically when someone signs up.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email)
  on conflict (id) do nothing;
  -- A program the coach attached to this email ahead of time is assigned at sign-up.
  insert into public.programs (client_id, title, data, active)
  select new.id, coalesce(i.program ->> 'title', 'Program'), i.program, true
  from public.invites i
  where i.email = lower(new.email) and i.program is not null;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_coach()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.coaches where user_id = auth.uid());
$$;

-- Only emails the coach has added (public.invites) can create an account.
create or replace function public.require_invite()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email is null or not exists (select 1 from public.invites where email = lower(new.email)) then
    raise exception 'This email has not been added as a client yet.';
  end if;
  return new;
end $$;

drop trigger if exists require_invite_before_signup on auth.users;
create trigger require_invite_before_signup
  before insert on auth.users
  for each row execute function public.require_invite();

revoke execute on function public.require_invite() from public, anon, authenticated;

-- These two functions are for the database only. Signed-out visitors cannot call them.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.is_coach() from public, anon;
grant execute on function public.is_coach() to authenticated;

alter table public.profiles enable row level security;
alter table public.coaches  enable row level security;
alter table public.programs enable row level security;
alter table public.sessions enable row level security;
alter table public.intakes  enable row level security;
alter table public.invites  enable row level security;

revoke all on public.profiles, public.coaches, public.programs, public.sessions, public.intakes, public.invites from anon;
grant select, insert, update on public.profiles to authenticated;
grant select on public.coaches to authenticated;
grant select, insert, update, delete on public.programs to authenticated;
grant select, insert, update on public.sessions to authenticated;
grant select, insert, update on public.intakes to authenticated;
grant select, insert, update, delete on public.invites to authenticated;

-- profiles: you see and edit your own row; a coach sees every row.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_coach());
drop policy if exists profiles_insert on public.profiles;
create policy profiles_insert on public.profiles for insert to authenticated
  with check (id = auth.uid());
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- coaches: you can only check whether you are one. Rows are added in the SQL editor.
drop policy if exists coaches_select on public.coaches;
create policy coaches_select on public.coaches for select to authenticated
  using (user_id = auth.uid());

-- programs: a client reads their own; only a coach writes.
drop policy if exists programs_select on public.programs;
create policy programs_select on public.programs for select to authenticated
  using (client_id = auth.uid() or public.is_coach());
drop policy if exists programs_insert on public.programs;
create policy programs_insert on public.programs for insert to authenticated
  with check (public.is_coach());
drop policy if exists programs_update on public.programs;
create policy programs_update on public.programs for update to authenticated
  using (public.is_coach()) with check (public.is_coach());
drop policy if exists programs_delete on public.programs;
create policy programs_delete on public.programs for delete to authenticated
  using (public.is_coach());

-- sessions: a client reads and writes their own; a coach reads all.
drop policy if exists sessions_select on public.sessions;
create policy sessions_select on public.sessions for select to authenticated
  using (client_id = auth.uid() or public.is_coach());
drop policy if exists sessions_insert on public.sessions;
create policy sessions_insert on public.sessions for insert to authenticated
  with check (client_id = auth.uid());
drop policy if exists sessions_update on public.sessions;
create policy sessions_update on public.sessions for update to authenticated
  using (client_id = auth.uid()) with check (client_id = auth.uid());

-- intakes: a client reads and writes their own; a coach reads all.
drop policy if exists intakes_select on public.intakes;
create policy intakes_select on public.intakes for select to authenticated
  using (client_id = auth.uid() or public.is_coach());
drop policy if exists intakes_insert on public.intakes;
create policy intakes_insert on public.intakes for insert to authenticated
  with check (client_id = auth.uid());
drop policy if exists intakes_update on public.intakes;
create policy intakes_update on public.intakes for update to authenticated
  using (client_id = auth.uid()) with check (client_id = auth.uid());

-- invites: a person can see only the row for their own sign-in email; only a coach adds or removes rows.
drop policy if exists invites_select on public.invites;
create policy invites_select on public.invites for select to authenticated
  using (public.is_coach() or email = lower(auth.jwt() ->> 'email'));
drop policy if exists invites_insert on public.invites;
create policy invites_insert on public.invites for insert to authenticated
  with check (public.is_coach());
drop policy if exists invites_update on public.invites;
create policy invites_update on public.invites for update to authenticated
  using (public.is_coach()) with check (public.is_coach());
drop policy if exists invites_delete on public.invites;
create policy invites_delete on public.invites for delete to authenticated
  using (public.is_coach());

-- Invite links: a code in the app address (/app/#join=CODE) that lets a new person sign up with their own email.
-- Using an active link adds that email to public.invites, which is what the sign-up limit checks.
create table if not exists public.invite_links (
  code text primary key check (code ~ '^[A-Za-z0-9]{16,64}$'),
  kind text not null default 'coaching' check (kind in ('plan', 'coaching')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.invite_links enable row level security;
revoke all on public.invite_links from anon;
grant select, insert, update, delete on public.invite_links to authenticated;
-- Only a coach can see, make or turn off links. Nobody else can read the codes.
drop policy if exists invite_links_select on public.invite_links;
create policy invite_links_select on public.invite_links for select to authenticated using (public.is_coach());
drop policy if exists invite_links_insert on public.invite_links;
create policy invite_links_insert on public.invite_links for insert to authenticated with check (public.is_coach());
drop policy if exists invite_links_update on public.invite_links;
create policy invite_links_update on public.invite_links for update to authenticated using (public.is_coach()) with check (public.is_coach());
drop policy if exists invite_links_delete on public.invite_links;
create policy invite_links_delete on public.invite_links for delete to authenticated using (public.is_coach());

-- Called by the sign-up page before it asks for the sign-in email. Returns false for an unknown or turned-off code.
-- An email that is already added keeps its type and any attached program.
create or replace function public.join_with_link(p_code text, p_email text)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  k text;
  e text := lower(btrim(coalesce(p_email, '')));
begin
  if p_code is null or length(e) > 254 or e !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    return false;
  end if;
  select kind into k from public.invite_links where code = p_code and active;
  if k is null then
    return false;
  end if;
  insert into public.invites (email, kind) values (e, k) on conflict (email) do nothing;
  return true;
end $$;
revoke execute on function public.join_with_link(text, text) from public;
grant execute on function public.join_with_link(text, text) to anon, authenticated;

-- To make yourself the coach: add your email to invites, sign in to the app once, then run this with your email.
-- insert into public.invites (email, kind) values ('YOUR-EMAIL-HERE', 'coaching') on conflict do nothing;
-- insert into public.coaches (user_id)
--   select id from auth.users where email = 'YOUR-EMAIL-HERE';
