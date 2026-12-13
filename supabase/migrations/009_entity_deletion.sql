begin;
-- Keep each account deletion atomic in PostgreSQL. Teacher ownership references
-- remain restrictive: only student-owned data and class-owned data cascade.
do $$
declare item record; old_fk record;
begin
 for item in select * from (values
  ('submissions','student_id','profiles'),
  ('vocabulary','student_id','profiles'),
  ('exercises','student_id','profiles'),
  ('reading_measurements','student_id','profiles'),
  ('legacy_records','student_id','profiles'),
  ('word_progress','student_id','profiles'),
  ('learning_rewards','student_id','profiles'),
  ('tasks','target_student_id','profiles'),
  ('tasks','class_id','classes'),
  ('submissions','class_id','classes'),
  ('exercises','class_id','classes'),
  ('reading_measurements','class_id','classes'),
  ('task_overrides','class_id','classes'),
  ('legacy_records','class_id','classes'),
  ('learning_rewards','class_id','classes'),
  ('submissions','task_id','tasks'),
  ('task_overrides','task_id','tasks')
 ) as t(tbl,col,parent)
 loop
  if not exists(select 1 from information_schema.columns where table_schema='public' and table_name=item.tbl and column_name=item.col) then
   continue;
  end if;
  for old_fk in
   select distinct c.conname from pg_constraint c
   join pg_attribute a on a.attrelid=c.conrelid and a.attnum=any(c.conkey)
   where c.contype='f' and c.conrelid=format('public.%I',item.tbl)::regclass and a.attname=item.col
  loop
   execute format('alter table public.%I drop constraint %I',item.tbl,old_fk.conname);
  end loop;
  execute format('alter table public.%I add constraint %I foreign key (%I) references public.%I(id) on delete cascade',item.tbl,item.tbl||'_'||item.col||'_fkey',item.col,item.parent);
 end loop;
end $$;
create or replace function public.entity_deletion_ready() returns boolean
language sql stable set search_path=public as $$ select true $$;
revoke all on function public.entity_deletion_ready() from public,anon,authenticated;
grant execute on function public.entity_deletion_ready() to service_role;
notify pgrst, 'reload schema';
commit;
