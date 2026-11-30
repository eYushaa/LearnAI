-- =====================================================================
-- LinguaPath — initial schema
-- Every user-owned table references auth.users(id) with ON DELETE CASCADE
-- and is protected by Row Level Security (auth.uid() = user_id).
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text check (char_length(display_name) <= 80),
  native_language text check (char_length(native_language) <= 12),
  target_language text check (char_length(target_language) <= 12),
  current_level text check (current_level in ('A1','A2','B1','B2','C1','C2')),
  target_level text check (target_level in ('A1','A2','B1','B2','C1','C2')),
  ui_locale text not null default 'tr' check (ui_locale in ('tr','en')),
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create a profile row automatically on signup.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  insert into public.user_streaks (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- learning_preferences (1:1 with user)
-- ---------------------------------------------------------------------
create table public.learning_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  level_unknown boolean not null default false,
  goals text[] not null default '{}',
  custom_goals text[] not null default '{}',
  interests text[] not null default '{}',
  custom_interests text[] not null default '{}',
  daily_minutes integer not null default 15 check (daily_minutes between 5 and 240),
  lesson_length text not null default 'short' check (lesson_length in ('short','detailed')),
  styles text[] not null default '{}',
  register text not null default 'mixed' check (register in ('formal','informal','mixed')),
  explanation_language text not null default 'native' check (explanation_language in ('native','target')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger learning_preferences_updated_at before update on public.learning_preferences
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- learning_paths
-- ---------------------------------------------------------------------
create table public.learning_paths (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text not null default '',
  native_language text not null,
  target_language text not null,
  starting_level text not null check (starting_level in ('A1','A2','B1','B2','C1','C2')),
  target_level text not null check (target_level in ('A1','A2','B1','B2','C1','C2')),
  estimated_days integer not null default 60,
  current_version integer not null default 1,
  status text not null default 'active' check (status in ('active','archived')),
  source text not null default 'ai' check (source in ('ai','demo')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Only one active path per user: protects against duplicate generation.
create unique index learning_paths_one_active on public.learning_paths(user_id) where status = 'active';
create index learning_paths_user on public.learning_paths(user_id, created_at desc);
create trigger learning_paths_updated_at before update on public.learning_paths
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- curriculum_versions
-- ---------------------------------------------------------------------
create table public.curriculum_versions (
  id uuid primary key default gen_random_uuid(),
  path_id uuid not null references public.learning_paths(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  version integer not null,
  reason text not null default '',
  snapshot jsonb not null,
  created_at timestamptz not null default now(),
  unique (path_id, version)
);
create index curriculum_versions_user on public.curriculum_versions(user_id);

-- ---------------------------------------------------------------------
-- learning_nodes
-- ---------------------------------------------------------------------
create table public.learning_nodes (
  id uuid primary key default gen_random_uuid(),
  path_id uuid not null references public.learning_paths(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null check (char_length(key) <= 80),
  stage_key text not null,
  stage_title text not null,
  branch_key text not null,
  branch_title text not null,
  title text not null,
  description text not null default '',
  type text not null check (type in ('lesson','challenge','milestone','review','assessment')),
  lesson_type text not null check (lesson_type in ('vocabulary','grammar','reading','translation','conversation','writing','challenge')),
  category text not null default 'general',
  difficulty text not null check (difficulty in ('A1','A2','B1','B2','C1','C2')),
  sort_order integer not null default 0,
  position_x real not null default 0,
  position_y real not null default 0,
  dependencies text[] not null default '{}',
  objectives text[] not null default '{}',
  estimated_minutes integer not null default 10 check (estimated_minutes between 1 and 180),
  added_in_version integer not null default 1,
  created_at timestamptz not null default now(),
  unique (path_id, key)
);
create index learning_nodes_path on public.learning_nodes(path_id, sort_order);
create index learning_nodes_user on public.learning_nodes(user_id);

-- ---------------------------------------------------------------------
-- node_progress (server-maintained)
-- ---------------------------------------------------------------------
create table public.node_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  node_id uuid not null references public.learning_nodes(id) on delete cascade,
  status text not null check (status in ('in_progress','completed')),
  best_score integer not null default 0 check (best_score between 0 and 100),
  attempts integer not null default 0,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, node_id)
);
create trigger node_progress_updated_at before update on public.node_progress
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- lessons (lazily generated, cached per node)
-- ---------------------------------------------------------------------
create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  node_id uuid not null references public.learning_nodes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  content jsonb not null,
  source text not null default 'ai' check (source in ('ai','demo')),
  model text,
  created_at timestamptz not null default now(),
  unique (node_id)
);
create index lessons_user on public.lessons(user_id);

-- ---------------------------------------------------------------------
-- lesson_attempts + exercise_answers
-- ---------------------------------------------------------------------
create table public.lesson_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  node_id uuid not null references public.learning_nodes(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  score integer not null check (score between 0 and 100),
  correct_count integer not null default 0,
  total_count integer not null default 0,
  passed boolean not null default false,
  duration_seconds integer not null default 0,
  weak_areas text[] not null default '{}',
  summary text not null default '',
  applied boolean not null default false,
  created_at timestamptz not null default now()
);
create index lesson_attempts_user on public.lesson_attempts(user_id, created_at desc);
create index lesson_attempts_node on public.lesson_attempts(node_id);

create table public.exercise_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.lesson_attempts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  node_id uuid not null references public.learning_nodes(id) on delete cascade,
  exercise_id text not null,
  exercise_type text not null,
  skill text not null,
  topic text not null default '',
  user_answer text not null default '',
  is_correct boolean not null,
  score real not null default 0,
  feedback text not null default '',
  created_at timestamptz not null default now()
);
create index exercise_answers_user on public.exercise_answers(user_id, created_at desc);
create index exercise_answers_attempt on public.exercise_answers(attempt_id);

-- ---------------------------------------------------------------------
-- vocabulary
-- ---------------------------------------------------------------------
create table public.vocabulary_collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table public.vocabulary_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  term text not null check (char_length(term) between 1 and 200),
  translation text not null default '',
  definition text not null default '',
  part_of_speech text,
  pronunciation text,
  examples text[] not null default '{}',
  notes text,
  language text not null,
  source text not null default 'custom' check (source in ('lesson','translation','tutor','custom')),
  source_ref text,
  collection_id uuid references public.vocabulary_collections(id) on delete set null,
  status text not null default 'new' check (status in ('new','learning','review','mastered')),
  ease_factor real not null default 2.5,
  interval_days real not null default 0,
  repetitions integer not null default 0,
  lapses integer not null default 0,
  due_at timestamptz not null default now(),
  last_reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index vocabulary_items_unique_term on public.vocabulary_items(user_id, language, lower(term));
create index vocabulary_items_due on public.vocabulary_items(user_id, due_at);
create trigger vocabulary_items_updated_at before update on public.vocabulary_items
  for each row execute function public.set_updated_at();

create table public.vocabulary_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id uuid not null references public.vocabulary_items(id) on delete cascade,
  grade smallint not null check (grade between 0 and 3),
  previous_interval real not null,
  new_interval real not null,
  reviewed_at timestamptz not null default now()
);
create index vocabulary_reviews_user on public.vocabulary_reviews(user_id, reviewed_at desc);

-- ---------------------------------------------------------------------
-- translations
-- ---------------------------------------------------------------------
create table public.translations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source_text text not null check (char_length(source_text) <= 5000),
  source_lang text not null,
  detected_lang text,
  target_lang text not null,
  style text not null default 'natural',
  translated_text text not null,
  provider text not null check (provider in ('libretranslate','ai','demo')),
  enriched boolean not null default false,
  enrichment jsonb,
  is_favorite boolean not null default false,
  created_at timestamptz not null default now()
);
create index translations_user on public.translations(user_id, created_at desc);
create index translations_favorites on public.translations(user_id) where is_favorite;

-- Shared cache of baseline translations (not user data). Accessed only
-- through SECURITY DEFINER functions below; no direct table access.
create table public.translation_cache (
  cache_key text primary key,
  provider text not null,
  translated_text text not null,
  detected_lang text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- tutor
-- ---------------------------------------------------------------------
create table public.tutor_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default '',
  mode text not null check (mode in ('free','grammar','vocabulary','writing','translation','roleplay','daily')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tutor_conversations_user on public.tutor_conversations(user_id, updated_at desc);
create trigger tutor_conversations_updated_at before update on public.tutor_conversations
  for each row execute function public.set_updated_at();

create table public.tutor_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.tutor_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null check (char_length(content) <= 12000),
  meta jsonb,
  created_at timestamptz not null default now()
);
create index tutor_messages_conversation on public.tutor_messages(conversation_id, created_at);

-- ---------------------------------------------------------------------
-- activity, streaks, recommendations
-- ---------------------------------------------------------------------
create table public.learning_activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('lesson','review','translation','tutor','vocabulary','curriculum')),
  minutes real not null default 0 check (minutes >= 0 and minutes <= 600),
  ref_id text,
  label text not null default '',
  occurred_at timestamptz not null default now(),
  day date not null default (now() at time zone 'utc')::date
);
create index learning_activity_user_day on public.learning_activity(user_id, day desc);

create table public.user_streaks (
  user_id uuid primary key references auth.users(id) on delete cascade,
  current integer not null default 0,
  longest integer not null default 0,
  last_active_day date,
  updated_at timestamptz not null default now()
);
create trigger user_streaks_updated_at before update on public.user_streaks
  for each row execute function public.set_updated_at();

create table public.recommendations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  title text not null,
  description text not null default '',
  href text not null default '/dashboard',
  basis text not null default '',
  created_at timestamptz not null default now()
);
create index recommendations_user on public.recommendations(user_id, created_at desc);

-- ---------------------------------------------------------------------
-- generation_jobs (idempotency for expensive AI operations)
-- ---------------------------------------------------------------------
create table public.generation_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('curriculum','curriculum_update')),
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 100),
  status text not null default 'pending' check (status in ('pending','succeeded','failed')),
  result_ref text,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, kind, idempotency_key)
);
create trigger generation_jobs_updated_at before update on public.generation_jobs
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- rate_limits (fixed-window counters, serverless-safe)
-- ---------------------------------------------------------------------
create table public.rate_limits (
  user_id uuid not null references auth.users(id) on delete cascade,
  bucket text not null,
  window_start timestamptz not null,
  count integer not null default 0,
  primary key (user_id, bucket, window_start)
);

-- Signup trigger (after user_streaks exists).
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.profiles enable row level security;
alter table public.learning_preferences enable row level security;
alter table public.learning_paths enable row level security;
alter table public.curriculum_versions enable row level security;
alter table public.learning_nodes enable row level security;
alter table public.node_progress enable row level security;
alter table public.lessons enable row level security;
alter table public.lesson_attempts enable row level security;
alter table public.exercise_answers enable row level security;
alter table public.vocabulary_collections enable row level security;
alter table public.vocabulary_items enable row level security;
alter table public.vocabulary_reviews enable row level security;
alter table public.translations enable row level security;
alter table public.translation_cache enable row level security;
alter table public.tutor_conversations enable row level security;
alter table public.tutor_messages enable row level security;
alter table public.learning_activity enable row level security;
alter table public.user_streaks enable row level security;
alter table public.recommendations enable row level security;
alter table public.generation_jobs enable row level security;
alter table public.rate_limits enable row level security;

-- profiles: keyed by id
create policy "profiles_select_own" on public.profiles for select using (auth.uid() = id);
create policy "profiles_insert_own" on public.profiles for insert with check (auth.uid() = id);
create policy "profiles_update_own" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

-- Generic owner policies for user_id tables.
do $$
declare t text;
begin
  foreach t in array array[
    'learning_preferences','learning_paths','curriculum_versions','learning_nodes','node_progress',
    'lessons','lesson_attempts','exercise_answers','vocabulary_collections','vocabulary_items',
    'vocabulary_reviews','translations','tutor_conversations','tutor_messages','learning_activity',
    'user_streaks','recommendations','generation_jobs'
  ] loop
    execute format('create policy "%1$s_select_own" on public.%1$I for select using (auth.uid() = user_id)', t);
    execute format('create policy "%1$s_insert_own" on public.%1$I for insert with check (auth.uid() = user_id)', t);
    execute format('create policy "%1$s_update_own" on public.%1$I for update using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
    execute format('create policy "%1$s_delete_own" on public.%1$I for delete using (auth.uid() = user_id)', t);
  end loop;
end $$;

-- Ownership consistency: child rows must point at parents owned by the same user.
create policy "nodes_parent_owned" on public.learning_nodes as restrictive for insert
  with check (exists (select 1 from public.learning_paths p where p.id = path_id and p.user_id = auth.uid()));
create policy "messages_parent_owned" on public.tutor_messages as restrictive for insert
  with check (exists (select 1 from public.tutor_conversations c where c.id = conversation_id and c.user_id = auth.uid()));
create policy "attempt_answers_parent_owned" on public.exercise_answers as restrictive for insert
  with check (exists (select 1 from public.lesson_attempts a where a.id = attempt_id and a.user_id = auth.uid()));

-- translation_cache / rate_limits: no direct policies => no direct access.

-- Table privileges for authenticated users (enforced by RLS policies above).
grant usage on schema public to authenticated;
grant select, insert, update on table public.profiles to authenticated;
grant select, insert, update, delete on table
  public.learning_preferences,
  public.learning_paths,
  public.curriculum_versions,
  public.learning_nodes,
  public.node_progress,
  public.lessons,
  public.lesson_attempts,
  public.exercise_answers,
  public.vocabulary_collections,
  public.vocabulary_items,
  public.vocabulary_reviews,
  public.translations,
  public.tutor_conversations,
  public.tutor_messages,
  public.learning_activity,
  public.user_streaks,
  public.recommendations,
  public.generation_jobs
to authenticated;

-- =====================================================================
-- RPC functions (SECURITY DEFINER, scoped to auth.uid())
-- =====================================================================

-- Fixed-window rate limiter. Returns true when the call is allowed.
create or replace function public.check_rate_limit(p_bucket text, p_max integer, p_window_seconds integer)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_window timestamptz;
  v_count integer;
begin
  if v_uid is null then return false; end if;
  v_window := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  insert into public.rate_limits (user_id, bucket, window_start, count)
  values (v_uid, p_bucket, v_window, 1)
  on conflict (user_id, bucket, window_start) do update set count = public.rate_limits.count + 1
  returning count into v_count;
  -- opportunistic cleanup of old windows for this user
  delete from public.rate_limits where user_id = v_uid and window_start < now() - interval '2 days';
  return v_count <= p_max;
end $$;

create or replace function public.get_translation_cache(p_key text)
returns table (provider text, translated_text text, detected_lang text)
language sql security definer set search_path = public stable as $$
  select provider, translated_text, detected_lang from public.translation_cache
  where cache_key = p_key and created_at > now() - interval '30 days' and auth.uid() is not null;
$$;

create or replace function public.put_translation_cache(p_key text, p_provider text, p_text text, p_detected text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  if char_length(p_text) > 10000 then return; end if;
  insert into public.translation_cache (cache_key, provider, translated_text, detected_lang)
  values (p_key, p_provider, p_text, p_detected)
  on conflict (cache_key) do update set translated_text = excluded.translated_text,
    provider = excluded.provider, detected_lang = excluded.detected_lang, created_at = now();
end $$;

revoke all on function public.check_rate_limit(text, integer, integer) from public, anon;
revoke all on function public.get_translation_cache(text) from public, anon;
revoke all on function public.put_translation_cache(text, text, text, text) from public, anon;
grant execute on function public.check_rate_limit(text, integer, integer) to authenticated;
grant execute on function public.get_translation_cache(text) to authenticated;
grant execute on function public.put_translation_cache(text, text, text, text) to authenticated;
