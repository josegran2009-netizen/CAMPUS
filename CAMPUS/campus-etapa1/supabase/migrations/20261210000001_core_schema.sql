-- =============================================================================
-- CAMPUS · Esquema principal
-- Catálogo escolar, perfiles, horarios, tareas, eventos, amistades y
-- notificaciones. Todas las tablas tienen RLS activado.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------------
create type public.user_role as enum ('student', 'teacher', 'admin');
create type public.shift_type as enum ('matutino', 'vespertino', 'nocturno', 'mixto');
create type public.schedule_visibility as enum ('private', 'friends');
create type public.block_kind as enum ('class', 'break');
create type public.exception_kind as enum ('no_classes', 'special');
create type public.friendship_status as enum ('pending', 'accepted');
create type public.assignment_kind as enum ('task', 'exam', 'project', 'reminder');
create type public.event_kind as enum ('event', 'exam', 'holiday', 'announcement', 'personal');
create type public.notification_kind as enum (
  'class_start', 'class_end', 'next_class', 'assignment_due',
  'friend_request', 'friend_accepted', 'announcement'
);

-- ---------------------------------------------------------------------------
-- Utilidades
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Catálogo escolar
-- ---------------------------------------------------------------------------
create table public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  short_name text check (short_name is null or char_length(trim(short_name)) between 1 and 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (name)
);

create table public.campuses (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 120),
  city text check (city is null or char_length(city) <= 80),
  state text check (state is null or char_length(state) <= 80),
  timezone text not null default 'America/Mexico_City',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, name)
);
create index campuses_school_idx on public.campuses (school_id);

create table public.semesters (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses (id) on delete cascade,
  number smallint not null check (number between 1 and 12),
  name text not null check (char_length(trim(name)) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (campus_id, number)
);
create index semesters_campus_idx on public.semesters (campus_id);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  semester_id uuid not null references public.semesters (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 20),
  shift public.shift_type not null default 'matutino',
  created_at timestamptz not null default now(),
  unique (semester_id, name)
);
create index groups_semester_idx on public.groups (semester_id);

-- ---------------------------------------------------------------------------
-- Perfiles (1:1 con auth.users). El correo vive sólo en auth.users.
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 80),
  avatar_url text check (avatar_url is null or char_length(avatar_url) <= 500),
  school_id uuid references public.schools (id) on delete set null,
  campus_id uuid references public.campuses (id) on delete set null,
  semester_id uuid references public.semesters (id) on delete set null,
  group_id uuid references public.groups (id) on delete set null,
  shift public.shift_type,
  birthday date check (birthday is null or birthday between date '1900-01-01' and current_date),
  show_birthday boolean not null default false,
  schedule_visibility public.schedule_visibility not null default 'private',
  discoverable boolean not null default true,
  role public.user_role not null default 'student',
  active_schedule_id uuid,
  onboarding_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_group_idx on public.profiles (group_id);
create index profiles_campus_idx on public.profiles (campus_id);
create index profiles_name_search_idx on public.profiles (lower(full_name) text_pattern_ops);

-- ¿El usuario actual es administrador? (security definer evita recursión de RLS)
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
  );
$$;

-- ---------------------------------------------------------------------------
-- Materias y profesores (oficiales por plantel o personales por usuario)
-- ---------------------------------------------------------------------------
create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid references public.campuses (id) on delete cascade,
  owner_id uuid references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  code text check (code is null or char_length(code) <= 20),
  color text not null default '#7C5CFF' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at timestamptz not null default now(),
  constraint subjects_scope check (num_nonnulls(campus_id, owner_id) = 1)
);
create index subjects_campus_idx on public.subjects (campus_id);
create index subjects_owner_idx on public.subjects (owner_id);

create table public.teachers (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid references public.campuses (id) on delete cascade,
  owner_id uuid references auth.users (id) on delete cascade,
  profile_id uuid references public.profiles (id) on delete set null,
  full_name text not null check (char_length(trim(full_name)) between 2 and 100),
  created_at timestamptz not null default now(),
  constraint teachers_scope check (num_nonnulls(campus_id, owner_id) = 1)
);
create index teachers_campus_idx on public.teachers (campus_id);
create index teachers_owner_idx on public.teachers (owner_id);

-- ---------------------------------------------------------------------------
-- Horarios
--   schedules       : un horario oficial por grupo o uno personal por usuario
--   schedule_days   : bloques (clase o receso) por día de la semana ISO
--                     (1 = lunes … 7 = domingo) o por fecha específica
--   schedule_exceptions : días sin clases o con horario especial
-- ---------------------------------------------------------------------------
create table public.schedules (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.groups (id) on delete cascade,
  owner_id uuid references auth.users (id) on delete cascade,
  name text not null default 'Mi horario' check (char_length(trim(name)) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint schedules_scope check (num_nonnulls(group_id, owner_id) = 1)
);
create unique index schedules_one_official_per_group on public.schedules (group_id) where group_id is not null;
create index schedules_owner_idx on public.schedules (owner_id);

alter table public.profiles
  add constraint profiles_active_schedule_fk
  foreign key (active_schedule_id) references public.schedules (id) on delete set null;

create table public.schedule_days (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid not null references public.schedules (id) on delete cascade,
  weekday smallint check (weekday between 1 and 7),
  specific_date date,
  start_time time not null,
  end_time time not null,
  kind public.block_kind not null default 'class',
  subject_id uuid references public.subjects (id) on delete set null,
  teacher_id uuid references public.teachers (id) on delete set null,
  room text check (room is null or char_length(room) <= 40),
  label text check (label is null or char_length(label) <= 60),
  created_at timestamptz not null default now(),
  constraint schedule_days_when check (num_nonnulls(weekday, specific_date) = 1),
  constraint schedule_days_range check (end_time > start_time),
  constraint schedule_days_class_has_title check (
    kind = 'break' or subject_id is not null or label is not null
  )
);
create index schedule_days_schedule_weekday_idx on public.schedule_days (schedule_id, weekday, start_time);
create index schedule_days_schedule_date_idx on public.schedule_days (schedule_id, specific_date) where specific_date is not null;

create table public.schedule_exceptions (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid references public.schedules (id) on delete cascade,
  campus_id uuid references public.campuses (id) on delete cascade,
  date date not null,
  kind public.exception_kind not null default 'no_classes',
  note text check (note is null or char_length(note) <= 120),
  created_at timestamptz not null default now(),
  constraint schedule_exceptions_scope check (num_nonnulls(schedule_id, campus_id) = 1)
);
create unique index schedule_exceptions_schedule_date on public.schedule_exceptions (schedule_id, date) where schedule_id is not null;
create unique index schedule_exceptions_campus_date on public.schedule_exceptions (campus_id, date) where campus_id is not null;

-- Evita bloques empalmados dentro del mismo día de un horario.
create or replace function public.check_schedule_block_overlap()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.schedule_days d
    where d.schedule_id = new.schedule_id
      and d.id <> new.id
      and d.weekday is not distinct from new.weekday
      and d.specific_date is not distinct from new.specific_date
      and d.start_time < new.end_time
      and new.start_time < d.end_time
  ) then
    raise exception 'El bloque se empalma con otro bloque del mismo día'
      using errcode = '23P01';
  end if;
  return new;
end;
$$;

create trigger schedule_days_no_overlap
  before insert or update on public.schedule_days
  for each row execute function public.check_schedule_block_overlap();

-- ¿Puede el usuario actual editar este horario? (dueño o administrador)
create or replace function public.can_edit_schedule(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.schedules s
    where s.id = target
      and (s.owner_id = auth.uid() or (s.group_id is not null and public.is_admin()))
  );
$$;

-- ---------------------------------------------------------------------------
-- Amistades
-- ---------------------------------------------------------------------------
create table public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status public.friendship_status not null default 'pending',
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  constraint friendships_not_self check (requester_id <> addressee_id)
);
create unique index friendships_pair_unique on public.friendships (
  least(requester_id, addressee_id), greatest(requester_id, addressee_id)
);
create index friendships_addressee_idx on public.friendships (addressee_id, status);
create index friendships_requester_idx on public.friendships (requester_id, status);

create or replace function public.are_friends(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.requester_id = a and f.addressee_id = b)
        or (f.requester_id = b and f.addressee_id = a))
  );
$$;

-- ¿Puede el usuario actual ver este horario?
--   · oficial de grupo  -> cualquier usuario autenticado
--   · personal          -> su dueño, un administrador, o un amigo aceptado
--                          cuando el dueño lo compartió con amigos
create or replace function public.can_view_schedule(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.schedules s
    left join public.profiles p on p.id = s.owner_id
    where s.id = target
      and (
        s.group_id is not null
        or s.owner_id = auth.uid()
        or public.is_admin()
        or (p.schedule_visibility = 'friends' and public.are_friends(auth.uid(), s.owner_id))
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- Tareas, exámenes, proyectos y recordatorios (privados del usuario)
-- ---------------------------------------------------------------------------
create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  subject_id uuid references public.subjects (id) on delete set null,
  kind public.assignment_kind not null default 'task',
  title text not null check (char_length(trim(title)) between 1 and 120),
  description text check (description is null or char_length(description) <= 2000),
  due_at timestamptz,
  remind_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index assignments_owner_due_idx on public.assignments (owner_id, due_at);

-- ---------------------------------------------------------------------------
-- Eventos: oficiales (plantel o grupo) o personales
-- ---------------------------------------------------------------------------
create table public.events (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid references public.campuses (id) on delete cascade,
  group_id uuid references public.groups (id) on delete cascade,
  owner_id uuid references auth.users (id) on delete cascade,
  kind public.event_kind not null default 'event',
  title text not null check (char_length(trim(title)) between 1 and 120),
  description text check (description is null or char_length(description) <= 2000),
  location text check (location is null or char_length(location) <= 120),
  starts_at timestamptz not null,
  ends_at timestamptz,
  all_day boolean not null default false,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  constraint events_scope check (num_nonnulls(campus_id, group_id, owner_id) = 1),
  constraint events_range check (ends_at is null or ends_at >= starts_at)
);
create index events_campus_start_idx on public.events (campus_id, starts_at);
create index events_group_start_idx on public.events (group_id, starts_at);
create index events_owner_start_idx on public.events (owner_id, starts_at);

-- ---------------------------------------------------------------------------
-- Notificaciones (las crea el servidor o triggers; el usuario sólo las lee)
-- ---------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind public.notification_kind not null,
  title text not null check (char_length(title) <= 120),
  body text check (body is null or char_length(body) <= 500),
  data jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index notifications_user_unread_idx on public.notifications (user_id) where read_at is null;

-- ---------------------------------------------------------------------------
-- Triggers de perfil
-- ---------------------------------------------------------------------------

-- Crea el perfil al registrarse.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    left(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 80)
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Protege campos sensibles y deriva la jerarquía escolar a partir del grupo.
create or replace function public.profiles_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_semester uuid;
  v_campus uuid;
  v_school uuid;
begin
  -- Sólo un administrador (o el backend con service_role) puede cambiar roles.
  if tg_op = 'UPDATE' and new.role is distinct from old.role
     and auth.uid() is not null and not public.is_admin() then
    raise exception 'No tienes permiso para cambiar el rol' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.id is distinct from old.id then
    raise exception 'No se puede cambiar el identificador' using errcode = '42501';
  end if;
  new.created_at := case when tg_op = 'UPDATE' then old.created_at else new.created_at end;

  -- Jerarquía coherente: grupo -> semestre -> plantel -> escuela.
  if new.group_id is not null then
    select g.semester_id, s.campus_id, c.school_id
      into v_semester, v_campus, v_school
    from public.groups g
    join public.semesters s on s.id = g.semester_id
    join public.campuses c on c.id = s.campus_id
    where g.id = new.group_id;
    new.semester_id := v_semester;
    new.campus_id := v_campus;
    new.school_id := v_school;
  elsif new.semester_id is not null then
    select s.campus_id, c.school_id into v_campus, v_school
    from public.semesters s join public.campuses c on c.id = s.campus_id
    where s.id = new.semester_id;
    new.campus_id := v_campus;
    new.school_id := v_school;
  elsif new.campus_id is not null then
    select c.school_id into v_school from public.campuses c where c.id = new.campus_id;
    new.school_id := v_school;
  end if;

  -- El horario activo debe ser uno que el usuario pueda ver:
  -- el oficial de su grupo o uno propio.
  if new.active_schedule_id is not null and not exists (
    select 1 from public.schedules s
    where s.id = new.active_schedule_id
      and (s.owner_id = new.id or (s.group_id is not null and s.group_id = new.group_id))
  ) then
    raise exception 'El horario seleccionado no corresponde a tu grupo' using errcode = '42501';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_guard
  before insert or update on public.profiles
  for each row execute function public.profiles_guard();

create trigger schools_updated_at before update on public.schools
  for each row execute function public.set_updated_at();
create trigger campuses_updated_at before update on public.campuses
  for each row execute function public.set_updated_at();
create trigger schedules_updated_at before update on public.schedules
  for each row execute function public.set_updated_at();
create trigger assignments_updated_at before update on public.assignments
  for each row execute function public.set_updated_at();

-- Notifica solicitudes de amistad y aceptaciones.
create or replace function public.friendships_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  if tg_op = 'INSERT' then
    select full_name into v_name from public.profiles where id = new.requester_id;
    insert into public.notifications (user_id, kind, title, body, data)
    values (new.addressee_id, 'friend_request', 'Nueva solicitud de amistad',
            coalesce(nullif(v_name, ''), 'Alguien') || ' quiere agregarte',
            jsonb_build_object('friendship_id', new.id, 'from', new.requester_id));
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'accepted' then
    select full_name into v_name from public.profiles where id = new.addressee_id;
    insert into public.notifications (user_id, kind, title, body, data)
    values (new.requester_id, 'friend_accepted', 'Solicitud aceptada',
            coalesce(nullif(v_name, ''), 'Tu compañero') || ' aceptó tu solicitud',
            jsonb_build_object('friendship_id', new.id, 'from', new.addressee_id));
  end if;
  return new;
end;
$$;

create trigger friendships_notify
  after insert or update on public.friendships
  for each row execute function public.friendships_notify();

-- Una solicitud sólo puede pasar de pendiente a aceptada (no al revés)
-- y sólo la puede aceptar el destinatario.
create or replace function public.friendships_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.requester_id <> old.requester_id or new.addressee_id <> old.addressee_id then
    raise exception 'No se pueden cambiar los participantes' using errcode = '42501';
  end if;
  if old.status = 'accepted' and new.status <> 'accepted' then
    raise exception 'Una amistad aceptada no puede volver a pendiente' using errcode = '42501';
  end if;
  if new.status = 'accepted' and old.status = 'pending' then
    if auth.uid() is not null and auth.uid() <> old.addressee_id then
      raise exception 'Sólo el destinatario puede aceptar la solicitud' using errcode = '42501';
    end if;
    new.responded_at := now();
  end if;
  return new;
end;
$$;

create trigger friendships_guard
  before update on public.friendships
  for each row execute function public.friendships_guard();

-- ---------------------------------------------------------------------------
-- Vista pública de perfiles: sólo campos no sensibles.
-- Nunca expone correo, rol, horario ni (salvo consentimiento) cumpleaños.
-- ---------------------------------------------------------------------------
create or replace view public.public_profiles
with (security_barrier = true)
as
select
  p.id,
  p.full_name,
  p.avatar_url,
  p.campus_id,
  p.semester_id,
  p.group_id,
  case
    when p.show_birthday and (p.id = auth.uid() or public.are_friends(auth.uid(), p.id))
      then to_char(p.birthday, 'MM-DD')
  end as birthday_md,
  (p.schedule_visibility = 'friends' and public.are_friends(auth.uid(), p.id)) as schedule_shared
from public.profiles p
where auth.uid() is not null
  and (
    p.id = auth.uid()
    or p.discoverable
    or public.are_friends(auth.uid(), p.id)
    or exists (
      select 1 from public.friendships f
      where (f.requester_id = auth.uid() and f.addressee_id = p.id)
         or (f.addressee_id = auth.uid() and f.requester_id = p.id)
    )
  );

revoke all on public.public_profiles from anon;
grant select on public.public_profiles to authenticated;

-- Copia un horario visible (normalmente el oficial del grupo) como horario
-- personal del usuario, para que lo personalice.
create or replace function public.clone_schedule(source uuid, new_name text default 'Mi horario')
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_new uuid;
begin
  if auth.uid() is null then
    raise exception 'Necesitas iniciar sesión' using errcode = '42501';
  end if;
  if not public.can_view_schedule(source) then
    raise exception 'No puedes copiar este horario' using errcode = '42501';
  end if;

  insert into public.schedules (owner_id, name)
  values (auth.uid(), coalesce(nullif(trim(new_name), ''), 'Mi horario'))
  returning id into v_new;

  insert into public.schedule_days
    (schedule_id, weekday, specific_date, start_time, end_time, kind, subject_id, teacher_id, room, label)
  select v_new, d.weekday, d.specific_date, d.start_time, d.end_time, d.kind,
         d.subject_id, d.teacher_id, d.room, d.label
  from public.schedule_days d
  where d.schedule_id = source;

  insert into public.schedule_exceptions (schedule_id, date, kind, note)
  select v_new, e.date, e.kind, e.note
  from public.schedule_exceptions e
  where e.schedule_id = source;

  return v_new;
end;
$$;

-- =============================================================================
-- Row Level Security
-- =============================================================================
alter table public.schools enable row level security;
alter table public.campuses enable row level security;
alter table public.semesters enable row level security;
alter table public.groups enable row level security;
alter table public.profiles enable row level security;
alter table public.subjects enable row level security;
alter table public.teachers enable row level security;
alter table public.schedules enable row level security;
alter table public.schedule_days enable row level security;
alter table public.schedule_exceptions enable row level security;
alter table public.friendships enable row level security;
alter table public.assignments enable row level security;
alter table public.events enable row level security;
alter table public.notifications enable row level security;

-- Catálogo: lectura para usuarios autenticados, escritura sólo administradores.
create policy "catalogo: lectura" on public.schools for select to authenticated using (true);
create policy "catalogo: admin escribe" on public.schools for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "catalogo: lectura" on public.campuses for select to authenticated using (true);
create policy "catalogo: admin escribe" on public.campuses for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "catalogo: lectura" on public.semesters for select to authenticated using (true);
create policy "catalogo: admin escribe" on public.semesters for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "catalogo: lectura" on public.groups for select to authenticated using (true);
create policy "catalogo: admin escribe" on public.groups for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Perfiles: cada quien ve y edita el suyo; administradores ven todos.
-- Otros usuarios sólo acceden mediante la vista public_profiles.
create policy "perfil: leer el propio" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy "perfil: editar el propio" on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- Materias y profesores: oficiales visibles para todos; personales sólo al dueño.
create policy "materias: lectura" on public.subjects for select to authenticated
  using (campus_id is not null or owner_id = auth.uid());
create policy "materias: crear propias" on public.subjects for insert to authenticated
  with check ((owner_id = auth.uid() and campus_id is null) or (campus_id is not null and public.is_admin()));
create policy "materias: editar" on public.subjects for update to authenticated
  using (owner_id = auth.uid() or (campus_id is not null and public.is_admin()))
  with check ((owner_id = auth.uid() and campus_id is null) or (campus_id is not null and public.is_admin()));
create policy "materias: borrar" on public.subjects for delete to authenticated
  using (owner_id = auth.uid() or (campus_id is not null and public.is_admin()));

create policy "profesores: lectura" on public.teachers for select to authenticated
  using (campus_id is not null or owner_id = auth.uid());
create policy "profesores: crear" on public.teachers for insert to authenticated
  with check ((owner_id = auth.uid() and campus_id is null) or (campus_id is not null and public.is_admin()));
create policy "profesores: editar" on public.teachers for update to authenticated
  using (owner_id = auth.uid() or (campus_id is not null and public.is_admin()))
  with check ((owner_id = auth.uid() and campus_id is null) or (campus_id is not null and public.is_admin()));
create policy "profesores: borrar" on public.teachers for delete to authenticated
  using (owner_id = auth.uid() or (campus_id is not null and public.is_admin()));

-- Horarios: un estudiante sólo crea/edita los suyos; los oficiales sólo admins.
create policy "horarios: lectura" on public.schedules for select to authenticated
  using (group_id is not null or owner_id = auth.uid() or public.can_view_schedule(id));
create policy "horarios: crear" on public.schedules for insert to authenticated
  with check ((owner_id = auth.uid() and group_id is null) or (group_id is not null and public.is_admin()));
create policy "horarios: editar" on public.schedules for update to authenticated
  using (public.can_edit_schedule(id))
  with check ((owner_id = auth.uid() and group_id is null) or (group_id is not null and public.is_admin()));
create policy "horarios: borrar" on public.schedules for delete to authenticated
  using (public.can_edit_schedule(id));

-- Bloques: lectura si se puede ver el horario; escritura si se puede editar.
-- Una materia o profesor referenciado debe ser oficial o propio.
create policy "bloques: lectura" on public.schedule_days for select to authenticated
  using (public.can_view_schedule(schedule_id));
create policy "bloques: escribir" on public.schedule_days for all to authenticated
  using (public.can_edit_schedule(schedule_id))
  with check (
    public.can_edit_schedule(schedule_id)
    and (subject_id is null or exists (
      select 1 from public.subjects s
      where s.id = subject_id and (s.campus_id is not null or s.owner_id = auth.uid())))
    and (teacher_id is null or exists (
      select 1 from public.teachers t
      where t.id = teacher_id and (t.campus_id is not null or t.owner_id = auth.uid())))
  );

create policy "excepciones: lectura" on public.schedule_exceptions for select to authenticated
  using (campus_id is not null or public.can_view_schedule(schedule_id));
create policy "excepciones: escribir" on public.schedule_exceptions for all to authenticated
  using ((schedule_id is not null and public.can_edit_schedule(schedule_id)) or (campus_id is not null and public.is_admin()))
  with check ((schedule_id is not null and public.can_edit_schedule(schedule_id)) or (campus_id is not null and public.is_admin()));

-- Amistades: sólo participantes.
create policy "amistades: participantes leen" on public.friendships for select to authenticated
  using (auth.uid() in (requester_id, addressee_id));
create policy "amistades: enviar solicitud" on public.friendships for insert to authenticated
  with check (requester_id = auth.uid() and status = 'pending');
create policy "amistades: destinatario responde" on public.friendships for update to authenticated
  using (addressee_id = auth.uid()) with check (addressee_id = auth.uid());
create policy "amistades: cualquiera de los dos elimina" on public.friendships for delete to authenticated
  using (auth.uid() in (requester_id, addressee_id));

-- Tareas: privadas.
create policy "tareas: dueño" on public.assignments for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Eventos: personales para el dueño; oficiales para su plantel o grupo.
create policy "eventos: lectura" on public.events for select to authenticated
  using (
    owner_id = auth.uid()
    or public.is_admin()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and ((events.campus_id is not null and p.campus_id = events.campus_id)
          or (events.group_id is not null and p.group_id = events.group_id))
    )
  );
create policy "eventos: personales" on public.events for insert to authenticated
  with check ((owner_id = auth.uid() and kind = 'personal') or (owner_id is null and public.is_admin()));
create policy "eventos: editar" on public.events for update to authenticated
  using (owner_id = auth.uid() or (owner_id is null and public.is_admin()))
  with check ((owner_id = auth.uid() and kind = 'personal') or (owner_id is null and public.is_admin()));
create policy "eventos: borrar" on public.events for delete to authenticated
  using (owner_id = auth.uid() or (owner_id is null and public.is_admin()));

-- Notificaciones: el usuario lee, marca como leídas y borra las suyas.
create policy "notificaciones: leer propias" on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy "notificaciones: marcar leídas" on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "notificaciones: borrar propias" on public.notifications for delete to authenticated
  using (user_id = auth.uid());

-- El rol anónimo no necesita acceso a ninguna tabla.
revoke all on all tables in schema public from anon;
revoke execute on function public.clone_schedule(uuid, text) from anon, public;
grant execute on function public.clone_schedule(uuid, text) to authenticated;

-- Las notificaciones sólo se pueden marcar como leídas (no reescribir).
revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;
