-- =============================================================================
-- CAMPUS · Etapa 2.5: lista de usuarios para administradores
-- Sólo un administrador puede ejecutarla. Devuelve únicamente lo necesario
-- para organizar a los alumnos (nunca contraseñas, cumpleaños ni mensajes).
-- =============================================================================
create or replace function public.admin_list_users()
returns table (
  id uuid,
  full_name text,
  email text,
  avatar_url text,
  role public.user_role,
  shift public.shift_type,
  campus_name text,
  semester_number smallint,
  group_name text,
  onboarded boolean,
  created_at timestamptz,
  last_sign_in_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Sólo administradores' using errcode = '42501';
  end if;
  return query
  select p.id, p.full_name, u.email::text, p.avatar_url, p.role, p.shift,
         c.name, s.number, g.name,
         p.onboarding_completed_at is not null,
         p.created_at, u.last_sign_in_at
  from public.profiles p
  join auth.users u on u.id = p.id
  left join public.groups g on g.id = p.group_id
  left join public.semesters s on s.id = p.semester_id
  left join public.campuses c on c.id = p.campus_id
  order by c.name nulls last, s.number nulls last, g.name nulls last, p.full_name;
end;
$$;

revoke execute on function public.admin_list_users() from anon, public;
grant execute on function public.admin_list_users() to authenticated;
