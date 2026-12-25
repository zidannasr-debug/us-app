-- ============================================================
--  Us — database setup
--  Supabase > SQL Editor > New query > paste ALL of this > Run
-- ============================================================

create table if not exists profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null default '',
  gender text default 'm',     -- m | f
  partner_nick text,          -- the pet name I gave my partner
  avatar text,                -- storage path
  mood text,
  city text,
  lat double precision,
  lon double precision,
  tz text,
  lang text default 'ar',
  last_seen timestamptz default now(),
  created_at timestamptz default now()
);

create table if not exists messages (
  id bigint generated always as identity primary key,
  sender uuid not null references auth.users on delete cascade default auth.uid(),
  kind text not null default 'text',   -- text | image | voice | miss
  body text,
  reply_to bigint references messages(id) on delete set null,
  reactions jsonb not null default '{}'::jsonb,
  pinned boolean not null default false,
  deleted boolean not null default false,
  created_at timestamptz default now(),
  seen_at timestamptz
);
create index if not exists messages_created on messages (created_at desc);

create table if not exists calls (
  id uuid primary key,
  caller uuid not null references auth.users on delete cascade default auth.uid(),
  kind text not null default 'audio',  -- audio | video | sleep
  status text not null default 'ringing', -- ringing | answered | missed | declined
  started_at timestamptz default now(),
  answered_at timestamptz,
  ended_at timestamptz
);

create table if not exists memories (
  id bigint generated always as identity primary key,
  author uuid not null references auth.users on delete cascade default auth.uid(),
  title text not null,
  note text,
  day date not null default current_date,
  photo text,
  created_at timestamptz default now()
);

create table if not exists settings (key text primary key, value text);

create table if not exists daily_answers (
  id bigint generated always as identity primary key,
  author uuid not null references auth.users on delete cascade default auth.uid(),
  day date not null,
  answer text not null,
  unique (author, day)
);

create table if not exists quiz (
  id bigint generated always as identity primary key,
  author uuid not null references auth.users on delete cascade default auth.uid(),
  question text not null,
  options jsonb not null,      -- ["a","b","c","d"]
  correct int not null,
  guess int,
  guessed_at timestamptz,
  created_at timestamptz default now()
);

create table if not exists letters (
  id bigint generated always as identity primary key,
  author uuid not null references auth.users on delete cascade default auth.uid(),
  title text not null,         -- "open when you miss me"
  body text not null,
  opened_at timestamptz,
  created_at timestamptz default now()
);

create table if not exists dreams (
  id bigint generated always as identity primary key,
  author uuid not null references auth.users on delete cascade default auth.uid(),
  text text not null,
  done_at timestamptz,
  created_at timestamptz default now()
);

create table if not exists moon_looks (
  id bigint generated always as identity primary key,
  author uuid not null references auth.users on delete cascade default auth.uid(),
  created_at timestamptz default now()
);

create table if not exists scores (
  id bigint generated always as identity primary key,
  game text not null,
  winner uuid references auth.users on delete cascade,   -- null = draw
  created_at timestamptz default now()
);

create table if not exists push_subs (
  endpoint text primary key,
  owner uuid not null references auth.users on delete cascade default auth.uid(),
  sub jsonb not null,
  created_at timestamptz default now()
);

-- ---------- security: only the two of you ----------
alter table profiles enable row level security;
alter table messages enable row level security;
alter table calls enable row level security;
alter table memories enable row level security;
alter table settings enable row level security;
alter table daily_answers enable row level security;
alter table quiz enable row level security;
alter table letters enable row level security;
alter table dreams enable row level security;
alter table moon_looks enable row level security;
alter table scores enable row level security;
alter table push_subs enable row level security;

create policy p_profiles_read on profiles for select to authenticated using (true);
create policy p_profiles_own on profiles for all to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy p_msg_read on messages for select to authenticated using (true);
create policy p_msg_send on messages for insert to authenticated with check (sender = auth.uid());
create policy p_msg_update on messages for update to authenticated using (true) with check (true);

create policy p_calls_all on calls for all to authenticated using (true) with check (true);
create policy p_mem_all on memories for all to authenticated using (true) with check (true);
create policy p_set_all on settings for all to authenticated using (true) with check (true);

-- you only see the other's daily answer after you answered the same day
create or replace function i_answered(d date) returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from daily_answers where author = auth.uid() and day = d);
$$;
grant execute on function i_answered(date) to authenticated;
create policy p_daily_read on daily_answers for select to authenticated using (author = auth.uid() or i_answered(day));
create policy p_daily_add on daily_answers for insert to authenticated with check (author = auth.uid());

create policy p_quiz_all on quiz for all to authenticated using (true) with check (true);
create policy p_letters_all on letters for all to authenticated using (true) with check (true);
create policy p_dreams_all on dreams for all to authenticated using (true) with check (true);
create policy p_moon_all on moon_looks for all to authenticated using (true) with check (true);
create policy p_scores_all on scores for all to authenticated using (true) with check (true);
create policy p_push_own on push_subs for all to authenticated using (owner = auth.uid()) with check (owner = auth.uid());

-- ---------- live updates ----------
alter publication supabase_realtime add table messages, calls, memories, daily_answers, quiz, letters, dreams, moon_looks, profiles, settings;

-- ---------- private photo / voice storage ----------
insert into storage.buckets (id, name, public) values ('media', 'media', false)
on conflict (id) do nothing;

create policy p_media_read on storage.objects for select to authenticated using (bucket_id = 'media');
create policy p_media_add on storage.objects for insert to authenticated with check (bucket_id = 'media');
create policy p_media_del on storage.objects for delete to authenticated using (bucket_id = 'media');

-- total bytes used by chat photos/voices, for the auto-cleanup
create or replace function media_usage() returns bigint language sql security definer set search_path = public, storage as $$
  select coalesce(sum((metadata->>'size')::bigint), 0) from storage.objects where bucket_id = 'media';
$$;
grant execute on function media_usage() to authenticated;

-- ---------- let signed-in users reach the tables through the API ----------
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- private keys the functions make for themselves (no one can read them from the app)
create table if not exists app_keys (name text primary key, value text not null);
alter table app_keys enable row level security;
revoke all on app_keys from anon, authenticated;

-- فضفضة (vent: read-only for the other one, with an "I hear you" mark) and خواطر (thoughts with comments)
create table if not exists vents (
  id bigint generated always as identity primary key,
  author uuid not null references auth.users on delete cascade default auth.uid(),
  body text,
  voice text,
  heard_at timestamptz,
  created_at timestamptz default now()
);
create table if not exists thoughts (
  id bigint generated always as identity primary key,
  author uuid not null references auth.users on delete cascade default auth.uid(),
  body text not null,
  created_at timestamptz default now()
);
create table if not exists thought_comments (
  id bigint generated always as identity primary key,
  thought_id bigint not null references thoughts(id) on delete cascade,
  author uuid not null references auth.users on delete cascade default auth.uid(),
  body text not null,
  created_at timestamptz default now()
);
alter table vents enable row level security;
alter table thoughts enable row level security;
alter table thought_comments enable row level security;
create policy p_vent_read on vents for select to authenticated using (true);
create policy p_vent_add on vents for insert to authenticated with check (author = auth.uid());
create policy p_vent_heard on vents for update to authenticated using (author <> auth.uid()) with check (author <> auth.uid());
create policy p_vent_del on vents for delete to authenticated using (author = auth.uid());
create policy p_th_read on thoughts for select to authenticated using (true);
create policy p_th_add on thoughts for insert to authenticated with check (author = auth.uid());
create policy p_th_del on thoughts for delete to authenticated using (author = auth.uid());
create policy p_tc_read on thought_comments for select to authenticated using (true);
create policy p_tc_add on thought_comments for insert to authenticated with check (author = auth.uid());
create policy p_tc_del on thought_comments for delete to authenticated using (author = auth.uid());
alter publication supabase_realtime add table vents, thoughts, thought_comments;

-- ============================================================
--  PART 2 — only the two of you
--  (running it twice does no harm)
-- ============================================================
begin;

-- these three are made after the general grant in part 1, so they need their own (without it the app gets "permission denied")
grant select, insert, update, delete on vents, thoughts, thought_comments to authenticated;

-- "us" means an account with a profile, and there can only ever be two profiles:
-- a third account opens nothing, even if someone finds a way to sign up
create or replace function is_us() returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid());
$$;
revoke all on function is_us() from public;
grant execute on function is_us() to authenticated;

create or replace function two_only() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from profiles where id <> new.id) >= 2 then raise exception 'this app is for two people'; end if;
  return new;
end $$;
drop trigger if exists t_two_only on profiles;
create trigger t_two_only before insert on profiles for each row execute function two_only();

alter policy p_profiles_read on profiles using ((select is_us()) or id = auth.uid());
alter policy p_msg_read on messages using ((select is_us()));
alter policy p_msg_send on messages with check (sender = auth.uid() and (select is_us()));
alter policy p_msg_update on messages using ((select is_us())) with check ((select is_us()));
alter policy p_calls_all on calls using ((select is_us())) with check ((select is_us()));
alter policy p_mem_all on memories using ((select is_us())) with check ((select is_us()));
alter policy p_set_all on settings using ((select is_us())) with check ((select is_us()));
alter policy p_daily_read on daily_answers using ((select is_us()) and (author = auth.uid() or i_answered(day)));
alter policy p_daily_add on daily_answers with check (author = auth.uid() and (select is_us()));
alter policy p_quiz_all on quiz using ((select is_us())) with check ((select is_us()));
alter policy p_letters_all on letters using ((select is_us())) with check ((select is_us()));
alter policy p_dreams_all on dreams using ((select is_us())) with check ((select is_us()));
alter policy p_moon_all on moon_looks using ((select is_us())) with check ((select is_us()));
alter policy p_scores_all on scores using ((select is_us())) with check ((select is_us()));
alter policy p_push_own on push_subs using (owner = auth.uid() and (select is_us())) with check (owner = auth.uid() and (select is_us()));
alter policy p_vent_read on vents using ((select is_us()));
alter policy p_vent_add on vents with check (author = auth.uid() and (select is_us()));
alter policy p_vent_heard on vents using (author <> auth.uid() and (select is_us())) with check (author <> auth.uid() and (select is_us()));
alter policy p_th_read on thoughts using ((select is_us()));
alter policy p_th_add on thoughts with check (author = auth.uid() and (select is_us()));
alter policy p_tc_read on thought_comments using ((select is_us()));
alter policy p_tc_add on thought_comments with check (author = auth.uid() and (select is_us()));
alter policy p_media_read on storage.objects using (bucket_id = 'media' and (select public.is_us()));
alter policy p_media_add on storage.objects with check (bucket_id = 'media' and (select public.is_us()));
alter policy p_media_del on storage.objects using (bucket_id = 'media' and (select public.is_us()));

-- the live channel (who is online, typing, calls, Koko's messages) is private: no one else can listen, ring or answer
drop policy if exists p_live_read on realtime.messages;
drop policy if exists p_live_send on realtime.messages;
create policy p_live_read on realtime.messages for select to authenticated using ((select public.is_us()));
create policy p_live_send on realtime.messages for insert to authenticated with check ((select public.is_us()));

commit;
