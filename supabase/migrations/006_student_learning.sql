begin;

create table public.class_levels (
 id uuid primary key default gen_random_uuid(),
 class_id uuid not null references public.classes(id) on delete cascade,
 title text not null check(length(trim(title)) between 1 and 80),
 description text not null default '' check(length(description)<=500),
 min_points integer not null check(min_points between 0 and 100000),
 unique(class_id,min_points)
);
create table public.word_progress (
 vocabulary_id uuid primary key references public.vocabulary(id) on delete cascade,
 student_id uuid not null references public.profiles(id),
 attempts integer not null default 0 check(attempts>=0),
 correct_count integer not null default 0 check(correct_count>=0 and correct_count<=attempts),
 streak integer not null default 0 check(streak>=0),
 mastered boolean not null default false,
 last_practiced timestamptz not null default now()
);
create table public.learning_rewards (
 id uuid primary key default gen_random_uuid(),
 class_id uuid not null references public.classes(id),
 student_id uuid not null references public.profiles(id),
 source_type text not null check(source_type in ('word','exercise','submission','manual')),
 source_id text not null,
 proposed_points integer not null default 0 check(proposed_points between 0 and 1000),
 points integer not null default 0 check(points between -1000 and 1000),
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 feedback text not null default '' check(length(feedback)<=2000),
 reviewed_by uuid references public.profiles(id),
 created_at timestamptz not null default now(),
 unique(student_id,source_type,source_id)
);
alter table public.class_levels enable row level security;
alter table public.word_progress enable row level security;
alter table public.learning_rewards enable row level security;
create policy levels_read on public.class_levels for select to authenticated using(owns_class(class_id) or in_class(class_id));
create policy levels_insert on public.class_levels for insert to authenticated with check(owns_class(class_id));
create policy levels_update on public.class_levels for update to authenticated using(owns_class(class_id)) with check(owns_class(class_id));
create policy levels_delete on public.class_levels for delete to authenticated using(owns_class(class_id));
create policy word_progress_read on public.word_progress for select to authenticated using(student_id=auth.uid() or exists(select 1 from public.class_members m where m.student_id=word_progress.student_id and owns_class(m.class_id)));
create policy reward_read on public.learning_rewards for select to authenticated using(student_id=auth.uid() or owns_class(class_id));
create policy reward_insert on public.learning_rewards for insert to authenticated with check(owns_class(class_id) and reviewed_by=auth.uid() and exists(select 1 from public.class_members m where m.student_id=learning_rewards.student_id and m.class_id=learning_rewards.class_id));
create policy reward_update on public.learning_rewards for update to authenticated using(owns_class(class_id)) with check(owns_class(class_id) and reviewed_by=auth.uid() and exists(select 1 from public.class_members m where m.student_id=learning_rewards.student_id and m.class_id=learning_rewards.class_id));
create policy reward_delete on public.learning_rewards for delete to authenticated using(owns_class(class_id));
revoke all on public.class_levels,public.word_progress,public.learning_rewards from anon,authenticated;
grant select,insert,update,delete on public.class_levels to authenticated;
grant select,insert,update,delete on public.learning_rewards to authenticated;
grant select on public.word_progress to authenticated;
grant all on public.class_levels,public.word_progress,public.learning_rewards to service_role;

create function public.queue_learning_reward() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 insert into public.learning_rewards(class_id,student_id,source_type,source_id,proposed_points)
 values(new.class_id,new.student_id,case when tg_table_name='exercises' then 'exercise' else 'submission' end,new.id::text,5)
 on conflict(student_id,source_type,source_id) do nothing;
 return new;
end $$;
create trigger submission_reward after insert on public.submissions for each row execute function public.queue_learning_reward();
create trigger exercise_reward after insert on public.exercises for each row execute function public.queue_learning_reward();
revoke all on function public.queue_learning_reward() from public,anon,authenticated;

create function public.practice_word(word_id uuid, answer text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare target public.vocabulary; progress public.word_progress; correct boolean; was_mastered boolean; own_class uuid;
begin
 select * into target from public.vocabulary where id=word_id and student_id=auth.uid();
 if not found then raise exception 'Word not available' using errcode='42501'; end if;
 if answer is null or length(answer)>200 then raise exception 'Invalid answer' using errcode='22023'; end if;
 correct := lower(trim(regexp_replace(answer,'\s+',' ','g'))) = lower(trim(regexp_replace(target.word,'\s+',' ','g')));
 select mastered into was_mastered from public.word_progress where vocabulary_id=target.id;
 insert into public.word_progress(vocabulary_id,student_id,attempts,correct_count,streak,mastered)
 values(target.id,auth.uid(),1,case when correct then 1 else 0 end,case when correct then 1 else 0 end,false)
 on conflict(vocabulary_id) do update set
 attempts=word_progress.attempts+1,
 correct_count=word_progress.correct_count+case when correct then 1 else 0 end,
 streak=case when correct then word_progress.streak+1 else 0 end,
 mastered=word_progress.mastered or (correct and word_progress.streak+1>=3),
 last_practiced=now()
 returning * into progress;
 if progress.mastered and not coalesce(was_mastered,false) then
  select class_id into own_class from public.class_members where student_id=auth.uid() order by class_id limit 1;
  if own_class is not null then
   insert into public.learning_rewards(class_id,student_id,source_type,source_id,proposed_points)
   values(own_class,auth.uid(),'word',target.id::text,10) on conflict(student_id,source_type,source_id) do nothing;
  end if;
 end if;
 return jsonb_build_object('correct',correct,'word',target.word,'progress',to_jsonb(progress));
end $$;
revoke all on function public.practice_word(uuid,text) from public,anon;
grant execute on function public.practice_word(uuid,text) to authenticated;

create function public.class_leaderboard(target_class uuid)
returns table(student_id uuid,full_name text,points bigint,place bigint)
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if not (public.in_class(target_class) or public.owns_class(target_class)) then
  raise exception 'Class not available' using errcode='42501';
 end if;
 return query with stats as (
 select p.id,p.full_name,
 greatest(0,coalesce((select sum(r.points) from public.learning_rewards r where r.student_id=p.id and r.class_id=target_class and r.status='approved'),0))::bigint as score
 from public.class_members m join public.profiles p on p.id=m.student_id where m.class_id=target_class and p.role='student'
 ) select id,stats.full_name,score,case when score>0 then dense_rank() over(order by score desc) else null end
 from stats order by score desc,stats.full_name,id;
end $$;
revoke all on function public.class_leaderboard(uuid) from public,anon;
grant execute on function public.class_leaderboard(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
