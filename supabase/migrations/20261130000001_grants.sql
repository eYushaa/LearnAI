-- =====================================================================
-- Grant table and RPC privileges to authenticated role (RLS enforced)
-- Safe and idempotent to run on existing Supabase projects.
-- =====================================================================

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

grant execute on function public.check_rate_limit(text, integer, integer) to authenticated;
grant execute on function public.get_translation_cache(text) to authenticated;
grant execute on function public.put_translation_cache(text, text, text, text) to authenticated;
