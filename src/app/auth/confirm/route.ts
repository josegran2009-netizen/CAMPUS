import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/validation";

/**
 * Destino de los enlaces de correo de Supabase (confirmación de cuenta y
 * recuperación de contraseña). Admite el flujo PKCE (?code=) y el de
 * token_hash (?token_hash=&type=) de las plantillas de correo.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const next = safeNext(searchParams.get("next"), "/");
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const supabase = await createClient();

  let ok = false;
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    ok = !error;
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    ok = !error;
  }

  const dest = request.nextUrl.clone();
  dest.search = "";
  if (ok) {
    dest.pathname = type === "recovery" ? "/restablecer" : next;
  } else {
    dest.pathname = "/entrar";
    dest.searchParams.set("error", "enlace_invalido");
  }
  return NextResponse.redirect(dest);
}
