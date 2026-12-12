-- Server-only Supabase role. Browser roles keep their existing RLS restrictions.
begin;
grant usage on schema public to service_role;
grant all privileges on table
  public.profiles,
  public.classes,
  public.class_members,
  public.tasks,
  public.submissions,
  public.reviews,
  public.vocabulary
to service_role;
commit;
