import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

/**
 * Root Page handles initial entry to the application.
 * Redirects authenticated users to the tournament selector
 * and unauthenticated users to the login page.
 */
export default function RootPage() {
  const cookieStore = cookies();
  const hasSession = cookieStore.has('refreshToken');

  if (hasSession) {
    redirect('/tournaments');
  }

  redirect('/login');
}
