"use client"

import { useParams, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { useApi } from "@/hooks/use-api"
import { ArrowLeft, UserPlus, UserMinus, X, AlertTriangle, Edit2, Save } from "lucide-react"
import { BottomNav as TournamentBottomNav } from "@/components/bottom-nav"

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

        // Unassign modal states
        const [showUnassignModal, setShowUnassignModal] = useState(false)
        const [isUnassigning, setIsUnassigning] = useState(false)
        const [selectedClubId, setSelectedClubId] = useState<string | null>(null)

        // Edit Name states
        const [editingClubId, setEditingClubId] = useState<string | null>(null)
        const [newName, setNewName] = useState("")
        const [isUpdatingName, setIsUpdatingName] = useState(false)


        useEffect(() => {
            loadData()
        }, [tournamentId])

        async function loadData() {
            try {
                setLoading(true)
                setError(null)

                const [clubsRes, usersRes] = await Promise.all([
                    fetcher(`/api/clubs?tournament_id=${tournamentId}&limit=50`),
                    fetcher(`/api/admin/users?tournament_id=${tournamentId}&limit=50`)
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
                    body: JSON.stringify({ 
                        tournament_id: tournamentId,
                        club_id: clubId, 
                        user_id: userId 
                    })
                })

                if (response.ok) {
                    loadData()
                }
            } catch (err) {
                // Silent fail
            }
        }

        async function handleUpdateName(clubId: string) {
            if (!newName.trim() || !clubId) return

            try {
                setIsUpdatingName(true)
                const response = await fetcher(`/api/clubs/${clubId}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ club_name: newName.trim() })
                })

                if (response.ok) {
                    setEditingClubId(null)
                    setNewName("")
                    loadData()
                } else {
                    const data = await response.json()
                    setError(data.error || data.message || "Failed to update name")
                }
            } catch (err) {
                setError("Failed to update name")
            } finally {
                setIsUpdatingName(false)
            }
        }

        async function handleUnassign() {
            if (!selectedClubId) return

            try {
                setIsUnassigning(true)
                const response = await fetcher("/api/clubs/unassign", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ 
                        tournament_id: tournamentId,
                        club_id: selectedClubId 
                    })
                })

            // Handle specific status codes
            if (response.status === 401) {
                router.push("/login")
                return
            }

            if (response.status === 403) {
                setError("Access denied")
                setShowUnassignModal(false)
                return
            }

            if (response.status === 404) {
                setError("Not found")
                setShowUnassignModal(false)
                return
            }

            if (response.status === 400 || response.status === 409) {
                setError("Invalid request")
                setShowUnassignModal(false)
                return
            }

            if (!response.ok) {
                setError("Failed to load")
                setShowUnassignModal(false)
                return
            }

            // Success: close modal and refresh data
            setShowUnassignModal(false)
            setSelectedClubId(null)
            loadData()
        } catch (err) {
            setError("Failed to load")
            setShowUnassignModal(false)
        } finally {
            setIsUnassigning(false)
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
                            <div className="flex items-start justify-between">
                                <div className="flex-1 min-w-0">
                                    {editingClubId === club.club_id ? (
                                        <div className="flex gap-2">
                                            <input
                                                type="text"
                                                value={newName}
                                                onChange={(e) => setNewName(e.target.value)}
                                                className="flex-1 px-3 py-1 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                                                placeholder="Enter club name"
                                                autoFocus
                                            />
                                            <button
                                                onClick={() => handleUpdateName(club.club_id)}
                                                disabled={isUpdatingName}
                                                className="p-1.5 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 disabled:opacity-50"
                                            >
                                                <Save size={18} />
                                            </button>
                                            <button
                                                onClick={() => {
                                                    setEditingClubId(null)
                                                    setNewName("")
                                                }}
                                                disabled={isUpdatingName}
                                                className="p-1.5 bg-slate-50 text-slate-600 rounded-lg hover:bg-slate-100 disabled:opacity-50"
                                            >
                                                <X size={18} />
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="flex items-center gap-2">
                                            <h3 className="font-bold text-slate-900 truncate">{club.club_name}</h3>
                                            <button
                                                onClick={() => {
                                                    setEditingClubId(club.club_id)
                                                    setNewName(club.club_name)
                                                }}
                                                className="p-1 text-slate-400 hover:text-blue-600 transition-colors"
                                            >
                                                <Edit2 size={14} />
                                            </button>
                                        </div>
                                    )}
                                    <p className="text-sm text-slate-500">Club #{club.club_number}</p>
                                    {club.owner && (
                                        <p className="text-xs text-blue-600 mt-1">Owner: {club.owner.username}</p>
                                    )}
                                </div>
                            </div>
                        </div>

                        {club.owner ? (
                            <button
                                onClick={() => {
                                    setSelectedClubId(club.club_id)
                                    setShowUnassignModal(true)
                                }}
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

            {/* Unassign Modal */}
            {showUnassignModal && selectedClubId && (
                <div className="fixed inset-0 bg-black/50 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4">
                    <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-2xl shadow-xl overflow-hidden animate-in slide-in-from-bottom duration-300">
                        <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-white">
                            <h2 className="text-xl font-bold text-slate-900">Unassign Owner</h2>
                            <button
                                onClick={() => setShowUnassignModal(false)}
                                disabled={isUnassigning}
                                className="p-2 hover:bg-slate-50 rounded-full transition-colors disabled:opacity-50"
                            >
                                <X size={20} className="text-slate-400" />
                            </button>
                        </div>
                        <div className="p-6 space-y-6">
                            <div className="text-center">
                                <div className="w-16 h-16 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
                                    <AlertTriangle size={32} />
                                </div>
                                <h3 className="text-lg font-bold text-slate-900 mb-2">Unassign Owner?</h3>
                                <p className="text-slate-500">
                                    Are you sure you want to unassign the owner? This action will remove the current owner from{" "}
                                    <span className="font-bold text-slate-900">
                                        {clubs.find(c => c.club_id === selectedClubId)?.club_name}
                                    </span>.
                                </p>
                            </div>

                            <div className="flex flex-col gap-3">
                                <button
                                    onClick={handleUnassign}
                                    disabled={isUnassigning}
                                    className="w-full py-4 bg-red-600 text-white font-bold rounded-2xl shadow-lg shadow-red-100 active:scale-[0.98] transition-all disabled:opacity-50"
                                >
                                    {isUnassigning ? "Processing..." : "Yes, Unassign Owner"}
                                </button>
                                <button
                                    onClick={() => setShowUnassignModal(false)}
                                    disabled={isUnassigning}
                                    className="w-full py-4 text-slate-500 font-bold active:scale-[0.98] transition-all disabled:opacity-50"
                                >
                                    Cancel
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <TournamentBottomNav />
        </div>
    )
}
