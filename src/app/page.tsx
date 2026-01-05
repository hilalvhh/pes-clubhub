import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

export default function RootPage() {
  const cookieStore = cookies();
  const hasSession = cookieStore.has('refreshToken');

  if (hasSession) {
    redirect('/tournaments');
  }

  redirect('/login');
}
