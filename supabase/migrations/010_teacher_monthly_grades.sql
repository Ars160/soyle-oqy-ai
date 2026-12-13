begin;
alter table public.reading_measurements
 add column if not exists teacher_grade smallint
 check(teacher_grade between 2 and 5);
comment on column public.reading_measurements.teacher_grade is
 'Optional teacher-assigned grade, 2-5. Null means use the calculated suggestion when available. Editing remains subject to existing teacher RLS.';
notify pgrst, 'reload schema';
commit;
