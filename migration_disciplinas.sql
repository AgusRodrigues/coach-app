-- =====================================================================
-- Migracion: todas las disciplinas del atletismo
-- Como usarlo: Supabase > SQL Editor > pegar todo > Run.
-- Correrlo ANTES de publicar el codigo nuevo. Es seguro correrlo mas de una vez.
-- No borra ni modifica tus datos existentes: los copia a las columnas nuevas.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Marca generica: tiempo (centesimas), distancia (centimetros) o puntos
-- ---------------------------------------------------------------------
alter table competitions add column if not exists result_value integer;
alter table competitions add column if not exists goal_value   integer;

-- Lo que ya habia cargado (tiempos) pasa a las columnas nuevas.
-- Las columnas viejas (result_time_cs, goal_time_cs) quedan sin usar: no se borran.
update competitions set result_value = result_time_cs
 where result_value is null and result_time_cs is not null;
update competitions set goal_value = goal_time_cs
 where goal_value is null and goal_time_cs is not null;

-- ---------------------------------------------------------------------
-- 2) La disciplina deja de estar limitada a 100 m, 200 m y "otra"
--    (la lista de pruebas vive en la app: lib/disciplines.ts)
-- ---------------------------------------------------------------------
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'competitions'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%discipline%'
      and pg_get_constraintdef(oid) ilike '%100m%'
  loop
    execute format('alter table competitions drop constraint %I', c.conname);
  end loop;
end $$;

-- "otra" (que era un tiempo) pasa a "otra prueba (tiempo)"
update competitions set discipline = 'otra_tiempo' where discipline = 'otra';

-- Nombre propio para "otra prueba"
alter table competitions add column if not exists discipline_label text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'competitions_discipline_len') then
    alter table competitions add constraint competitions_discipline_len
      check (char_length(discipline) between 1 and 40);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'competitions_label_len') then
    alter table competitions add constraint competitions_label_len
      check (discipline_label is null or char_length(discipline_label) between 1 and 60);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'competitions_values_positive') then
    alter table competitions add constraint competitions_values_positive
      check ((result_value is null or result_value > 0) and (goal_value is null or goal_value > 0));
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 3) Pruebas de una combinada (decatlon, heptatlon, pentatlon)
--    Una fila por prueba: su marca, su viento (si aplica) y sus puntos.
-- ---------------------------------------------------------------------
create table if not exists competition_events (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  competition_id uuid not null references competitions(id) on delete cascade,
  discipline     text not null check (char_length(discipline) between 1 and 40),
  event_order    smallint not null check (event_order between 1 and 12),
  result_value   integer check (result_value is null or result_value > 0),
  wind_ms        numeric(3,1) check (wind_ms between -10 and 10),
  points         integer check (points between 0 and 2000),
  created_at     timestamptz not null default now(),
  unique (competition_id, event_order)
);

create index if not exists competition_events_competition_idx
  on competition_events (competition_id);

alter table competition_events enable row level security;

-- Cada persona ve y modifica solo lo suyo, y solo de competencias que son suyas
drop policy if exists "competition_events_own" on competition_events;
create policy "competition_events_own" on competition_events
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from competitions c
      where c.id = competition_id and c.user_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------
-- 4) Entrenamientos de pista: repeticiones de hasta 10 km
--    (antes el limite era 1000 m: no alcanzaba para mediofondo y fondo)
-- ---------------------------------------------------------------------
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'track_efforts'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%distance_m%'
  loop
    execute format('alter table track_efforts drop constraint %I', c.conname);
  end loop;
end $$;

alter table track_efforts
  add constraint track_efforts_distance_m_check check (distance_m between 10 and 10000);
