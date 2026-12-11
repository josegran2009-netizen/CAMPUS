-- =============================================================================
-- CAMPUS · Etapa 2.4: velocidad
-- Funciones que devuelven en UNA consulta lo que antes requería varias.
-- =============================================================================

-- Personas con su grupo y su relación conmigo.
--   p_query nulo  → mis amigos y solicitudes (enviadas y recibidas)
--   p_query texto → búsqueda por nombre (sólo perfiles visibles en búsquedas)
create or replace function public.list_people(p_query text default null, p_ids uuid[] default null)
returns table (
  id uuid, full_name text, avatar_url text, campus_id uuid, semester_id uuid, group_id uuid,
  birthday_md text, schedule_shared boolean, group_label text, relation text, friendship_id uuid
)
language sql
stable
security invoker
set search_path = ''
as $$
  with me as (select auth.uid() as uid),
  rel as (
    select f.id as fid, f.status, f.requester_id,
           case when f.requester_id = (select uid from me) then f.addressee_id else f.requester_id end as other
    from public.friendships f
    where (select uid from me) in (f.requester_id, f.addressee_id)
  ),
  people as (
    select pp.* from public.public_profiles pp
    where pp.id <> (select uid from me)
      and (
        (p_query is null and p_ids is null and pp.id in (select other from rel))
        or (p_ids is not null and pp.id = any (p_ids))
        or (p_query is not null and char_length(trim(p_query)) >= 2
            and pp.full_name ilike '%' || replace(replace(trim(p_query), '%', ''), '_', '') || '%')
      )
    order by pp.full_name
    limit 200
  )
  select p.id, p.full_name, p.avatar_url, p.campus_id, p.semester_id, p.group_id, p.birthday_md, p.schedule_shared,
         case when g.id is null then null
              else concat_ws(' · ', c.name, s.number || '°', 'Grupo ' || g.name) end,
         case when r.fid is null then 'none'
              when r.status = 'accepted' then 'friends'
              when r.requester_id = (select uid from me) then 'outgoing'
              else 'incoming' end,
         r.fid
  from people p
  left join rel r on r.other = p.id
  left join public.groups g on g.id = p.group_id
  left join public.semesters s on s.id = g.semester_id
  left join public.campuses c on c.id = s.campus_id;
$$;

revoke execute on function public.list_people(text, uuid[]) from anon, public;
grant execute on function public.list_people(text, uuid[]) to authenticated;

-- Datos de la barra de navegación en una sola consulta.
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
    (select count(*) from public.messages m where m.recipient_id = auth.uid() and m.read_at is null);
$$;

revoke execute on function public.my_nav_info() from anon, public;
grant execute on function public.my_nav_info() to authenticated;

-- Índices para las consultas más frecuentes.
create index if not exists messages_sender_idx on public.messages (sender_id, created_at desc);
create index if not exists messages_recipient_idx on public.messages (recipient_id, created_at desc);
