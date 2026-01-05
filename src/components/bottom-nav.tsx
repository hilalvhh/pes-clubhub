"use client"

import { useParams, usePathname } from "next/navigation"
import { useEffect, useState } from "react"
import { useApi } from "@/hooks/use-api"
import { 
  Users, 
  UserCircle, 
  Trophy, 
  Bell 
} from "lucide-react"
import Link from "next/link"

export function BottomNav() {
  const params = useParams()
  const pathname = usePathname()
  const fetcher = useApi()
  const tournamentId = params.id as string
  
  const [unreadCount, setUnreadCount] = useState(0)

  useEffect(() => {
    if (!tournamentId) return

    const fetchUnreadCount = async () => {
      try {
        const res = await fetcher(`/api/notifications/unread-count?tournament_id=${tournamentId}`)
        if (res.ok) {
          const data = await res.json()
          setUnreadCount(data.count || 0)
        }
      } catch (err) {
        // Silent fail for unread count
      }
    }

    fetchUnreadCount()
    
    // Polling for unread count every 30 seconds
    const interval = setInterval(fetchUnreadCount, 30000)
    return () => clearInterval(interval)
  }, [tournamentId, fetcher])

  if (!tournamentId) return null

  const navItems = [
    { label: "Clubs", icon: Users, href: `/tournament/${tournamentId}/clubs` },
    { label: "Players", icon: UserCircle, href: `/tournament/${tournamentId}/players` },
    { label: "Leaderboards", icon: Trophy, href: `/tournament/${tournamentId}/leaderboards` },
    { label: "Alerts", icon: Bell, href: `/tournament/${tournamentId}/notifications`, badge: unreadCount },
  ]

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-slate-100 px-6 py-3 z-40 max-w-md mx-auto shadow-[0_-4px_12px_rgba(0,0,0,0.03)]">
      <div className="flex items-center justify-between">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href || (item.label === "Alerts" && pathname.includes("/notifications"));
          
          return (
            <Link 
              key={item.label}
              href={item.href}
              className={`flex flex-col items-center gap-1 transition-all relative ${isActive ? 'text-blue-600' : 'text-slate-400 hover:text-slate-600'}`}
            >
              <div className="relative">
                <Icon size={22} strokeWidth={isActive ? 2.5 : 2} />
                {item.badge && item.badge > 0 ? (
                  <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-white animate-in zoom-in duration-300">
                    {item.badge > 9 ? '9+' : item.badge}
                  </span>
                ) : null}
              </div>
              <span className={`text-[10px] font-bold uppercase tracking-tighter ${isActive ? 'opacity-100' : 'opacity-80'}`}>
                {item.label}
              </span>
              {isActive && (
                <div className="absolute -bottom-1 w-1 h-1 bg-blue-600 rounded-full" />
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  )
}
