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
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-gradient-to-b from-slate-50 to-white">
      <div className="max-w-md w-full text-center space-y-12">
        <div className="space-y-4">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-blue-600 text-white rounded-3xl shadow-xl shadow-blue-200 mb-2 rotate-3">
            <span className="text-3xl font-black">CH</span>
          </div>
          <h1 className="text-5xl font-extrabold tracking-tight text-slate-900">
            Club<span className="text-blue-600">Hub</span>
          </h1>
          <p className="text-lg text-slate-600 font-medium leading-relaxed">
            The ultimate tournament-based football club management system for competitive play.
          </p>
        </div>

        <div className="space-y-4">
          <Link
            href="/register"
            className="block w-full px-6 py-4 bg-blue-600 text-white font-bold rounded-2xl shadow-lg shadow-blue-200 active:scale-[0.98] transition-all"
          >
            Get Started
          </Link>

          <Link
            href="/login"
            className="block w-full px-6 py-4 bg-white text-slate-900 border-2 border-slate-100 font-bold rounded-2xl active:scale-[0.98] transition-all"
          >
            Login to your account
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-4 pt-4">
          <div className="p-4 bg-white rounded-2xl border border-slate-100 shadow-sm text-left">
            <p className="font-bold text-slate-900 text-sm mb-1">Manage Clubs</p>
            <p className="text-xs text-slate-500">Full control over squad and finances.</p>
          </div>
          <div className="p-4 bg-white rounded-2xl border border-slate-100 shadow-sm text-left">
            <p className="font-bold text-slate-900 text-sm mb-1">Live Transfers</p>
            <p className="text-xs text-slate-500">Dynamic market with real-time updates.</p>
          </div>
        </div>
      </div>
    </div>
  )
}
