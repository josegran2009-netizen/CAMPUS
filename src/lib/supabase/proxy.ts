import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "@/lib/env";

const PUBLIC_PATHS = ["/entrar", "/registro", "/recuperar", "/auth", "/offline"];

/** Refresca la sesión de Supabase en cada petición y protege rutas privadas. */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, key } = getSupabaseEnv();

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  // No pongas código entre createServerClient y getClaims().
  const { data } = await supabase.auth.getClaims();
  const isSignedIn = Boolean(data?.claims?.sub);
  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}/`));

  if (!isSignedIn && !isPublic) {
    const to = request.nextUrl.clone();
    to.pathname = "/entrar";
    to.search = path !== "/" ? `?next=${encodeURIComponent(path)}` : "";
    return redirectWithCookies(to, response);
  }
  if (isSignedIn && (path === "/entrar" || path === "/registro")) {
    const to = request.nextUrl.clone();
    to.pathname = "/inicio";
    to.search = "";
    return redirectWithCookies(to, response);
  }
  return response;
}

function redirectWithCookies(to: URL, from: NextResponse) {
  const res = NextResponse.redirect(to);
  from.cookies.getAll().forEach((c) => res.cookies.set(c));
  return res;
}
