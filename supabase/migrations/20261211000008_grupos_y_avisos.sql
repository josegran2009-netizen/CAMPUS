-- =============================================================================
-- CAMPUS · Etapa 2.6: chats de grupo, avisos de clase y borrar usuarios
--   1. Chats de grupo entre amigos (tablas, reglas, funciones y avisos push)
--   2. "El profe no vino" y "Nos dejan ir antes" (avisos del grupo escolar)
--   3. Avisos de clase: ya no avisan de clases canceladas
--   4. Contador de no leídos: suma también los chats de grupo
-- Ejecuta este archivo UNA sola vez en el SQL Editor de Supabase.
-- =============================================================================

-- 1. CHATS DE GRUPO ------------------------------------------------------------
-- (Se llaman "chat_groups" para no confundirlos con los grupos escolares "groups".)
create table public.chat_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 60),
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create table public.chat_group_members (
  group_id uuid not null references public.chat_groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  is_owner boolean not null default false,
  joined_at timestamptz not null default now(),
  last_read_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index chat_group_members_user_idx on public.chat_group_members (user_id);

create table public.group_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.chat_groups (id) on delete cascade,
  -- Si se borra la cuenta del que escribió, el mensaje se queda sin autor.
  sender_id uuid references public.profiles (id) on delete set null default auth.uid(),
  body text not null check (char_length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index group_messages_group_idx on public.group_messages (group_id, created_at desc);

-- ¿El usuario actual pertenece a este chat? (security definer evita recursión de RLS)
create or replace function public.is_chat_member(p_group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.chat_group_members m
    where m.group_id = p_group and m.user_id = auth.uid()
  );
$$;
revoke execute on function public.is_chat_member(uuid) from anon, public;
grant execute on function public.is_chat_member(uuid) to authenticated;

-- ¿El usuario actual es dueño de este chat?
create or replace function public.is_chat_owner(p_group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.chat_group_members m
    where m.group_id = p_group and m.user_id = auth.uid() and m.is_owner
  );
$$;
revoke execute on function public.is_chat_owner(uuid) from anon, public;
grant execute on function public.is_chat_owner(uuid) to authenticated;

alter table public.chat_groups enable row level security;
alter table public.chat_group_members enable row level security;
alter table public.group_messages enable row level security;

-- Sólo los integrantes ven el chat, sus integrantes y sus mensajes.
create policy "chats: integrantes leen" on public.chat_groups for select to authenticated
  using (public.is_chat_member(id));
create policy "chats: integrantes leen integrantes" on public.chat_group_members for select to authenticated
  using (public.is_chat_member(group_id));
-- Salir del grupo (uno mismo) o quitar a alguien (el dueño del grupo).
create policy "chats: salir o quitar" on public.chat_group_members for delete to authenticated
  using (user_id = auth.uid() or public.is_chat_owner(group_id));
create policy "chats: leer mensajes" on public.group_messages for select to authenticated
  using (public.is_chat_member(group_id));
create policy "chats: enviar mensajes" on public.group_messages for insert to authenticated
  with check (sender_id = auth.uid() and public.is_chat_member(group_id));
create policy "chats: borrar mensajes propios" on public.group_messages for delete to authenticated
  using (sender_id = auth.uid());

-- Crear grupos y agregar integrantes sólo con las funciones de abajo.
revoke all on public.chat_groups, public.chat_group_members, public.group_messages from anon;
revoke insert, update on public.chat_groups, public.chat_group_members from authenticated;
revoke update on public.group_messages from authenticated;

-- Crea un chat de grupo con amigos del usuario actual. Devuelve el id.
create or replace function public.create_chat_group(p_name text, p_members uuid[])
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_id uuid;
  v_members uuid[];
begin
  if v_me is null then
    raise exception 'Necesitas iniciar sesión' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_name, ''))) not between 1 and 60 then
    raise exception 'Escribe un nombre de 1 a 60 caracteres' using errcode = '23514';
  end if;
  select coalesce(array_agg(distinct m), '{}') into v_members
  from unnest(coalesce(p_members, '{}')) m where m <> v_me;
  if cardinality(v_members) < 1 then
    raise exception 'Elige al menos a un amigo' using errcode = '23514';
  end if;
  if cardinality(v_members) > 60 then
    raise exception 'Máximo 60 integrantes' using errcode = '23514';
  end if;
  if exists (select 1 from unnest(v_members) m where not public.are_friends(v_me, m)) then
    raise exception 'Sólo puedes agregar a tus amigos' using errcode = '42501';
  end if;

  insert into public.chat_groups (name, created_by) values (trim(p_name), v_me) returning id into v_id;
  insert into public.chat_group_members (group_id, user_id, is_owner) values (v_id, v_me, true);
  insert into public.chat_group_members (group_id, user_id)
  select v_id, m from unnest(v_members) m;
  return v_id;
end;
$$;
revoke execute on function public.create_chat_group(text, uuid[]) from anon, public;
grant execute on function public.create_chat_group(text, uuid[]) to authenticated;

-- Cualquier integrante puede agregar a SUS amigos al grupo.
create or replace function public.add_chat_group_members(p_group uuid, p_members uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
begin
  if not public.is_chat_member(p_group) then
    raise exception 'No perteneces a este grupo' using errcode = '42501';
  end if;
  if exists (select 1 from unnest(coalesce(p_members, '{}')) m where m = v_me or not public.are_friends(v_me, m)) then
    raise exception 'Sólo puedes agregar a tus amigos' using errcode = '42501';
  end if;
  if (select count(*) from public.chat_group_members where group_id = p_group) + cardinality(coalesce(p_members, '{}')) > 61 then
    raise exception 'Máximo 60 integrantes' using errcode = '23514';
  end if;
  insert into public.chat_group_members (group_id, user_id)
  select p_group, m from unnest(p_members) m
  on conflict do nothing;
end;
$$;
revoke execute on function public.add_chat_group_members(uuid, uuid[]) from anon, public;
grant execute on function public.add_chat_group_members(uuid, uuid[]) to authenticated;

-- Marca el grupo como leído para el usuario actual.
create or replace function public.mark_chat_group_read(p_group uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.chat_group_members set last_read_at = now()
  where group_id = p_group and user_id = auth.uid();
$$;
revoke execute on function public.mark_chat_group_read(uuid) from anon, public;
grant execute on function public.mark_chat_group_read(uuid) to authenticated;

-- Integrantes de un grupo con nombre y foto (aunque no sean amigos tuyos).
create or replace function public.chat_group_people(p_group uuid)
returns table (id uuid, full_name text, avatar_url text, is_owner boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.full_name, p.avatar_url, m.is_owner
  from public.chat_group_members m
  join public.profiles p on p.id = m.user_id
  where m.group_id = p_group and public.is_chat_member(p_group)
  order by m.is_owner desc, p.full_name;
$$;
revoke execute on function public.chat_group_people(uuid) from anon, public;
grant execute on function public.chat_group_people(uuid) to authenticated;

-- Lista de mis grupos con su último mensaje y no leídos.
create or replace function public.my_chat_groups()
returns table (id uuid, name text, members bigint, last_body text, last_at timestamptz, last_sender text, last_from_me boolean, unread bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select g.id, g.name,
    (select count(*) from public.chat_group_members x where x.group_id = g.id),
    lm.body, coalesce(lm.created_at, g.created_at), lm.sender_name, lm.sender_id = auth.uid(),
    (select count(*) from public.group_messages u
      where u.group_id = g.id and u.created_at > me.last_read_at and u.sender_id is distinct from auth.uid())
  from public.chat_group_members me
  join public.chat_groups g on g.id = me.group_id
  left join lateral (
    select gm.body, gm.created_at, gm.sender_id, split_part(p.full_name, ' ', 1) as sender_name
    from public.group_messages gm
    left join public.profiles p on p.id = gm.sender_id
    where gm.group_id = g.id
    order by gm.created_at desc
    limit 1
  ) lm on true
  where me.user_id = auth.uid()
  order by coalesce(lm.created_at, g.created_at) desc;
$$;
revoke execute on function public.my_chat_groups() from anon, public;
grant execute on function public.my_chat_groups() to authenticated;

-- Si el dueño sale, el integrante más antiguo queda como dueño.
-- Si ya no queda nadie, se borra el grupo.
create or replace function public.chat_group_members_after_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_next uuid;
begin
  if not exists (select 1 from public.chat_group_members where group_id = old.group_id) then
    delete from public.chat_groups where id = old.group_id;
  elsif old.is_owner and not exists (select 1 from public.chat_group_members where group_id = old.group_id and is_owner) then
    select user_id into v_next from public.chat_group_members
    where group_id = old.group_id order by joined_at limit 1;
    update public.chat_group_members set is_owner = true where group_id = old.group_id and user_id = v_next;
  end if;
  return null;
end;
$$;
create trigger chat_group_members_after_delete
  after delete on public.chat_group_members
  for each row execute function public.chat_group_members_after_delete();

-- Aviso push a los integrantes (menos al que escribió).
create or replace function private.group_messages_push()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group text;
  v_name text;
  v_member uuid;
begin
  select name into v_group from public.chat_groups where id = new.group_id;
  select nullif(split_part(full_name, ' ', 1), '') into v_name from public.profiles where id = new.sender_id;
  for v_member in
    select user_id from public.chat_group_members
    where group_id = new.group_id and user_id is distinct from new.sender_id
  loop
    perform private.enqueue_push(v_member, 'messages', coalesce(v_group, 'Grupo'),
      coalesce(v_name, 'Alguien') || ': ' || left(new.body, 180),
      '/mensajes/grupos/' || new.group_id, 'gmsg-' || new.group_id);
  end loop;
  return null;
end;
$$;
create trigger group_messages_push
  after insert on public.group_messages
  for each row execute function private.group_messages_push();

-- Mensajes en tiempo real.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.group_messages;
    exception when duplicate_object then null;
    end;
  end if;
end $$;

-- 2. AVISOS DE CLASE: "EL PROFE NO VINO" Y "NOS DEJAN IR ANTES" ---------------
--   teacher_absent  : la clase de start_time a end_time no hay (title = materia)
--   early_dismissal : desde start_time ya no hay clases ese día
create table public.class_changes (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  date date not null,
  kind text not null check (kind in ('teacher_absent', 'early_dismissal')),
  start_time time not null,
  end_time time,
  title text check (title is null or char_length(title) <= 80),
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  constraint class_changes_absent_range check (
    kind <> 'teacher_absent' or (end_time is not null and end_time > start_time)
  )
);
create unique index class_changes_absent_unique on public.class_changes (group_id, date, start_time) where kind = 'teacher_absent';
create unique index class_changes_dismissal_unique on public.class_changes (group_id, date) where kind = 'early_dismissal';
create index class_changes_group_date_idx on public.class_changes (group_id, date);

alter table public.class_changes enable row level security;
-- Los alumnos del grupo (y los admins) ven los avisos. Sólo los admins los crean o quitan.
create policy "avisos: grupo lee" on public.class_changes for select to authenticated
  using (
    public.is_admin()
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.group_id = class_changes.group_id)
  );
create policy "avisos: admin crea" on public.class_changes for insert to authenticated
  with check (public.is_admin() and created_by = auth.uid());
create policy "avisos: admin borra" on public.class_changes for delete to authenticated
  using (public.is_admin());
revoke all on public.class_changes from anon;
revoke update on public.class_changes from authenticated;

-- Avisa por push a todo el grupo (respeta "avisos de clase" de cada alumno).
create or replace function private.class_changes_push()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_title text;
  v_body text;
  v_when text;
begin
  v_when := case when new.date = (now() at time zone 'America/Mexico_City')::date then 'Hoy'
                 else 'El ' || to_char(new.date, 'DD/MM') end;
  if new.kind = 'teacher_absent' then
    v_title := 'El profe no vino';
    v_body := v_when || ' no hay ' || coalesce(new.title, 'clase') || ' (' || to_char(new.start_time, 'FMHH12:MI AM') || '). Tienes hora libre.';
  else
    v_title := 'Nos dejan ir antes';
    v_body := v_when || ' ya no hay clases desde las ' || to_char(new.start_time, 'FMHH12:MI AM') || '.';
  end if;
  for v_user in
    select p.id from public.profiles p
    where p.group_id = new.group_id and p.notify_classes and p.id is distinct from new.created_by
  loop
    perform private.enqueue_push(v_user, 'classes', v_title, v_body, '/inicio', 'change-' || new.id);
  end loop;
  return null;
end;
$$;
create trigger class_changes_push
  after insert on public.class_changes
  for each row execute function private.class_changes_push();

-- 3. AVISOS DE CLASE: igual que antes, pero sin avisar clases canceladas -------
create or replace function public.claim_class_reminders()
returns table (user_id uuid, title text, body text, url text, tag text)
language sql
volatile
security definer
set search_path = ''
as $$
  with users as (
    select p.id, p.active_schedule_id as schedule_id, p.campus_id, p.group_id, p.notify_minutes_before as mins,
           (now() at time zone coalesce(c.timezone, 'America/Mexico_City')) as lnow
    from public.profiles p
    left join public.campuses c on c.id = p.campus_id
    where p.notify_classes
      and p.active_schedule_id is not null
      and exists (select 1 from public.push_subscriptions s where s.user_id = p.id)
  ),
  days as (
    select u.*, u.lnow::date as ldate, extract(isodow from u.lnow)::int as wd,
      coalesce(
        (select e.kind from public.schedule_exceptions e where e.schedule_id = u.schedule_id and e.date = u.lnow::date),
        (select e.kind from public.schedule_exceptions e where e.campus_id = u.campus_id and e.date = u.lnow::date)
      ) as exc
    from users u
  ),
  special as (
    select d.*,
      (coalesce(d.exc = 'special', false) or exists (
        select 1 from public.schedule_days b where b.schedule_id = d.schedule_id and b.specific_date = d.ldate
      )) as is_special
    from days d
    where d.exc is distinct from 'no_classes'
  ),
  due as (
    select s.id as user_id, b.id as block_id, s.ldate, b.start_time, b.end_time, b.room,
           coalesce(sub.name, b.label, 'Clase') as subject
    from special s
    join public.schedule_days b on b.schedule_id = s.schedule_id
    left join public.subjects sub on sub.id = b.subject_id
    where b.kind = 'class'
      and ((s.is_special and b.specific_date = s.ldate)
        or (not s.is_special and b.specific_date is null and b.weekday = s.wd))
      and (s.ldate + b.start_time) - make_interval(mins => s.mins) <= s.lnow
      and s.lnow < (s.ldate + b.start_time)
      and not exists (
        select 1 from public.class_changes cc
        where cc.group_id = s.group_id and cc.date = s.ldate
          and ((cc.kind = 'teacher_absent' and cc.start_time < b.end_time and b.start_time < cc.end_time)
            or (cc.kind = 'early_dismissal' and b.start_time >= cc.start_time))
      )
  ),
  ins as (
    insert into public.push_log (user_id, key)
    select d.user_id, 'class:' || d.block_id || ':' || d.ldate from due d
    on conflict do nothing
    returning push_log.user_id, push_log.key
  )
  select d.user_id,
         'Sigue: ' || d.subject,
         'Empieza a las ' || to_char(d.start_time, 'FMHH12:MI AM') || ' y termina a las ' || to_char(d.end_time, 'FMHH12:MI AM')
           || coalesce(' · Salón ' || d.room, ''),
         '/inicio',
         'class-' || d.block_id
  from due d
  join ins on ins.user_id = d.user_id and ins.key = 'class:' || d.block_id || ':' || d.ldate;
$$;
revoke execute on function public.claim_class_reminders() from public, anon, authenticated;
grant execute on function public.claim_class_reminders() to service_role;

-- 4. NAVEGACIÓN: los no leídos incluyen los chats de grupo --------------------
create or replace function public.my_nav_info()
returns table (group_label text, pending_requests bigint, unread_messages bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    (select concat_ws(' · ', s.number || '° semestre', 'Grupo ' || g.name)
       from public.profiles p
       join public.groups g on g.id = p.group_id
       join public.semesters s on s.id = g.semester_id
      where p.id = auth.uid()),
    (select count(*) from public.friendships f where f.addressee_id = auth.uid() and f.status = 'pending'),
    (select count(*) from public.messages m where m.recipient_id = auth.uid() and m.read_at is null)
    + (select count(*) from public.chat_group_members me
         join public.group_messages gm on gm.group_id = me.group_id
        where me.user_id = auth.uid() and gm.created_at > me.last_read_at and gm.sender_id is distinct from auth.uid());
$$;
revoke execute on function public.my_nav_info() from anon, public;
grant execute on function public.my_nav_info() to authenticated;
