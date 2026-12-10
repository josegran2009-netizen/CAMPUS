# Cambios por etapa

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
