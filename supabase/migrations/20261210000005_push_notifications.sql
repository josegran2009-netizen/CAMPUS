-- =============================================================================
-- CAMPUS · Etapa 2.2: notificaciones push
--   · Aviso antes de cada clase (qué clase sigue, a qué hora empieza y termina)
--   · Solicitudes de amistad y solicitudes aceptadas
--   · Mensajes nuevos
-- El envío lo hace la app en Vercel (/api/push/dispatch). Supabase la llama
-- cada minuto con pg_cron y al instante con pg_net cuando hay algo en la cola.
-- =============================================================================

-- 1. Preferencias en el perfil -------------------------------------------------
alter table public.profiles
  add column if not exists notify_classes boolean not null default true,
  add column if not exists notify_minutes_before smallint not null default 5
    check (notify_minutes_before between 1 and 60),
  add column if not exists notify_friends boolean not null default true,
  add column if not exists notify_messages boolean not null default true;

-- 2. Suscripciones push (una por dispositivo/navegador) -----------------------
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  user_agent text check (user_agent is null or char_length(user_agent) <= 300),
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
create policy "push: ver propias" on public.push_subscriptions for select to authenticated
  using (user_id = auth.uid());
create policy "push: borrar propias" on public.push_subscriptions for delete to authenticated
  using (user_id = auth.uid());
revoke all on public.push_subscriptions from anon;

-- Registra (o reasigna) la suscripción de este dispositivo al usuario actual.
create or replace function public.register_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Necesitas iniciar sesión' using errcode = '42501';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        user_agent = excluded.user_agent, created_at = now();
end;
$$;
revoke execute on function public.register_push_subscription(text, text, text, text) from anon, public;
grant execute on function public.register_push_subscription(text, text, text, text) to authenticated;

-- 3. Configuración privada (no expuesta por la API) ----------------------------
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.app_config (
  key text primary key,
  value text not null
);

-- Secreto compartido con Vercel (variable CRON_SECRET). Se genera una vez.
insert into private.app_config (key, value)
values ('dispatch_secret', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (key) do nothing;

-- 4. Cola de envíos y registro anti-duplicados --------------------------------
create table public.push_outbox (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  body text,
  url text not null default '/inicio',
  tag text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index push_outbox_pending_idx on public.push_outbox (created_at) where sent_at is null;
alter table public.push_outbox enable row level security; -- sin políticas: sólo el backend

create table public.push_log (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.push_log enable row level security; -- sin políticas: sólo el backend

revoke all on public.push_outbox, public.push_log from anon, authenticated;

-- Llama a la app en Vercel para que envíe ya (si pg_net y la URL están configurados).
create or replace function private.kick_dispatch()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  select value into v_url from private.app_config where key = 'dispatch_url';
  select value into v_secret from private.app_config where key = 'dispatch_secret';
  if v_url is null or to_regnamespace('net') is null then
    return;
  end if;
  execute 'select net.http_post(url := $1, headers := $2, body := $3, timeout_milliseconds := 8000)'
    using v_url,
          jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_secret),
          '{}'::jsonb;
exception when others then
  raise warning 'kick_dispatch: %', sqlerrm;
end;
$$;

create or replace function private.push_outbox_kick()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.kick_dispatch();
  return null;
end;
$$;

create trigger push_outbox_kick
  after insert on public.push_outbox
  for each statement execute function private.push_outbox_kick();

-- Encola una notificación si el usuario la quiere y tiene algún dispositivo.
create or replace function private.enqueue_push(p_user uuid, p_pref text, p_title text, p_body text, p_url text, p_tag text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ok boolean;
begin
  select case p_pref
           when 'friends' then p.notify_friends
           when 'messages' then p.notify_messages
           else true end
    into v_ok
  from public.profiles p where p.id = p_user;
  if coalesce(v_ok, false) and exists (select 1 from public.push_subscriptions s where s.user_id = p_user) then
    insert into public.push_outbox (user_id, title, body, url, tag)
    values (p_user, left(p_title, 120), left(p_body, 240), p_url, p_tag);
  end if;
end;
$$;

-- 5. Disparadores: amistades y mensajes ---------------------------------------
create or replace function private.friendships_push()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  if tg_op = 'INSERT' then
    select nullif(full_name, '') into v_name from public.profiles where id = new.requester_id;
    perform private.enqueue_push(new.addressee_id, 'friends', 'Nueva solicitud de amistad',
      coalesce(v_name, 'Alguien') || ' quiere agregarte en CAMPUS', '/amigos', 'friend-' || new.id);
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'accepted' then
    select nullif(full_name, '') into v_name from public.profiles where id = new.addressee_id;
    perform private.enqueue_push(new.requester_id, 'friends', 'Solicitud aceptada',
      coalesce(v_name, 'Tu compañero') || ' aceptó tu solicitud de amistad', '/amigos/' || new.addressee_id, 'friend-' || new.id);
  end if;
  return null;
end;
$$;

create trigger friendships_push
  after insert or update on public.friendships
  for each row execute function private.friendships_push();

create or replace function private.messages_push()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  select nullif(full_name, '') into v_name from public.profiles where id = new.sender_id;
  perform private.enqueue_push(new.recipient_id, 'messages', coalesce(v_name, 'Nuevo mensaje'),
    left(new.body, 200), '/mensajes/' || new.sender_id, 'msg-' || new.sender_id);
  return null;
end;
$$;

create trigger messages_push
  after insert on public.messages
  for each row execute function private.messages_push();

-- 6. Avisos de clase -----------------------------------------------------------
-- Clases que empiezan dentro de los próximos N minutos (N = preferencia de
-- cada usuario), calculado con la zona horaria del plantel. Aplica las mismas
-- reglas que la app: días sin clases, horarios especiales por fecha y que la
-- excepción del horario personal gana sobre la del plantel.
-- Marca cada aviso en push_log para no repetirlo.
create or replace function public.claim_class_reminders()
returns table (user_id uuid, title text, body text, url text, tag text)
language sql
volatile
security definer
set search_path = ''
as $$
  with users as (
    select p.id, p.active_schedule_id as schedule_id, p.campus_id, p.notify_minutes_before as mins,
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

-- Toma los pendientes de la cola y los marca como enviados.
create or replace function public.claim_push_outbox(p_limit int default 500)
returns table (user_id uuid, title text, body text, url text, tag text)
language sql
volatile
security definer
set search_path = ''
as $$
  update public.push_outbox o
  set sent_at = now()
  where o.id in (
    select id from public.push_outbox
    where sent_at is null and created_at > now() - interval '1 hour'
    order by created_at
    limit p_limit
    for update skip locked
  )
  returning o.user_id, o.title, o.body, o.url, o.tag;
$$;

-- Limpieza de registros viejos.
create or replace function public.cleanup_push()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_log where created_at < now() - interval '3 days';
  delete from public.push_outbox where created_at < now() - interval '7 days';
$$;

revoke execute on function public.claim_class_reminders() from public, anon, authenticated;
revoke execute on function public.claim_push_outbox(int) from public, anon, authenticated;
revoke execute on function public.cleanup_push() from public, anon, authenticated;
grant execute on function public.claim_class_reminders() to service_role;
grant execute on function public.claim_push_outbox(int) to service_role;
grant execute on function public.cleanup_push() to service_role;
grant select, delete on public.push_subscriptions to service_role;

-- 7. Programación cada minuto (pg_cron + pg_net) ------------------------------
do $$
begin
  create extension if not exists pg_net with schema extensions;
exception when others then
  raise warning 'No se pudo activar pg_net: %. Actívala en Database → Extensions.', sqlerrm;
end $$;

do $$
begin
  create extension if not exists pg_cron;
exception when others then
  raise warning 'No se pudo activar pg_cron: %. Actívala en Database → Extensions.', sqlerrm;
end $$;

do $$
begin
  if to_regnamespace('cron') is not null then
    perform cron.unschedule(jobid) from cron.job where jobname = 'campus-push';
    perform cron.schedule('campus-push', '* * * * *', 'select private.kick_dispatch()');
  end if;
end $$;
