# Cambios por etapa

## Etapa 2.5 · Usuarios en Administración y tema claro
**SQL a ejecutar en Supabase (una sola vez):** `supabase/migrations/20261211000007_admin_users.sql`

**Nuevo:** Administración → Usuarios: todos los registrados organizados por bachillerato y grupo (con "Sin bachillerato" / "Sin grupo"), buscador por nombre o correo y aviso de registro incompleto. Perfil → Apariencia: Oscuro (predeterminado), Claro o Automático; se recuerda en cada dispositivo.

**Archivos nuevos:** supabase/migrations/20261211000007_admin_users.sql, src/app/(app)/admin/usuarios/page.tsx, src/components/admin/users-directory.tsx, src/components/profile/theme-switcher.tsx, src/lib/theme.ts

**Archivos modificados:** src/app/globals.css, src/app/layout.tsx, src/app/(app)/perfil/page.tsx, src/app/(app)/admin/page.tsx, y varios componentes con el color de "hover" (button, app-nav, today-view, schedule-editor, catalog-form, bulk-bachilleratos, bienvenida, perfil, mensajes), supabase/tests/*, CAMBIOS.md

**Archivos eliminados:** ninguno.

## Etapa 2.4 · Velocidad
**SQL a ejecutar en Supabase (una sola vez):** `supabase/migrations/20261211000006_performance.sql`

**Mejoras:** pantalla de carga instantánea al tocar cualquier sección; Amigos, Mensajes, perfil de amigo, Horario y la barra de navegación hacen sus consultas en paralelo o en una sola consulta (antes eran hasta 7 viajes seguidos a Supabase).

**Archivos nuevos:** src/app/(app)/loading.tsx, supabase/migrations/20261211000006_performance.sql

**Archivos modificados:** src/app/(app)/layout.tsx, src/app/(app)/amigos/page.tsx, src/app/(app)/amigos/[id]/page.tsx, src/app/(app)/mensajes/page.tsx, src/app/(app)/mensajes/[id]/page.tsx, src/app/(app)/horario/page.tsx, src/lib/data/social.ts, supabase/tests/rls_test.sql, CAMBIOS.md

**Archivos eliminados:** ninguno.

## Etapa 2.3 · Arreglo del registro sin grupos
**SQL:** ninguno.

**Arreglado:** si el semestre no tiene grupos (o el bachillerato no tiene semestres), el alumno ya no se queda atorado: ve un aviso y puede "Continuar sin grupo". Botón "Cerrar sesión" en la pantalla de bienvenida.

**Archivos modificados:** src/components/onboarding/wizard.tsx, src/app/bienvenida/page.tsx, CAMBIOS.md

**Archivos nuevos / eliminados:** ninguno.

## Etapa 2.2 · Notificaciones push
**SQL a ejecutar en Supabase (una sola vez, en este orden):**
1. `supabase/migrations/20261210000005_push_notifications.sql`
2. `supabase/setup/push_config.sql` (te muestra el CRON_SECRET)

**Variables nuevas en Vercel:** NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, SUPABASE_SERVICE_ROLE_KEY, CRON_SECRET (y luego Redeploy).

**Nuevo:** avisos antes de cada clase (1, 3, 5, 10 o 15 min), solicitudes de amistad, solicitudes aceptadas y mensajes; sección Notificaciones en Perfil (activar, probar, preferencias, guía para iPhone); Administración → Notificaciones (estado de variables y generador de llaves VAPID).

**Archivos nuevos**
- supabase/migrations/20261210000005_push_notifications.sql, supabase/setup/push_config.sql
- src/app/api/push/dispatch/route.ts
- src/app/(app)/admin/notificaciones/page.tsx
- src/lib/push/send.ts, src/lib/push/config.ts, src/lib/supabase/admin.ts
- src/components/profile/notification-settings.tsx, src/components/admin/vapid-generator.tsx

**Archivos modificados:** package.json, package-lock.json, next.config.ts, public/sw.js, .env.example, src/lib/types.ts, src/lib/auth.ts, src/lib/supabase/proxy.ts, src/app/(app)/perfil/actions.ts, src/app/(app)/perfil/page.tsx, src/app/(app)/admin/page.tsx, supabase/tests/rls_test.sql, CAMBIOS.md, README.md

**Archivos eliminados:** ninguno.

## Etapa 2.1 · Universidad de Colima, mensajes y registro
**SQL a ejecutar en Supabase (una sola vez):** `supabase/migrations/20261210000004_udec_messages.sql`
- Crea la escuela "Universidad de Colima" (UdeC) y borra las escuelas de prueba que no tengan bachilleratos.
- Crea la tabla de mensajes entre amigos con sus reglas de privacidad.

**Nuevo:** sección Mensajes (chat en tiempo real sólo entre amigos, contador de no leídos), botón "Mensaje" en el perfil de un amigo, alta rápida "Bachillerato 1 al N" con sus semestres en Administración, onboarding sin paso de escuela (sólo UdeC), bachilleratos ordenados 1, 2, 3… 10.

**Registro:** ahora puedes abrir /registro con sesión iniciada y te ofrece cerrar sesión para crear otra cuenta; mensajes claros si Supabase bloquea el correo o el límite de envíos.

**Archivos nuevos**
- supabase/migrations/20261210000004_udec_messages.sql
- src/app/(app)/mensajes/page.tsx, actions.ts, [id]/page.tsx
- src/lib/data/messages.ts, src/lib/sort.ts
- src/components/messages/chat-thread.tsx, conversations-refresh.tsx
- src/components/admin/bulk-bachilleratos.tsx

**Archivos modificados:** src/app/(app)/layout.tsx, src/app/(app)/admin/page.tsx, src/app/(app)/admin/actions.ts, src/app/(app)/amigos/[id]/page.tsx, src/app/(auth)/actions.ts, src/app/(auth)/registro/page.tsx, src/app/auth/salir/route.ts, src/components/nav/app-nav.tsx, src/components/onboarding/wizard.tsx, src/components/admin/catalog-form.tsx, src/lib/errors.ts, src/lib/supabase/proxy.ts, supabase/tests/rls_test.sql, CAMBIOS.md, README.md

**Archivos eliminados:** ninguno.

## Etapa 2 · Amigos
**SQL a ejecutar en Supabase (una sola vez):** `supabase/migrations/20261210000003_social.sql`

**Nuevo:** Amigos en la navegación, búsqueda de estudiantes, solicitudes (enviar, aceptar, rechazar, cancelar), eliminar amistad, perfil de amigo con su clase actual y horario semanal (sólo si lo compartió), cumpleaños, amigos en línea en tiempo real.

**Archivos nuevos**
- supabase/migrations/20261210000003_social.sql
- src/app/(app)/amigos/page.tsx, actions.ts, [id]/page.tsx
- src/lib/data/social.ts, src/lib/birthday.ts
- src/components/social/* (friend-button, person-row, friends-list, online-badge)
- src/components/realtime/* (presence, friendships-refresh)
- CAMBIOS.md

**Archivos modificados:** src/app/(app)/layout.tsx, src/components/nav/app-nav.tsx, src/components/schedule/today-view.tsx, src/components/profile/profile-form.tsx, supabase/tests/rls_test.sql, README.md

**Archivos eliminados:** ninguno.

## Etapa 1 · MVP
**SQL:** `20261210000001_core_schema.sql` y luego `20261210000002_storage_avatars.sql`.
