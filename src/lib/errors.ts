/** Traduce errores comunes de Supabase / Postgres a mensajes claros en español. */
export function friendlyError(err: { message?: string; code?: string } | null | undefined, fallback = "Ocurrió un error. Intenta de nuevo."): string {
  if (!err) return fallback;
  const msg = err.message ?? "";
  const code = err.code ?? "";
  if (/invalid login credentials/i.test(msg)) return "Correo o contraseña incorrectos.";
  if (/email not confirmed/i.test(msg)) return "Confirma tu correo antes de iniciar sesión. Revisa tu bandeja de entrada.";
  if (/already registered|already been registered|user_already_exists/i.test(msg + code)) return "Ya existe una cuenta con ese correo.";
  if (/email.*rate limit|over_email_send_rate_limit/i.test(msg + code))
    return "Se alcanzó el límite de correos de Supabase (unos pocos por hora con el correo integrado). Espera o configura un SMTP propio en Supabase.";
  if (/not authorized|email_address_not_authorized/i.test(msg + code))
    return "Supabase no puede enviar correos a esa dirección con su correo integrado. Configura un SMTP propio o desactiva la confirmación por correo en Supabase.";
  if (/signups? not allowed|signup_disabled/i.test(msg + code)) return "El registro de cuentas nuevas está desactivado en Supabase.";
  if (/rate limit|too many/i.test(msg) || code === "over_request_rate_limit") return "Demasiados intentos. Espera un momento e intenta de nuevo.";
  if (/weak|pwned/i.test(msg)) return "Esa contraseña es muy débil o aparece en filtraciones conocidas. Elige otra.";
  if (/same.*password/i.test(msg)) return "La nueva contraseña debe ser distinta a la anterior.";
  if (/expired|invalid.*(token|otp|link)/i.test(msg)) return "El enlace expiró o ya se usó. Solicita uno nuevo.";
  if (code === "23505") return "Ese registro ya existe.";
  if (code === "23P01") return msg || "El bloque se empalma con otro.";
  if (code === "23503") return "No se puede completar porque hay datos relacionados.";
  if (code === "42501" || /row-level security/i.test(msg)) return msg && !/row-level/i.test(msg) ? msg : "No tienes permiso para hacer esto.";
  if (code === "23514") return "Algún dato no es válido. Revisa el formulario.";
  if (/fetch failed|network/i.test(msg)) return "No hay conexión con el servidor. Revisa tu internet.";
  if (process.env.NODE_ENV !== "production" && msg) return `${fallback} (${msg})`;
  return fallback;
}
