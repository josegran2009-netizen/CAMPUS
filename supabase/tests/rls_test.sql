-- Pruebas de seguridad (RLS y triggers). Cada bloque DO falla con excepción si
-- una regla no se cumple. Ejecutar en una base local tras las migraciones.
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@test.local', '{"full_name":"Admin"}'),
  ('00000000-0000-0000-0000-00000000000b', 'ana@test.local',   '{"full_name":"Ana"}'),
  ('00000000-0000-0000-0000-00000000000c', 'beto@test.local',  '{"full_name":"Beto"}');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000000a';

create or replace function pg_temp.as_user(uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid, true);
  execute 'set local role authenticated';
end $$;

-- 1. El admin crea el catálogo y un horario oficial.
select from pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into public.schools (id, name) values ('10000000-0000-0000-0000-000000000001', 'Escuela de prueba');
insert into public.campuses (id, school_id, name) values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Plantel 1');
insert into public.semesters (id, campus_id, number, name) values ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 1, 'Primer semestre');
insert into public.groups (id, semester_id, name) values
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'A'),
  ('40000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001', 'B');
insert into public.subjects (id, campus_id, name) values ('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Matemáticas I');
insert into public.schedules (id, group_id, name) values ('60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'Oficial 1A');
insert into public.schedules (id, group_id, name) values ('60000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000002', 'Oficial 1B');
insert into public.schedule_days (schedule_id, weekday, start_time, end_time, subject_id, room)
values ('60000000-0000-0000-0000-000000000001', 1, '07:00', '07:50', '50000000-0000-0000-0000-000000000001', 'A-12');
insert into public.schedule_days (schedule_id, weekday, start_time, end_time, kind, label)
values ('60000000-0000-0000-0000-000000000001', 1, '07:50', '08:10', 'break', 'Receso');
reset role;

-- 2. Ana (estudiante) no puede escribir el catálogo ni horarios oficiales.
select from pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$ begin
  begin
    insert into public.schools (name) values ('Hack');
    raise exception 'FALLO: estudiante creó escuela';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.schedule_days (schedule_id, weekday, start_time, end_time, label)
    values ('60000000-0000-0000-0000-000000000002', 2, '09:00', '10:00', 'x');
    raise exception 'FALLO: estudiante modificó horario oficial';
  exception when insufficient_privilege then null; end;
  update public.schedule_days set room = 'X' where schedule_id = '60000000-0000-0000-0000-000000000001';
  if exists (select 1 from public.schedule_days where room = 'X') then
    raise exception 'FALLO: estudiante editó bloque oficial';
  end if;
end $$;

-- 3. Ana no puede hacerse admin; sí puede elegir grupo y la jerarquía se deriva.
do $$ begin
  begin
    update public.profiles set role = 'admin' where id = auth.uid();
    raise exception 'FALLO: estudiante cambió su rol';
  exception when insufficient_privilege then null; end;
end $$;
update public.profiles set group_id = '40000000-0000-0000-0000-000000000001', full_name = 'Ana López',
  active_schedule_id = '60000000-0000-0000-0000-000000000001'
  where id = auth.uid();
do $$ begin
  if (select campus_id from public.profiles where id = auth.uid()) <> '20000000-0000-0000-0000-000000000001' then
    raise exception 'FALLO: jerarquía no derivada';
  end if;
  begin
    update public.profiles set active_schedule_id = '60000000-0000-0000-0000-000000000002' where id = auth.uid();
    raise exception 'FALLO: horario activo de otro grupo';
  exception when insufficient_privilege then null; end;
end $$;

-- 4. Ana sólo ve su propio perfil en la tabla.
do $$ begin
  if (select count(*) from public.profiles) <> 1 then raise exception 'FALLO: ve perfiles ajenos'; end if;
end $$;

-- 5. Ana clona el horario oficial y lo personaliza; bloques empalmados fallan.
do $$
declare v uuid;
begin
  v := public.clone_schedule('60000000-0000-0000-0000-000000000001', 'Mi horario');
  if (select count(*) from public.schedule_days where schedule_id = v) <> 2 then
    raise exception 'FALLO: clonado incompleto';
  end if;
  update public.profiles set active_schedule_id = v where id = auth.uid();
  begin
    insert into public.schedule_days (schedule_id, weekday, start_time, end_time, label)
    values (v, 1, '07:30', '08:00', 'Empalme');
    raise exception 'FALLO: permitió empalme';
  exception when exclusion_violation then null; end;
  insert into public.schedule_days (schedule_id, weekday, start_time, end_time, label)
  values (v, 1, '08:10', '09:00', 'Inglés');
  perform set_config('test.ana_schedule', v::text, true);
end $$;

-- 6. Beto no ve el horario personal de Ana (privado por defecto).
reset role;
select from pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
do $$ begin
  if exists (select 1 from public.schedules where id = current_setting('test.ana_schedule')::uuid) then
    raise exception 'FALLO: Beto ve horario privado';
  end if;
  if exists (select 1 from public.schedule_days where schedule_id = current_setting('test.ana_schedule')::uuid) then
    raise exception 'FALLO: Beto ve bloques privados';
  end if;
end $$;
-- Beto envía solicitud; no puede aceptarla él mismo.
insert into public.friendships (requester_id, addressee_id)
values ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000b');
update public.friendships set status = 'accepted';
do $$ begin
  if exists (select 1 from public.friendships where status = 'accepted') then
    raise exception 'FALLO: solicitante aceptó su propia solicitud';
  end if;
end $$;

-- 7. Ana acepta y comparte su horario con amigos: ahora Beto lo ve.
reset role;
select from pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$ begin
  if (select count(*) from public.notifications where kind = 'friend_request') <> 1 then
    raise exception 'FALLO: no se creó notificación';
  end if;
  begin
    update public.notifications set title = 'otro';
    raise exception 'FALLO: reescribió notificación';
  exception when insufficient_privilege then null; end;
end $$;
update public.notifications set read_at = now();
update public.friendships set status = 'accepted';
update public.profiles set schedule_visibility = 'friends', show_birthday = true, birthday = '2009-03-14' where id = auth.uid();
reset role;
select from pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
do $$ begin
  if not exists (select 1 from public.schedule_days where schedule_id = current_setting('test.ana_schedule')::uuid) then
    raise exception 'FALLO: amigo no ve horario compartido';
  end if;
  if (select birthday_md from public.public_profiles where id = '00000000-0000-0000-0000-00000000000b') <> '03-14' then
    raise exception 'FALLO: cumpleaños compartido no visible';
  end if;
  if exists (select 1 from information_schema.columns where table_name = 'public_profiles' and column_name in ('email','role','birthday')) then
    raise exception 'FALLO: la vista expone campos sensibles';
  end if;
  if (select count(*) from public.notifications where kind = 'friend_accepted') <> 1 then
    raise exception 'FALLO: no se notificó aceptación';
  end if;
end $$;

-- 7b. Horario de amigo vía RPC: Beto (amigo) lo obtiene; un tercero no.
do $$ begin
  if public.friend_schedule_id('00000000-0000-0000-0000-00000000000b') is distinct from current_setting('test.ana_schedule')::uuid then
    raise exception 'FALLO: amigo no obtiene horario compartido';
  end if;
end $$;
-- Beto ve la materia personal "Inglés" que Ana creó, porque está en su horario compartido.
reset role;
select from pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$
declare v uuid; s uuid;
begin
  insert into public.subjects (owner_id, name) values (auth.uid(), 'Taller personal') returning id into s;
  insert into public.schedule_days (schedule_id, weekday, start_time, end_time, subject_id)
  values (current_setting('test.ana_schedule')::uuid, 2, '10:00', '11:00', s);
  insert into public.subjects (owner_id, name) values (auth.uid(), 'Privada sin usar');
end $$;
reset role;
select from pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
do $$ begin
  if not exists (select 1 from public.subjects where name = 'Taller personal') then
    raise exception 'FALLO: amigo no ve materia del horario compartido';
  end if;
  if exists (select 1 from public.subjects where name = 'Privada sin usar') then
    raise exception 'FALLO: amigo ve materia privada no usada';
  end if;
end $$;
reset role;
select from pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
-- El admin no es amigo de Ana: la RPC no le revela el horario activo.
do $$ begin
  if public.friend_schedule_id('00000000-0000-0000-0000-00000000000b') is not null then
    raise exception 'FALLO: no-amigo obtiene horario';
  end if;
end $$;
-- No se puede enviar solicitud a quien no es descubrible.
update public.profiles set discoverable = false where id = '00000000-0000-0000-0000-00000000000c';
do $$ begin
  begin
    insert into public.friendships (requester_id, addressee_id)
    values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000c');
    raise exception 'FALLO: solicitud a usuario oculto';
  exception when insufficient_privilege then null; end;
end $$;
update public.profiles set discoverable = true where id = '00000000-0000-0000-0000-00000000000c';

-- 7c. Mensajes: Ana y Beto son amigos; el admin no puede escribirles ni leerlos.
reset role;
select from pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
insert into public.messages (recipient_id, body) values ('00000000-0000-0000-0000-00000000000c', 'Hola Beto');
reset role;
select from pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
do $$ begin
  if (select unread from public.my_conversations() limit 1) <> 1 then raise exception 'FALLO: no leídos'; end if;
  begin
    update public.messages set body = 'editado';
    raise exception 'FALLO: destinatario editó mensaje';
  exception when insufficient_privilege then null; end;
end $$;
update public.messages set read_at = now();
reset role;
select from pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
do $$ begin
  if exists (select 1 from public.messages) then raise exception 'FALLO: tercero lee mensajes'; end if;
  begin
    insert into public.messages (recipient_id, body) values ('00000000-0000-0000-0000-00000000000b', 'spam');
    raise exception 'FALLO: no-amigo envió mensaje';
  exception when insufficient_privilege then null; end;
end $$;

-- 7d. Push: suscripción, cola por mensaje y aviso de clase próximo.
reset role;
select from pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select public.register_push_subscription('https://push.example/beto', 'k', 'a', 'test');
do $$ begin
  begin
    perform 1 from public.push_outbox;
    raise exception 'FALLO: usuario lee la cola push';
  exception when insufficient_privilege then null; end;
  begin
    perform public.claim_class_reminders();
    raise exception 'FALLO: usuario ejecuta envío de avisos';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select from pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
insert into public.messages (recipient_id, body) values ('00000000-0000-0000-0000-00000000000c', 'Mensaje con push');
reset role;
do $$ begin
  if (select count(*) from public.push_outbox where user_id = '00000000-0000-0000-0000-00000000000c' and title = 'Ana López') <> 1 then
    raise exception 'FALLO: mensaje no encolado para push';
  end if;
end $$;
-- Clase de Beto que empieza en 3 minutos (hora de CDMX) dentro de su horario personal.
do $$
declare v_sched uuid; v_now timestamp := now() at time zone 'America/Mexico_City';
begin
  if v_now::time > '23:50' then return; end if; -- evita cruzar la medianoche
  insert into public.schedules (owner_id, name) values ('00000000-0000-0000-0000-00000000000c', 'Beto') returning id into v_sched;
  update public.profiles set active_schedule_id = v_sched where id = '00000000-0000-0000-0000-00000000000c';
  insert into public.schedule_days (schedule_id, weekday, start_time, end_time, label, room)
  values (v_sched, extract(isodow from v_now)::int, (v_now + interval '3 minutes')::time(0), (v_now + interval '8 minutes')::time(0), 'Física', 'L-2');
  if (select count(*) from public.claim_class_reminders() where body like 'Empieza a las % · Salón L-2') <> 1 then
    raise exception 'FALLO: no se generó aviso de clase';
  end if;
  if (select count(*) from public.claim_class_reminders()) <> 0 then
    raise exception 'FALLO: aviso de clase duplicado';
  end if;
  -- Día sin clases: no avisa.
  delete from public.push_log;
  insert into public.schedule_exceptions (schedule_id, date, kind) values (v_sched, v_now::date, 'no_classes');
  if (select count(*) from public.claim_class_reminders()) <> 0 then
    raise exception 'FALLO: avisó en día sin clases';
  end if;
end $$;

-- 7e. list_people y my_nav_info en una sola consulta.
reset role;
select from pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
do $$ begin
  if (select relation from public.list_people() where id = '00000000-0000-0000-0000-00000000000b') <> 'friends' then
    raise exception 'FALLO: list_people relación';
  end if;
  if (select group_label from public.list_people('ana') limit 1) not like '%Grupo A%' then
    raise exception 'FALLO: list_people búsqueda/grupo';
  end if;
  if exists (select 1 from public.list_people('beto')) then
    raise exception 'FALLO: list_people se incluye a sí mismo';
  end if;
  perform * from public.my_nav_info();
end $$;

-- 7f. Lista de usuarios: sólo administradores.
reset role;
select from pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$ begin
  begin
    perform * from public.admin_list_users();
    raise exception 'FALLO: estudiante ve lista de usuarios';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select from pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
do $$ begin
  if (select count(*) from public.admin_list_users()) <> 3 then raise exception 'FALLO: admin no ve usuarios'; end if;
  if (select group_name from public.admin_list_users() where email = 'ana@test.local') <> 'A' then raise exception 'FALLO: grupo en lista'; end if;
end $$;

-- 8. Tareas privadas: Beto no ve las de Ana.
reset role;
select from pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
insert into public.assignments (title, due_at) values ('Ensayo', now() + interval '2 days');
reset role;
select from pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
do $$ begin
  if exists (select 1 from public.assignments) then raise exception 'FALLO: ve tareas ajenas'; end if;
end $$;

-- 8b. Chats de grupo: sólo con amigos; sólo integrantes leen y escriben.
reset role;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000d', 'caro@test.local', '{"full_name":"Caro"}');
select from pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$
declare v uuid;
begin
  begin
    perform public.create_chat_group('Con desconocida', array['00000000-0000-0000-0000-00000000000d'::uuid]);
    raise exception 'FALLO: grupo con alguien que no es amigo';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.chat_groups (name) values ('directo');
    raise exception 'FALLO: insertó grupo sin la función';
  exception when insufficient_privilege then null; end;
  v := public.create_chat_group('Equipo', array['00000000-0000-0000-0000-00000000000c'::uuid]);
  perform set_config('test.chat', v::text, true);
  insert into public.group_messages (group_id, body) values (v, 'Hola equipo');
  if (select count(*) from public.chat_group_people(v)) <> 2 then raise exception 'FALLO: integrantes'; end if;
end $$;
reset role;
select from pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  if exists (select 1 from public.group_messages) or exists (select 1 from public.chat_groups) then
    raise exception 'FALLO: no integrante ve el grupo';
  end if;
  if exists (select 1 from public.chat_group_people(current_setting('test.chat')::uuid)) then
    raise exception 'FALLO: no integrante ve integrantes';
  end if;
  begin
    insert into public.group_messages (group_id, body) values (current_setting('test.chat')::uuid, 'intruso');
    raise exception 'FALLO: no integrante escribió';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
-- (En la prueba todo pasa en la misma transacción: simula que Beto leyó hace un minuto.)
update public.chat_group_members set last_read_at = now() - interval '1 minute';
update public.group_messages set created_at = now() - interval '30 seconds';
select from pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
do $$ begin
  if (select unread from public.my_chat_groups() limit 1) <> 1 then raise exception 'FALLO: no leídos de grupo'; end if;
  if (select unread_messages from public.my_nav_info()) < 1 then raise exception 'FALLO: nav sin grupo'; end if;
  perform public.mark_chat_group_read(current_setting('test.chat')::uuid);
  if (select unread from public.my_chat_groups() limit 1) <> 0 then raise exception 'FALLO: marcar leído'; end if;
  -- Beto no es dueño: no puede quitar a Ana, pero sí salir.
  delete from public.chat_group_members where user_id = '00000000-0000-0000-0000-00000000000b';
  if not exists (select 1 from public.chat_group_people(current_setting('test.chat')::uuid) where id = '00000000-0000-0000-0000-00000000000b') then
    raise exception 'FALLO: no dueño quitó a alguien';
  end if;
end $$;
reset role;
select from pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
delete from public.chat_group_members where user_id = '00000000-0000-0000-0000-00000000000b';
reset role;
do $$ begin
  if (select count(*) from public.chat_group_members where group_id = current_setting('test.chat')::uuid and is_owner) <> 1 then
    raise exception 'FALLO: no pasó la propiedad del grupo';
  end if;
end $$;
delete from public.chat_group_members where group_id = current_setting('test.chat')::uuid;
do $$ begin
  if exists (select 1 from public.chat_groups where id = current_setting('test.chat')::uuid) then
    raise exception 'FALLO: grupo vacío no se borró';
  end if;
end $$;

-- 8c. Avisos "profe no vino" / "salida temprano": sólo admin crea; el grupo los ve.
select from pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$ begin
  begin
    insert into public.class_changes (group_id, date, kind, start_time) values ('40000000-0000-0000-0000-000000000001', current_date, 'early_dismissal', '12:00');
    raise exception 'FALLO: estudiante creó aviso';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select from pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into public.class_changes (group_id, date, kind, start_time, end_time, title)
values ('40000000-0000-0000-0000-000000000001', current_date, 'teacher_absent', '07:00', '07:50', 'Matemáticas I');
insert into public.class_changes (group_id, date, kind, start_time)
values ('40000000-0000-0000-0000-000000000002', current_date, 'early_dismissal', '12:00');
reset role;
select from pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$ begin
  if (select count(*) from public.class_changes) <> 1 then raise exception 'FALLO: alumno ve avisos de otro grupo'; end if;
  delete from public.class_changes;
end $$;
reset role;
do $$ begin
  if (select count(*) from public.class_changes) <> 2 then raise exception 'FALLO: estudiante borró aviso'; end if;
end $$;

-- 9. Anónimo no lee nada.
reset role;
set local role anon;
do $$ begin
  begin
    perform 1 from public.profiles;
    raise exception 'FALLO: anon leyó perfiles';
  exception when insufficient_privilege then null; end;
end $$;

reset role;
select 'OK: todas las pruebas de seguridad pasaron' as resultado;
rollback;
