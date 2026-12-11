import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "@/lib/env";

/**
 * Cliente con la service_role key: ignora RLS. Úsalo SÓLO en código de servidor
 * que ya validó permisos (envío de notificaciones). Nunca lo expongas al navegador.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("Falta SUPABASE_SERVICE_ROLE_KEY en las variables de entorno.");
  return createClient(getSupabaseEnv().url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
