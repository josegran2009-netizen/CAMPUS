import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Cierra la sesión. Sólo POST para evitar cierres por enlaces de terceros. */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const dest = request.nextUrl.clone();
  dest.pathname = "/entrar";
  dest.search = "?aviso=sesion_cerrada";
  return NextResponse.redirect(dest, { status: 303 });
}
