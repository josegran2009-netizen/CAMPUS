-- =============================================================================
-- CAMPUS · Etapa 2: funciones sociales
-- =============================================================================

-- Sólo se puede enviar solicitud a quien aparece en búsquedas.
create or replace function public.is_discoverable(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.discoverable from public.profiles p where p.id = target), false);
$$;

drop policy if exists "amistades: enviar solicitud" on public.friendships;
create policy "amistades: enviar solicitud" on public.friendships for insert to authenticated
  with check (requester_id = auth.uid() and status = 'pending' and public.is_discoverable(addressee_id));

-- Horario activo de un amigo, sólo si lo compartió con sus amigos.
-- Devuelve null si no hay permiso (no revela si existe o no).
create or replace function public.friend_schedule_id(target uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.active_schedule_id
  from public.profiles p
  where p.id = target
    and (
      p.id = auth.uid()
      or (p.schedule_visibility = 'friends' and public.are_friends(auth.uid(), p.id))
    );
$$;

revoke execute on function public.friend_schedule_id(uuid) from anon, public;
grant execute on function public.friend_schedule_id(uuid) to authenticated;

-- Excepciones del plantel de un amigo (para su cuenta regresiva): son públicas
-- para usuarios autenticados, así que basta con exponer el plantel vía la vista.

-- Realtime: avisos en vivo de solicitudes y notificaciones.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.friendships;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.notifications;
    exception when duplicate_object then null;
    end;
  end if;
end $$;

-- Materias y profesores personales visibles para quien puede ver un horario
-- que los usa (p. ej. el horario compartido de un amigo).
create index if not exists schedule_days_subject_idx on public.schedule_days (subject_id);
create index if not exists schedule_days_teacher_idx on public.schedule_days (teacher_id);

-- security definer para evitar recursión entre las políticas de subjects y schedule_days.
create or replace function public.used_in_visible_schedule(p_subject uuid, p_teacher uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.schedule_days d
    where ((p_subject is not null and d.subject_id = p_subject)
        or (p_teacher is not null and d.teacher_id = p_teacher))
      and public.can_view_schedule(d.schedule_id)
  );
$$;

create policy "materias: visibles en horarios compartidos" on public.subjects for select to authenticated
  using (public.used_in_visible_schedule(id, null));

create policy "profesores: visibles en horarios compartidos" on public.teachers for select to authenticated
  using (public.used_in_visible_schedule(null, id));
