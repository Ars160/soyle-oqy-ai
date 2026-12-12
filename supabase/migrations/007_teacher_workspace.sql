begin;
alter table public.classes add column if not exists archived_at timestamptz;
alter table public.profiles add column if not exists archived_at timestamptz;
alter table public.tasks add column if not exists target_student_id uuid references public.profiles(id);
create or replace function public.valid_task_recipient(cid uuid,sid uuid) returns boolean language sql stable security definer set search_path=public as $$
select sid is null or exists(select 1 from class_members where class_id=cid and student_id=sid)
$$;
revoke all on function public.valid_task_recipient(uuid,uuid) from public;
grant execute on function public.valid_task_recipient(uuid,uuid) to authenticated,service_role;
drop policy if exists task_read on public.tasks;
create policy task_read on public.tasks for select to authenticated using(
  owns_class(class_id) or ((class_id is null or in_class(class_id)) and (target_student_id is null or target_student_id=auth.uid()))
);
drop policy if exists task_insert on public.tasks;
create policy task_insert on public.tasks for insert to authenticated with check(
is_teacher() and owns_class(class_id) and created_by=auth.uid() and valid_task_recipient(class_id,target_student_id)
);
commit;
