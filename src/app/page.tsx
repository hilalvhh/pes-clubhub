import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import Link from 'next/link'

export default function HomePage() {
  const cookieStore = cookies()
  const refreshToken = cookieStore.get('refreshToken')

  // If authenticated, redirect to tournaments
  if (refreshToken) {
    redirect('/tournaments')
  }

  // Public landing page for unauthenticated users
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="max-w-md w-full text-center space-y-8">
        <div>
          <h1 className="text-4xl font-bold mb-2">ClubHub</h1>
          <p className="text-lg">
            Tournament-based football club management system
          </p>
        </div>

        <div className="space-y-4">
          <Link
            href="/register"
            className="block w-full px-6 py-3 bg-blue-600 text-white font-medium rounded-lg"
          >
            Get Started
          </Link>

          <Link
            href="/login"
            className="block w-full px-6 py-3 border font-medium rounded-lg"
          >
            Login
          </Link>
        </div>
      </div>
    </div>
  )
}
