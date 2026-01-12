"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useApi } from "@/hooks/use-api"
import { useAuth } from "@/providers/auth-provider"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { Plus, Trophy, Users, Crown, Shield, User, ChevronRight, LogOut, Trash2, Settings } from "lucide-react"
import Link from "next/link"

interface Tournament {
  id: string
  name: string
  clubCount: number
  userRole: "owner" | "admin" | "user"
  assignedClubName?: string
}

function RoleBadge({ role }: { role: "owner" | "admin" | "user" }) {
  const config = {
    owner: {
      bg: "bg-gradient-to-r from-purple-500 to-purple-600",
      text: "text-white",
      icon: Crown,
      label: "Owner"
    },
    admin: {
      bg: "bg-gradient-to-r from-blue-500 to-blue-600",
      text: "text-white",
      icon: Shield,
      label: "Admin"
    },
    user: {
      bg: "bg-slate-100",
      text: "text-slate-600",
      icon: User,
      label: "Member"
    }
  }

  const { bg, text, icon: Icon, label } = config[role]

  return (
    <span className={cn(
      "inline-flex items-center gap-1 text-[10px] uppercase tracking-wider font-bold px-2 py-1 rounded-full",
      bg, text
    )}>
      <Icon size={10} />
      {label}
    </span>
  )
}

function TournamentCard({ 
  tournament, 
  onClick, 
  onDelete,
  isOwner 
}: { 
  tournament: Tournament; 
  onClick: () => void;
  onDelete: (e: React.MouseEvent) => void;
  isOwner: boolean
}) {
  const isJoined = tournament.userRole === "owner" || tournament.userRole === "admin" || !!tournament.assignedClubName

  return (
    <div
      onClick={onClick}
      className="p-4 bg-white border border-slate-100 rounded-2xl shadow-sm active:scale-[0.98] active:bg-slate-50 transition-all cursor-pointer min-h-[88px] relative group"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-2">
            <h3 className="font-bold text-base leading-tight truncate">{tournament.name}</h3>
          </div>
          
          <div className="flex items-center gap-3 text-xs text-slate-500 mb-2">
            <span className="inline-flex items-center gap-1">
              <Users size={12} />
              {tournament.clubCount} {tournament.clubCount === 1 ? "Club" : "Clubs"}
            </span>
          </div>

          {tournament.assignedClubName && (
            <div className="inline-flex items-center gap-1.5 px-2 py-1 bg-blue-50 rounded-lg">
              <Trophy size={12} className="text-blue-600" />
              <span className="text-xs font-medium text-blue-700 truncate max-w-[160px]">
                {tournament.assignedClubName}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-col items-end gap-2 shrink-0">
          <div className="flex items-center gap-2">
            {isOwner && (
              <button
                onClick={onDelete}
                className="p-1.5 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                title="Delete Tournament"
              >
                <Trash2 size={16} />
              </button>
            )}
            <RoleBadge role={tournament.userRole} />
          </div>
          <ChevronRight size={18} className="text-slate-300" />
        </div>
      </div>
    </div>
  )
}

function EmptyState({ 
  title, 
  description, 
  showCreate,
  isOwner 
}: { 
  title: string
  description: string
  showCreate?: boolean
  isOwner?: boolean
}) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
      <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mb-4">
        <Trophy size={28} className="text-slate-400" />
      </div>
      <p className="font-semibold text-slate-700 mb-1">{title}</p>
      <p className="text-sm text-slate-500 max-w-[240px]">{description}</p>
      {showCreate && isOwner && (
        <Link
          href="/tournaments/create"
          className="mt-4 px-5 py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-xl active:scale-95 transition-all"
        >
          Create Tournament
        </Link>
      )}
    </div>
  )
}

export default function TournamentsPage() {
  const [tournaments, setTournaments] = useState<Tournament[]>([])
  const [systemUsers, setSystemUsers] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const router = useRouter()
  const api = useApi()
  const { user, logout } = useAuth()

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [tournamentsRes, usersRes] = await Promise.all([
          api("/api/tournaments?page=1&limit=20"),
          user?.isOwner ? api("/api/admin/users") : Promise.resolve(null)
        ])

        if (tournamentsRes.ok) {
          const data = await tournamentsRes.json()
          setTournaments(data.tournaments || [])
        }

        if (usersRes && usersRes.ok) {
          const data = await usersRes.json()
          setSystemUsers(data.users?.slice(0, 3) || [])
        }
      } catch (error) {
      } finally {
        setIsLoading(false)
      }
    }

    fetchData()
  }, [api, user?.isOwner])

  const handleLogout = async () => {
    await logout()
  }

  const handleSelect = (id: string) => {
    router.push(`/tournament/${id}`)
  }

  const handleDelete = async (e: React.MouseEvent, id: string, name: string) => {
    e.stopPropagation()
    if (!confirm(`Are you sure you want to delete the tournament "${name}"? This action cannot be undone.`)) {
      return
    }

    try {
      const res = await api(`/api/tournaments/${id}`, {
        method: "DELETE"
      })

      if (res.ok) {
        setTournaments(prev => prev.filter(t => t.id !== id))
      } else {
        const data = await res.json()
        alert(data.error || "Failed to delete tournament")
      }
    } catch (error) {
      alert("An error occurred while deleting the tournament")
    }
  }

  const joinedTournaments = tournaments.filter(
    t => t.userRole === "owner" || t.userRole === "admin" || !!t.assignedClubName
  )
  const otherTournaments = tournaments.filter(
    t => t.userRole === "user" && !t.assignedClubName
  )

  const canCreate = user?.isOwner

  if (isLoading) {
    return (
      <div className="mobile-container min-h-screen bg-slate-50">
        <div className="p-4 space-y-4">
          <div className="space-y-2 pt-2">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-4 w-64" />
          </div>
          <div className="space-y-3 pt-4">
            {[...Array(4)].map((_, i) => (
              <Skeleton key={i} className="h-24 w-full rounded-2xl" />
            ))}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="mobile-container min-h-screen bg-slate-50 relative pb-24">
      <div className="p-4">
        <header className="pt-2 pb-6 flex items-start justify-between">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Your Tournaments</h1>
              <p className="text-slate-500 text-sm mt-1">
                Choose a tournament to manage your club and compete
              </p>
            </div>
            <div className="flex items-center gap-2">
              {user?.isOwner && (
                <Link
                  href="/tournaments/users"
                  className="p-2.5 bg-white border border-slate-200 rounded-xl shadow-sm text-slate-600 active:scale-95 transition-all"
                  aria-label="Manage Users"
                  title="Manage Users"
                >
                  <Users size={20} />
                </Link>
              )}
              <button
                onClick={handleLogout}
                className="p-2.5 bg-white border border-slate-200 rounded-xl shadow-sm text-slate-600 active:scale-95 transition-all"
                aria-label="Logout"
              >
                <LogOut size={20} />
              </button>
            </div>
          </header>
  
          {user?.isOwner && systemUsers.length > 0 && (
            <section className="mb-8">
              <div className="flex items-center justify-between mb-4 px-1">
                <div className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    System Users
                  </h2>
                </div>
                <Link href="/tournaments/users" className="text-xs font-bold text-blue-600 hover:text-blue-700 transition-colors">
                  Manage All
                </Link>
              </div>
              <div className="grid grid-cols-1 gap-3">
                {systemUsers.map((u) => (
                  <div key={u.id} className="p-3 bg-white border border-slate-100 rounded-2xl shadow-sm flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm ${u.isOwner ? 'bg-purple-50 text-purple-600' : 'bg-blue-50 text-blue-600'}`}>
                        {u.username.substring(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <p className="font-bold text-slate-900 text-sm flex items-center gap-1">
                          {u.username}
                          {u.isOwner && <Crown size={12} className="text-amber-500" />}
                        </p>
                        <p className="text-[10px] text-slate-500">{u.email}</p>
                      </div>
                    </div>
                    {!u.isOwner && (
                      <button
                        onClick={async () => {
                          if (confirm(`Promote ${u.username} to Owner?`)) {
                            const res = await api(`/api/admin/users/${u.id}/role`, {
                              method: "PATCH",
                              body: JSON.stringify({ role: "owner" })
                            })
                            if (res.ok) {
                              setSystemUsers(prev => prev.map(usr => usr.id === u.id ? { ...usr, isOwner: true } : usr))
                              alert("User promoted successfully")
                            }
                          }
                        }}
                        className="p-2 text-slate-400 hover:text-amber-500 hover:bg-amber-50 rounded-xl transition-all"
                        title="Promote to Owner"
                      >
                        <Crown size={16} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}


        {tournaments.length === 0 ? (
          <EmptyState
            title="No tournaments yet"
            description="Create your first tournament or wait to be invited to one."
            showCreate
            isOwner={user?.isOwner}
          />
        ) : (
          <div className="space-y-6">
            {joinedTournaments.length > 0 && (
              <section>
                <div className="flex items-center gap-2 mb-3 px-1">
                  <div className="w-1.5 h-1.5 rounded-full bg-green-500" />
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Joined Tournaments
                  </h2>
                  <span className="text-xs text-slate-400">({joinedTournaments.length})</span>
                </div>
                  <div className="space-y-3">
                    {joinedTournaments.map((t) => (
                      <TournamentCard
                        key={t.id}
                        tournament={t}
                        onClick={() => handleSelect(t.id)}
                        onDelete={(e) => handleDelete(e, t.id, t.name)}
                        isOwner={user?.isOwner || false}
                      />
                    ))}
                  </div>
                </section>
              )}

              {otherTournaments.length > 0 && (
                <section>
                  <div className="flex items-center gap-2 mb-3 px-1">
                    <div className="w-1.5 h-1.5 rounded-full bg-slate-300" />
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Other Tournaments
                    </h2>
                    <span className="text-xs text-slate-400">({otherTournaments.length})</span>
                  </div>
                  <div className="space-y-3">
                    {otherTournaments.map((t) => (
                      <TournamentCard
                        key={t.id}
                        tournament={t}
                        onClick={() => handleSelect(t.id)}
                        onDelete={(e) => handleDelete(e, t.id, t.name)}
                        isOwner={user?.isOwner || false}
                      />
                    ))}
                  </div>

              </section>
            )}

            {joinedTournaments.length === 0 && tournaments.length > 0 && (
              <div className="bg-amber-50 border border-amber-100 rounded-xl p-4 mb-4">
                <p className="text-sm text-amber-800 font-medium">
                  You haven't joined any tournaments yet
                </p>
                <p className="text-xs text-amber-600 mt-1">
                  Tap a tournament below to explore, or ask an admin to assign you a club.
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {canCreate && (
        <Link
          href="/tournaments/create"
          className="fixed bottom-6 right-6 w-14 h-14 bg-blue-600 text-white rounded-full flex items-center justify-center shadow-lg shadow-blue-300 active:scale-90 transition-all z-50"
          aria-label="Create Tournament"
        >
          <Plus size={28} strokeWidth={2.5} />
        </Link>
      )}
    </div>
  )
}
