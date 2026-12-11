# CAMPUS

Plataforma escolar para estudiantes de México: horario del día con cuenta regresiva en tiempo real, organización escolar y (próximamente) red social entre compañeros. PWA instalable en iOS y Android.

**Stack:** Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Lucide · Supabase (Auth, Postgres, Storage, RLS) · Vercel.

---

## Estado: Etapa 2.1 (Universidad de Colima, amigos y mensajes)

| Módulo | Estado |
|---|---|
| Registro, inicio de sesión, recuperación y cambio de contraseña | ✅ |
| Perfil editable: nombre, foto, turno, cumpleaños, privacidad | ✅ |
| Onboarding: escuela → plantel → semestre → grupo → turno → horario | ✅ |
| Horario oficial por grupo, copia personalizable o horario desde cero | ✅ |
| Editor de horario: clases, recesos, profesores, salones, días sin clases y horarios especiales | ✅ |
| Inicio: clase actual, cuenta regresiva por segundo, clases terminadas, siguiente clase, horas libres | ✅ |
| Panel admin (mínimo): escuelas, planteles, semestres, grupos y horarios oficiales | ✅ |
| PWA: manifest, íconos, service worker, página sin conexión | ✅ |
| Amigos: buscar, solicitudes, aceptar/rechazar, eliminar, perfil de amigo, horario compartido con consentimiento, cumpleaños, amigos en línea | ✅ |
| Mensajes entre amigos en tiempo real | ✅ |
| Catálogo de la Universidad de Colima: Bachillerato 1…N con alta rápida | ✅ |
| Notificaciones push: aviso antes de cada clase, solicitudes de amistad y mensajes | ✅ |
| Esquema con RLS para tareas, eventos y notificaciones | ✅ (UI en etapas 3–5) |

Siguientes etapas: **3** tareas y calendario · **4** panel administrativo completo (usuarios, roles, anuncios, eventos) · **5** avisos escolares por push.

---

## Arquitectura

```
src/
  app/
    (auth)/            entrar, registro, recuperar, restablecer + server actions
    (app)/             rutas protegidas con navegación (inicio, horario, perfil, admin)
    auth/confirm       enlaces de correo de Supabase (PKCE y token_hash)
    auth/salir         cierre de sesión (POST)
    bienvenida/        onboarding
    manifest.ts        manifest de la PWA
    offline/           página sin conexión
  components/          UI reutilizable (ui/, nav/, schedule/, profile/, onboarding/, admin/)
  hooks/use-now.ts     reloj del dispositivo que avanza cada segundo
  lib/
    schedule/engine.ts motor de horarios (puro, con pruebas)
    supabase/          clientes de navegador, servidor y proxy
    data/              capa de acceso a datos (sólo servidor)
    auth.ts            sesión, perfil y guardas de acceso
    validation.ts      esquemas Zod
  proxy.ts             refresca la sesión y protege rutas (antes "middleware")
supabase/
  migrations/          esquema, RLS, triggers y Storage
  tests/               pruebas de seguridad RLS contra Postgres local
public/sw.js           service worker
```

**Principios**
- **La hora la decide el dispositivo.** El servidor sólo entrega bloques (`schedule_days`) y excepciones; `lib/schedule/engine.ts` calcula en el cliente la clase actual, las terminadas, la siguiente y los segundos restantes. Nada está simulado ni fijo en código.
- **Seguridad en la base de datos.** Toda tabla tiene RLS. Un estudiante no puede modificar horarios oficiales, cambiar su rol, ver perfiles ajenos completos ni leer horarios privados. Los demás usuarios sólo ven la vista `public_profiles` (sin correo, rol ni año de nacimiento).
- **Validación doble:** Zod en las server actions y `CHECK`/triggers en Postgres (p. ej. bloques empalmados, jerarquía escuela→grupo coherente).

### Modelo de datos

`schools → campuses → semesters → groups` · `profiles` (1:1 con `auth.users`) · `subjects` y `teachers` (oficiales por plantel o personales) · `schedules` (oficial por grupo **o** personal) · `schedule_days` (bloques por día ISO 1–7 o por fecha específica) · `schedule_exceptions` (días sin clases / especiales, por horario o por plantel) · `friendships` · `assignments` · `events` · `notifications`.

---

## Configuración

### 1. Crear el proyecto en Supabase
1. Crea un proyecto en [supabase.com](https://supabase.com) (región sugerida: `us-east-1` o la más cercana).
2. Aplica las migraciones **en orden**. Opción A, con la CLI:
   ```bash
   npx supabase login
   npx supabase link --project-ref TU_PROJECT_REF
   npx supabase db push
   ```
   Opción B: abre **SQL Editor** y ejecuta, uno por uno y en orden, los archivos de `supabase/migrations/` (001, 002, 003…). Cada migración se ejecuta **una sola vez**.
3. **Authentication → URL Configuration**
   - *Site URL*: `http://localhost:3000` (en producción, tu dominio de Vercel).
   - *Redirect URLs*: agrega `http://localhost:3000/**` y `https://TU-DOMINIO/**`.
4. **Authentication → Providers → Email**: deja activo *Confirm email* (recomendado).
5. (Recomendado) **Authentication → Emails → SMTP**: configura tu propio SMTP (Resend, SendGrid, etc.). El SMTP integrado de Supabase sólo envía unos pocos correos por hora.

### 2. Variables de entorno
Copia `.env.example` a `.env.local`:

| Variable | Dónde se obtiene | Obligatoria |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API → Project URL | Sí |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → Project Settings → API Keys → *Publishable key* (o usa `NEXT_PUBLIC_SUPABASE_ANON_KEY` con la llave heredada) | Sí |
| `NEXT_PUBLIC_SITE_URL` | Tu URL pública (`http://localhost:3000` en local) | Recomendada |

La app **no** usa la `service_role` key: todo pasa por RLS con la sesión del usuario.

### 3. Ejecutar en local
```bash
npm install
npm run dev        # http://localhost:3000
npm test           # pruebas del motor de horarios
npm run typecheck
npm run lint
npm run build
```

### 4. Crear el primer administrador
Regístrate en la app y luego, en el SQL Editor de Supabase:
```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'TU_CORREO');
```
Ya como admin verás **Administración** en la navegación: registra tu escuela, plantel, semestres, grupos y el horario oficial de cada grupo. Los estudiantes los verán en el onboarding. Si un grupo no tiene horario oficial, el estudiante puede crear el suyo.

### Notificaciones push
Supabase llama cada minuto (pg_cron) y al instante cuando hay mensajes o solicitudes (pg_net) a `POST /api/push/dispatch` en Vercel, protegido con `CRON_SECRET`. Esa ruta calcula los avisos de clase con la zona horaria del plantel, toma la cola y envía con Web Push (VAPID).
1. Ejecuta la migración 005 y `supabase/setup/push_config.sql` (cambia la URL si tu dominio es otro).
2. Genera las llaves en **Administración → Notificaciones**.
3. Agrega en Vercel las variables de `.env.example` y vuelve a desplegar.
4. En iPhone, la app debe estar instalada en la pantalla de inicio (iOS 16.4+).

### 5. Desplegar en Vercel
1. Sube el repositorio a GitHub e impórtalo en Vercel.
2. Agrega las mismas variables de entorno (con `NEXT_PUBLIC_SITE_URL` = tu dominio).
3. Agrega `https://TU-DOMINIO/**` a las *Redirect URLs* de Supabase.

### Pruebas de seguridad de la base de datos
Con un Postgres 15+ **local** (nunca producción):
```bash
PGHOST=localhost PGPORT=5432 PGUSER=postgres npm run db:test
```
Crea una base temporal, simula los roles de Supabase, aplica las migraciones y verifica las reglas RLS (catálogo, horarios oficiales, roles, privacidad de horarios, amistades, tareas, notificaciones, acceso anónimo).

### Instalar como app
- **iPhone (Safari):** Compartir → *Agregar a pantalla de inicio*.
- **Android (Chrome):** menú ⋮ → *Instalar app*.
