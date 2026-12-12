begin;
alter table public.reading_measurements add column if not exists measurement_basis text not null default 'legacy' check(measurement_basis in ('legacy','correct_60s'));
alter table public.reading_measurements drop constraint if exists reading_measurements_student_id_school_year_month_key;
create unique index if not exists reading_measurements_basis_key on public.reading_measurements(student_id,school_year,month,measurement_basis);
comment on column public.reading_measurements.measurement_basis is 'legacy: original basis unknown, preserved unchanged; correct_60s: actual words correctly read in exactly 60 seconds, never extrapolated';
commit;
