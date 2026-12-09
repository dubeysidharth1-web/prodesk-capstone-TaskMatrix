import { createServerClient } from '@supabase/ssr';
import { NextResponse } from 'next/server';

/**
 * Refreshes auth tokens stored in cookies and retrieves the authenticated user
 * directly from the Supabase Auth server.
 */
export async function updateSession(request) {
  let supabaseResponse = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Gracefully allow requests if environment variables have not been populated yet
  if (!supabaseUrl || !supabaseAnonKey) {
    return { supabaseResponse, user: null };
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  // Fast-path when visitor has no Supabase session cookie yet
  const hasAuthCookie = request.cookies
    .getAll()
    .some((cookie) => cookie.name.startsWith('sb-'));
  if (!hasAuthCookie) {
    return { supabaseResponse, user: null };
  }

  // IMPORTANT: Always use getUser() on the server to verify session authenticity,
  // but bound network wait so unreachable/paused Supabase projects do not freeze navigation for 25+ seconds.
  try {
    const authResult = await Promise.race([
      supabase.auth.getUser(),
      new Promise((resolve) =>
        setTimeout(() => resolve({ data: { user: null }, error: new Error('Supabase auth timeout') }), 2500)
      ),
    ]);

    return { supabaseResponse, user: authResult?.data?.user || null };
  } catch {
    return { supabaseResponse, user: null };
  }
}
