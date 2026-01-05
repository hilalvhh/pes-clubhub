"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useApi } from "@/hooks/use-api"
import { useAuth } from "@/providers/auth-provider"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { Plus } from "lucide-react"
import Link from "next/link"

interface Tournament {
  id: string
  name: string
  clubCount: number
  userRole: "owner" | "admin" | "user"
  assignedClubName?: string
}

export default function TournamentsPage() {
  const [tournaments, setTournaments] = useState<Tournament[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const router = useRouter()
  const api = useApi()
  const { user } = useAuth()

  useEffect(() => {
    const fetchTournaments = async () => {
      try {
        const res = await api("/api/tournaments?page=1&limit=20")
        if (res.ok) {
          const data = await res.json()
          setTournaments(data.tournaments || [])
        }
      } catch (error) {
        // Error handled by useApi
      } finally {
        setIsLoading(false)
      }
    }

    fetchTournaments()
  }, [api])

  const handleSelect = (id: string) => {
    router.push(`/tournament/${id}`)
  }

  if (isLoading) {
    return (
      <div className="mobile-container p-4 space-y-4">
        <div className="space-y-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-64" />
        </div>
        <div className="space-y-3">
          {[...Array(5)].map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-2xl" />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="mobile-container p-4">
      <header className="mb-6 px-1 flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold">Tournaments</h1>
          <p className="text-gray-500 text-sm">Select a tournament to continue</p>
        </div>
        {user?.isOwner && (
          <Link 
            href="/tournaments/create"
            className="w-10 h-10 bg-blue-600 text-white rounded-full flex items-center justify-center shadow-lg active:scale-95 transition-all"
          >
            <Plus size={24} />
          </Link>
        )}
      </header>

      {tournaments.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-[50vh] text-gray-500">
          <p className="font-medium">No tournaments available</p>
        </div>
      ) : (
        <div className="space-y-3 pb-8">
          {tournaments.map((t) => (
            <div
              key={t.id}
              onClick={() => handleSelect(t.id)}
              className="p-4 bg-white border border-gray-100 rounded-2xl shadow-sm active:scale-[0.98] transition-all cursor-pointer"
            >
              <div className="flex justify-between items-start mb-2">
                <h3 className="font-bold text-lg leading-tight">{t.name}</h3>
                <span className={cn(
                  "text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded-full",
                  t.userRole === "owner" ? "bg-purple-100 text-purple-700" :
                  t.userRole === "admin" ? "bg-blue-100 text-blue-700" :
                  "bg-gray-100 text-gray-700"
                )}>
                  {t.userRole}
                </span>
              </div>
              
              <div className="flex flex-col gap-1">
                <p className="text-xs text-gray-500">
                  {t.clubCount} {t.clubCount === 1 ? "Club" : "Clubs"}
                </p>
                {t.assignedClubName && (
                  <div className="mt-1 pt-2 border-t border-gray-50">
                    <p className="text-xs font-medium text-blue-600">
                      Assigned: {t.assignedClubName}
                    </p>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
