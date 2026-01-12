"use client"

import { useParams, usePathname } from "next/navigation"
import { useEffect, useState } from "react"
import { useApi } from "@/hooks/use-api"
import { 
  Home,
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
      }
    }

    fetchUnreadCount()
    
    const interval = setInterval(fetchUnreadCount, 30000)
    return () => clearInterval(interval)
  }, [tournamentId, fetcher])

  if (!tournamentId) return null

  const navItems = [
    { label: "Home", icon: Home, href: `/tournament/${tournamentId}` },
    { label: "Clubs", icon: Users, href: `/tournament/${tournamentId}/clubs` },
    { label: "Players", icon: UserCircle, href: `/tournament/${tournamentId}/players` },
    { label: "Rankings", icon: Trophy, href: `/tournament/${tournamentId}/leaderboards` },
    { label: "Alerts", icon: Bell, href: `/tournament/${tournamentId}/notifications`, badge: unreadCount },
  ]

  const isHomeActive = pathname === `/tournament/${tournamentId}`

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-slate-100 px-4 py-2 z-40 max-w-md mx-auto shadow-[0_-4px_12px_rgba(0,0,0,0.03)]">
      <div className="flex items-center justify-between">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = item.label === "Home" 
            ? isHomeActive 
            : pathname === item.href || (item.label === "Alerts" && pathname.includes("/notifications"));
          
          return (
            <Link 
              key={item.label}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 py-1 px-2 transition-all relative min-w-[48px] ${isActive ? 'text-blue-600' : 'text-slate-400'}`}
            >
              <div className="relative">
                <Icon size={20} strokeWidth={isActive ? 2.5 : 2} />
                {item.badge && item.badge > 0 ? (
                  <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-white">
                    {item.badge > 9 ? '9+' : item.badge}
                  </span>
                ) : null}
              </div>
              <span className={`text-[9px] font-semibold uppercase tracking-tight ${isActive ? 'opacity-100' : 'opacity-70'}`}>
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  )
}
