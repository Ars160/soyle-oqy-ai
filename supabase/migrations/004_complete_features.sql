begin;
alter table public.vocabulary add column if not exists created_at timestamptz not null default now();
alter table public.reviews add column if not exists rubric jsonb not null default '{"vocabulary":0,"structure":0,"coherence":0}'::jsonb
 check (jsonb_typeof(rubric)='object');
create table public.exercises (
 id uuid primary key default gen_random_uuid(),student_id uuid not null references public.profiles,
 class_id uuid not null references public.classes,prompt text not null,answer text not null check(length(answer) between 1 and 5000),
 feedback text,reviewed boolean not null default false,created_at timestamptz not null default now()
);
create table public.reading_measurements (
 id uuid primary key default gen_random_uuid(),student_id uuid not null references public.profiles,
 class_id uuid not null references public.classes,school_year int not null check(school_year between 2020 and 2100),
 month int not null check(month in (10,11,12,1,2,3,4,5)),wpm int not null check(wpm between 0 and 300),
 updated_at timestamptz not null default now(),unique(student_id,school_year,month)
);
create table public.task_overrides (
 class_id uuid not null references public.classes,task_id text not null references public.tasks,
 image_path text,published boolean not null default true,primary key(class_id,task_id)
);
create table public.legacy_records (
 id uuid primary key default gen_random_uuid(),student_id uuid not null references public.profiles,
 class_id uuid not null references public.classes,legacy_id text not null,payload jsonb not null,
 audio_path text,created_at timestamptz not null default now(),unique(student_id,legacy_id)
);
alter table public.exercises enable row level security;
alter table public.reading_measurements enable row level security;
alter table public.task_overrides enable row level security;
alter table public.legacy_records enable row level security;
create policy exercise_read on public.exercises for select to authenticated using(student_id=auth.uid() or owns_class(class_id));
create policy exercise_insert on public.exercises for insert to authenticated with check(student_id=auth.uid() and in_class(class_id) and reviewed=false and feedback is null);
create policy exercise_review on public.exercises for update to authenticated using(owns_class(class_id)) with check(owns_class(class_id) and exists(select 1 from public.class_members m where m.student_id=exercises.student_id and m.class_id=exercises.class_id));
create policy measurement_read on public.reading_measurements for select to authenticated using(student_id=auth.uid() or owns_class(class_id));
create policy measurement_insert on public.reading_measurements for insert to authenticated with check(owns_class(class_id) and exists(select 1 from public.class_members m where m.student_id=reading_measurements.student_id and m.class_id=reading_measurements.class_id));
create policy measurement_update on public.reading_measurements for update to authenticated using(owns_class(class_id)) with check(owns_class(class_id) and exists(select 1 from public.class_members m where m.student_id=reading_measurements.student_id and m.class_id=reading_measurements.class_id));
create policy measurement_delete on public.reading_measurements for delete to authenticated using(owns_class(class_id));
create policy override_read on public.task_overrides for select to authenticated using(owns_class(class_id) or in_class(class_id));
create policy override_insert on public.task_overrides for insert to authenticated with check(owns_class(class_id));
create policy override_update on public.task_overrides for update to authenticated using(owns_class(class_id)) with check(owns_class(class_id));
create policy legacy_read on public.legacy_records for select to authenticated using(student_id=auth.uid() or owns_class(class_id));
create policy legacy_insert on public.legacy_records for insert to authenticated with check(owns_class(class_id) and exists(select 1 from public.class_members m where m.student_id=legacy_records.student_id and m.class_id=legacy_records.class_id));
revoke all on public.exercises,public.reading_measurements,public.task_overrides,public.legacy_records from anon,authenticated;
grant select,insert,update on public.exercises,public.task_overrides to authenticated;
grant select,insert,update,delete on public.reading_measurements to authenticated;
grant select,insert on public.legacy_records to authenticated;
grant all on public.exercises,public.reading_measurements,public.task_overrides,public.legacy_records to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('learning-assets','learning-assets',false,10485760,array['image/png','image/jpeg','image/webp','audio/webm','audio/mp4','audio/ogg','audio/wav']);
create policy learning_upload on storage.objects for insert to authenticated with check(bucket_id='learning-assets' and public.is_teacher() and (storage.foldername(name))[1]=auth.uid()::text);
create policy learning_read on storage.objects for select to authenticated using(bucket_id='learning-assets' and ((public.is_teacher() and (storage.foldername(name))[1]=auth.uid()::text) or exists(select 1 from public.task_overrides t where t.image_path=name and public.in_class(t.class_id)) or exists(select 1 from public.legacy_records l where l.audio_path=name and l.student_id=auth.uid())));
create policy learning_cleanup on storage.objects for delete to authenticated using(bucket_id='learning-assets' and public.is_teacher() and (storage.foldername(name))[1]=auth.uid()::text and not exists(select 1 from public.task_overrides t where t.image_path=name) and not exists(select 1 from public.legacy_records l where l.audio_path=name));
commit;
