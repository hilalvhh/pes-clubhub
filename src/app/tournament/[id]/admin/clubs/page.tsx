"use client"

import { useParams, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { useApi } from "@/hooks/use-api"
import { ArrowLeft, UserPlus, UserMinus } from "lucide-react"
import { BottomNav } from "@/components/bottom-nav"

interface Club {
    club_id: string
    club_name: string
    club_number: number
    owner: {
        user_id: string
        username: string
    } | null
    balance: number
    player_count: number
}

interface User {
    user_id: string
    username: string
}

export default function ClubAssignmentPage() {
    const params = useParams()
    const router = useRouter()
    const fetcher = useApi()

    const tournamentId = params.id as string

    const [clubs, setClubs] = useState<Club[]>([])
    const [users, setUsers] = useState<User[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        loadData()
    }, [tournamentId])

    async function loadData() {
        try {
            setLoading(true)
            setError(null)

            const [clubsRes, usersRes] = await Promise.all([
                fetcher(`/api/clubs?tournament_id=${tournamentId}&limit=50`),
                fetcher(`/api/admin/users?tournament_id=${tournamentId}&limit=100`)
            ])

            if (clubsRes.status === 401 || usersRes.status === 401) {
                router.push("/login")
                return
            }

            if (clubsRes.status === 403 || usersRes.status === 403) {
                setError("Access denied")
                return
            }

            if (!clubsRes.ok || !usersRes.ok) {
                setError("Failed to load")
                return
            }

            const clubsData = await clubsRes.json()
            const usersData = await usersRes.json()

            setClubs(clubsData.clubs || [])
            setUsers(usersData.users || [])
        } catch (err) {
            setError("Failed to load")
        } finally {
            setLoading(false)
        }
    }

    async function handleAssign(clubId: string, userId: string) {
        try {
            const response = await fetcher("/api/clubs/assign", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ club_id: clubId, user_id: userId })
            })

            if (response.ok) {
                loadData()
            }
        } catch (err) {
            // Silent fail
        }
    }

    async function handleUnassign(clubId: string) {
        try {
            const response = await fetcher("/api/clubs/unassign", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ club_id: clubId })
            })

            if (response.ok) {
                loadData()
            }
        } catch (err) {
            // Silent fail
        }
    }

    if (loading) {
        return (
            <div className="mobile-container pb-24">
                <div className="h-10 bg-slate-100 rounded-lg w-32 mb-6 animate-pulse" />
                <div className="space-y-3">
                    {[1, 2, 3, 4].map((i) => (
                        <div key={i} className="h-40 bg-slate-100 rounded-2xl animate-pulse" />
                    ))}
                </div>
            </div>
        )
    }

    if (error) {
        return (
            <div className="mobile-container justify-center">
                <div className="text-center space-y-4">
                    <h2 className="text-xl font-bold text-slate-900">Oops!</h2>
                    <p className="text-slate-500">{error}</p>
                    <button
                        onClick={() => router.push(`/tournament/${tournamentId}/admin`)}
                        className="btn-primary"
                    >
                        Back to Admin Panel
                    </button>
                </div>
            </div>
        )
    }

    return (
        <div className="mobile-container pb-24">
            <header className="flex items-center gap-3 mb-6">
                <button
                    onClick={() => router.push(`/tournament/${tournamentId}/admin`)}
                    className="p-2 -ml-2 text-slate-600 hover:bg-white rounded-full transition-colors"
                >
                    <ArrowLeft size={24} />
                </button>
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Club Assignment</h1>
                    <p className="text-sm text-slate-500">{clubs.length} clubs</p>
                </div>
            </header>

            {clubs.length === 0 && (
                <div className="card text-center py-8">
                    <p className="text-slate-500">No clubs found</p>
                </div>
            )}

            <div className="space-y-3">
                {clubs.map((club) => (
                    <div key={club.club_id} className="card">
                        <div className="mb-3">
                            <h3 className="font-bold text-slate-900">{club.club_name}</h3>
                            <p className="text-sm text-slate-500">Club #{club.club_number}</p>
                            {club.owner && (
                                <p className="text-xs text-blue-600 mt-1">Owner: {club.owner.username}</p>
                            )}
                        </div>

                        {club.owner ? (
                            <button
                                onClick={() => handleUnassign(club.club_id)}
                                className="w-full px-3 py-2 text-sm bg-red-50 text-red-600 rounded-lg hover:bg-red-100 flex items-center justify-center gap-2"
                            >
                                <UserMinus size={16} />
                                Unassign {club.owner.username}
                            </button>
                        ) : (
                            <div>
                                <label className="block text-xs font-medium text-slate-700 mb-2">
                                    Assign to user:
                                </label>
                                <select
                                    onChange={(e) => e.target.value && handleAssign(club.club_id, e.target.value)}
                                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                                    defaultValue=""
                                >
                                    <option value="">Select user...</option>
                                    {users.map(user => (
                                        <option key={user.user_id} value={user.user_id}>
                                            {user.username}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}
                    </div>
                ))}
            </div>

            <BottomNav />
        </div>
    )
}
