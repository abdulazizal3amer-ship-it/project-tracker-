-- =====================================================================
-- 007_project_updates.sql — التحديث الأسبوعي للمشاريع
--
-- One update per project per week (the week starts on Sunday). Writing
-- again in the same week edits that week's update. The project's
-- completion percentage is captured automatically at the time of writing
-- so weeks can be compared. Managers write; project members read.
-- Run after 001–006.
-- =====================================================================

create type public.project_health as enum ('on_track', 'at_risk', 'off_track');

create table public.project_updates (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references public.projects (id) on delete cascade,
  week_start    date not null,
  health        public.project_health not null default 'on_track',
  summary       text not null check (length(trim(summary)) > 0 and length(summary) <= 5000),
  achievements  text check (length(achievements) <= 5000),
  next_steps    text check (length(next_steps) <= 5000),
  risks         text check (length(risks) <= 5000),
  progress      int not null default 0 check (progress between 0 and 100),
  tasks_total   int not null default 0,
  tasks_done    int not null default 0,
  created_by    uuid not null references public.users (id),
  updated_by    uuid references public.users (id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (project_id, week_start)
);

create index project_updates_project_idx on public.project_updates (project_id, week_start desc);

-- Sunday on or before the given date.
create or replace function public.week_start_of(p_date date)
returns date language sql immutable as $$
  select p_date - extract(dow from p_date)::int
$$;

-- Normalise the week, stamp the author and snapshot the progress.
create or replace function public.prepare_project_update()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_total int;
  v_done  int;
begin
  new.week_start := public.week_start_of(coalesce(new.week_start, current_date));
  -- Snapshot progress when written; editing a past week keeps its numbers.
  if tg_op = 'INSERT' or new.week_start >= public.week_start_of(current_date) then
    select count(*), count(*) filter (where status = 'done')
      into v_total, v_done
      from public.tasks where project_id = new.project_id;
    new.tasks_total := v_total;
    new.tasks_done := v_done;
    new.progress := case when v_total = 0 then 0 else round(v_done * 100.0 / v_total)::int end;
  else
    new.tasks_total := old.tasks_total;
    new.tasks_done := old.tasks_done;
    new.progress := old.progress;
  end if;
  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
  else
    new.project_id := old.project_id;   -- an update cannot move to another project
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    new.updated_at := now();
    new.updated_by := auth.uid();
  end if;
  return new;
end $$;

create trigger project_updates_prepare
  before insert or update on public.project_updates
  for each row execute function public.prepare_project_update();

alter table public.project_updates enable row level security;

create policy project_updates_select on public.project_updates for select to authenticated
  using (public.is_project_member(project_id));
create policy project_updates_insert on public.project_updates for insert to authenticated
  with check (public.can_manage_project(project_id));
create policy project_updates_update on public.project_updates for update to authenticated
  using (public.can_manage_project(project_id))
  with check (public.can_manage_project(project_id));
create policy project_updates_delete on public.project_updates for delete to authenticated
  using (public.can_manage_project(project_id));

notify pgrst, 'reload schema';
