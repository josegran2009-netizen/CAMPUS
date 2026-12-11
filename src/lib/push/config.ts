/** ¿Están configuradas las variables necesarias para push? (sólo servidor) */
export function pushStatus() {
  return {
    publicKey: Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY),
    privateKey: Boolean(process.env.VAPID_PRIVATE_KEY),
    serviceRole: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY),
    cronSecret: Boolean(process.env.CRON_SECRET),
  };
}
