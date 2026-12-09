import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export default async function HomePage() {
  const hasAuthCookie = cookies()
    .getAll()
    .some((cookie) => cookie.name.startsWith('sb-'));

  if (!hasAuthCookie) {
    redirect('/login');
  }

  let user = null;
  try {
    const supabase = createClient();
    const authResult = await Promise.race([
      supabase.auth.getUser(),
      new Promise((resolve) =>
        setTimeout(() => resolve({ data: { user: null } }), 2500)
      ),
    ]);
    user = authResult?.data?.user || null;
  } catch {
    user = null;
  }

  if (user) {
    redirect('/dashboard');
  }

  redirect('/login');
}
