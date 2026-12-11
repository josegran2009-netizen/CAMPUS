-- =============================================================================
-- CAMPUS · Etapa 2.1: Universidad de Colima y mensajes entre amigos
-- =============================================================================

-- 1. Universidad de Colima como única escuela ---------------------------------
insert into public.schools (name, short_name)
values ('Universidad de Colima', 'UdeC')
on conflict (name) do update set short_name = excluded.short_name;

-- Elimina escuelas de prueba que no tengan planteles registrados.
delete from public.schools s
where s.name <> 'Universidad de Colima'
  and not exists (select 1 from public.campuses c where c.school_id = s.id);

-- 2. Mensajes directos entre amigos -------------------------------------------
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint messages_not_self check (sender_id <> recipient_id)
);
create index messages_pair_idx on public.messages (
  least(sender_id, recipient_id), greatest(sender_id, recipient_id), created_at desc
);
create index messages_recipient_unread_idx on public.messages (recipient_id) where read_at is null;

alter table public.messages enable row level security;

create policy "mensajes: participantes leen" on public.messages for select to authenticated
  using (auth.uid() in (sender_id, recipient_id));
-- Sólo se puede escribir a amigos aceptados.
create policy "mensajes: enviar a amigos" on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.are_friends(sender_id, recipient_id));
-- El destinatario sólo puede marcar como leído.
create policy "mensajes: marcar leído" on public.messages for update to authenticated
  using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());
create policy "mensajes: borrar propios" on public.messages for delete to authenticated
  using (sender_id = auth.uid());

revoke all on public.messages from anon;
revoke update on public.messages from authenticated;
grant update (read_at) on public.messages to authenticated;

-- Lista de conversaciones del usuario: último mensaje y no leídos por amigo.
create or replace function public.my_conversations()
returns table (partner_id uuid, last_body text, last_at timestamptz, last_from_me boolean, unread bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  with mine as (
    select m.*,
      case when m.sender_id = auth.uid() then m.recipient_id else m.sender_id end as partner
    from public.messages m
    where auth.uid() in (m.sender_id, m.recipient_id)
  ),
  last_msg as (
    select distinct on (partner) partner, body, created_at, sender_id = auth.uid() as from_me
    from mine
    order by partner, created_at desc
  )
  select l.partner, l.body, l.created_at, l.from_me,
    (select count(*) from mine u where u.partner = l.partner and u.recipient_id = auth.uid() and u.read_at is null)
  from last_msg l
  order by l.created_at desc;
$$;

revoke execute on function public.my_conversations() from anon, public;
grant execute on function public.my_conversations() to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.messages;
    exception when duplicate_object then null;
    end;
  end if;
end $$;
