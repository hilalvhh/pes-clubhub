"use client"

import { useParams, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { useApi } from "@/hooks/use-api"
import { ArrowLeft, UserCircle, Award, DollarSign, Shield, ChevronRight, Trash2, ArrowRightLeft, X, AlertTriangle, Edit3 } from "lucide-react"
import Link from "next/link"
import { BottomNav } from "@/components/bottom-nav"
import { useAuth } from "@/providers/auth-provider"

interface Player {
    player_id: string
    player_name: string
    position: string
    rating: number
    transfer_fee: number
    club: {
        club_id: string
        club_name: string
        club_number: number
    }
    tournament_id: string
    created_at: string
}

interface Club {
    club_id: string
    club_name: string
    club_number: number
}

export default function PlayerDetailPage() {
    const params = useParams()
    const router = useRouter()
    const fetcher = useApi()
    const { user } = useAuth()

    const tournamentId = params.id as string
    const playerId = params.playerId as string

    const [player, setPlayer] = useState<Player | null>(null)
    const [clubs, setClubs] = useState<Club[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [isAdmin, setIsAdmin] = useState(false)

    // Action states
    const [showTransferModal, setShowTransferModal] = useState(false)
    const [showDeleteModal, setShowDeleteModal] = useState(false)
    const [showEditValueModal, setShowEditValueModal] = useState(false)
    const [isTransferring, setIsTransferring] = useState(false)
    const [isDeleting, setIsDeleting] = useState(false)
    const [isUpdatingValue, setIsUpdatingValue] = useState(false)
    const [targetClubId, setTargetClubId] = useState("")
    const [customTransferFee, setCustomTransferFee] = useState<string>("")
    const [newPlayerValue, setNewPlayerValue] = useState<string>("")

    useEffect(() => {
        if (!playerId || !tournamentId) return
        loadData()
    }, [playerId, tournamentId])

    async function loadData() {
        try {
            setLoading(true)
            setError(null)

            const [playersRes, clubsRes, tournamentRes] = await Promise.all([
                fetcher(`/api/players?tournament_id=${tournamentId}&limit=50`),
                fetcher(`/api/clubs?tournament_id=${tournamentId}&limit=50`),
                fetcher(`/api/tournaments/${tournamentId}`)
            ])

            if (playersRes.status === 401) {
                router.push("/login")
                return
            }

            if (!playersRes.ok) {
                setError("Failed to load player")
                return
            }

            const playersData = await playersRes.json()
            const playerData = (playersData.players || []).find((p: any) => p.player_id === playerId)
            if (!playerData) {
                setError("Player not found")
                return
            }
            setPlayer(playerData)

            if (clubsRes.ok) {
                const clubsData = await clubsRes.json()
                const clubsList = clubsData.clubs || []
                setClubs(clubsList)
            }

            // Fix: Check tournament user_role instead of club count
            if (tournamentRes.ok) {
                const tournamentData = await tournamentRes.json()
                if (tournamentData.user_role === 'admin' || tournamentData.user_role === 'owner') {
                    setIsAdmin(true)
                }
            }
        } catch (err) {
            setError("Failed to load")
        } finally {
            setLoading(false)
        }
    }

    async function handleTransfer() {
        // Execution guard: block non-admin users
        if (!isAdmin) return

        if (!targetClubId) return
        try {
            setIsTransferring(true)
            const transferData: any = {
                player_id: playerId,
                from_club_id: player?.club?.club_id,
                to_club_id: targetClubId
            }
            if (isAdmin && customTransferFee !== "") {
                transferData.transfer_fee = parseFloat(customTransferFee)
            }
            const response = await fetcher('/api/players/transfer', {
                method: 'POST',
                body: JSON.stringify(transferData)
            })

            if (response.ok) {
                setShowTransferModal(false)
                loadData()
            } else {
                const data = await response.json()
                alert(data.error || "Transfer failed")
            }
        } catch (err) {
            alert("An error occurred")
        } finally {
            setIsTransferring(false)
        }
    }

    async function handleDelete() {
        // Execution guard: block non-admin users
        if (!isAdmin) return

        try {
            setIsDeleting(true)
            const response = await fetcher(`/api/players/${playerId}?tournament_id=${tournamentId}`, {
                method: 'DELETE'
            })

            if (response.ok) {
                router.push(`/tournament/${tournamentId}/players`)
            } else {
                const data = await response.json()
                alert(data.error || "Delete failed")
            }
        } catch (err) {
            alert("An error occurred")
        } finally {
            setIsDeleting(false)
        }
    }

    async function handleUpdateValue() {
        // Execution guard: block non-admin users
        if (!isAdmin) return

        if (!newPlayerValue) return
        try {
            setIsUpdatingValue(true)
            const response = await fetcher(`/api/players/${playerId}`, {
                method: 'PATCH',
                body: JSON.stringify({
                    transfer_fee: parseFloat(newPlayerValue)
                })
            })

            if (response.ok) {
                setShowEditValueModal(false)
                setNewPlayerValue("")
                loadData()
            } else {
                const data = await response.json()
                alert(data.error || "Update failed")
            }
        } catch (err) {
            alert("An error occurred")
        } finally {
            setIsUpdatingValue(false)
        }
    }

    if (loading) {
        return (
            <div className="mobile-container pb-24">
                <div className="h-10 bg-slate-100 rounded-lg w-32 mb-6 animate-pulse" />
                <div className="space-y-4">
                    <div className="h-48 bg-slate-100 rounded-2xl animate-pulse" />
                    <div className="h-32 bg-slate-100 rounded-2xl animate-pulse" />
                </div>
            </div>
        )
    }

    if (error || !player) {
        return (
            <div className="mobile-container justify-center">
                <div className="text-center space-y-4">
                    <div className="inline-flex items-center justify-center w-16 h-16 bg-red-50 text-red-500 rounded-full mb-2">
                        <UserCircle size={32} />
                    </div>
                    <h2 className="text-xl font-bold text-slate-900">Oops!</h2>
                    <p className="text-slate-500">{error || "Failed to load"}</p>
                    <button
                        onClick={() => router.push(`/tournament/${tournamentId}/players`)}
                        className="btn-primary"
                    >
                        Back to Players
                    </button>
                </div>
            </div>
        )
    }

    const getPositionColor = (position: string) => {
        switch (position) {
            case 'GK': return 'bg-amber-50 text-amber-700'
            case 'DEF': return 'bg-blue-50 text-blue-700'
            case 'MID': return 'bg-emerald-50 text-emerald-700'
            case 'FWD': return 'bg-red-50 text-red-700'
            default: return 'bg-slate-50 text-slate-700'
        }
    }

    return (
        <div className="mobile-container pb-32">
            {/* Header */}
            <header className="flex items-center gap-3 mb-6">
                <button
                    onClick={() => router.push(`/tournament/${tournamentId}/players`)}
                    className="p-2 -ml-2 text-slate-600 hover:bg-white rounded-full transition-colors"
                >
                    <ArrowLeft size={24} />
                </button>
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 truncate max-w-[200px]">{player.player_name}</h1>
                    <p className="text-sm text-slate-500">Player Details</p>
                </div>
            </header>

            {/* Player Info Card */}
            <div className="card mb-4 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-blue-50 rounded-full -mr-16 -mt-16 opacity-50" />
                <div className="relative z-10">
                    <div className="flex items-center gap-4 mb-6">
                        <div className="w-16 h-16 bg-blue-100 rounded-2xl flex items-center justify-center text-blue-600">
                            <UserCircle size={32} />
                        </div>
                        <div>
                            <h2 className="text-xl font-bold text-slate-900">{player.player_name}</h2>
                            <span className={`inline-block px-3 py-1 rounded-full text-sm font-bold ${getPositionColor(player.position)}`}>
                                {player.position}
                            </span>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl">
                            <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center text-purple-600">
                                <Award size={20} />
                            </div>
                            <div>
                                <p className="text-[10px] font-bold text-slate-400 uppercase">Rating</p>
                                <p className="text-lg font-bold text-slate-900">{player.rating}</p>
                            </div>
                        </div>

                        <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl">
                            <div className="w-10 h-10 bg-emerald-100 rounded-lg flex items-center justify-center text-emerald-600">
                                <DollarSign size={20} />
                            </div>
                            <div>
                                <p className="text-[10px] font-bold text-slate-400 uppercase">Value</p>
                                <p className="text-lg font-bold text-slate-900">
                                    {player.transfer_fee.toLocaleString()}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Club Info Card */}
            {player.club ? (
                <Link
                    href={`/tournament/${tournamentId}/clubs/${player.club.club_id}`}
                    className="card block active:scale-[0.98] transition-all mb-6"
                >
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                            <div className="w-12 h-12 bg-blue-600 rounded-xl flex items-center justify-center text-white font-bold">
                                {player.club.club_number}
                            </div>
                            <div>
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Current Club</p>
                                <p className="text-lg font-bold text-slate-900">{player.club.club_name}</p>
                            </div>
                        </div>
                        <ChevronRight size={20} className="text-slate-300" />
                    </div>
                </Link>
            ) : (
                <div className="card mb-6 bg-slate-50 border-dashed">
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-slate-200 rounded-xl flex items-center justify-center text-slate-400 font-bold">
                            ?
                        </div>
                        <div>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Current Club</p>
                            <p className="text-lg font-bold text-slate-400 italic">Free Agent</p>
                        </div>
                    </div>
                </div>
            )}

            {/* Admin Actions */}
            {isAdmin && (
                <div className="space-y-3">
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest px-1">Management</h3>
                    <div className="grid grid-cols-3 gap-3">
                        <button
                            onClick={() => {
                                setNewPlayerValue(player.transfer_fee.toString())
                                setShowEditValueModal(true)
                            }}
                            className="flex flex-col items-center justify-center p-4 bg-white border border-slate-200 rounded-2xl active:scale-95 transition-all text-emerald-600 gap-2"
                        >
                            <Edit3 size={24} />
                            <span className="text-sm font-bold">Edit Value</span>
                        </button>
                        <button
                            onClick={() => setShowTransferModal(true)}
                            className="flex flex-col items-center justify-center p-4 bg-white border border-slate-200 rounded-2xl active:scale-95 transition-all text-blue-600 gap-2"
                        >
                            <ArrowRightLeft size={24} />
                            <span className="text-sm font-bold">Transfer</span>
                        </button>
                        <button
                            onClick={() => setShowDeleteModal(true)}
                            className="flex flex-col items-center justify-center p-4 bg-white border border-slate-200 rounded-2xl active:scale-95 transition-all text-red-600 gap-2"
                        >
                            <Trash2 size={24} />
                            <span className="text-sm font-bold">Delete</span>
                        </button>
                    </div>
                </div>
            )}

            {/* Transfer Modal */}
            {showTransferModal && (
                <div className="fixed inset-0 bg-black/50 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4">
                    <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-2xl shadow-xl overflow-hidden animate-in slide-in-from-bottom duration-300">
                        <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-white">
                            <h2 className="text-xl font-bold text-slate-900">Transfer Player</h2>
                            <button
                                onClick={() => setShowTransferModal(false)}
                                className="p-2 hover:bg-slate-50 rounded-full transition-colors"
                            >
                                <X size={20} className="text-slate-400" />
                            </button>
                        </div>
                        <div className="p-6 space-y-6">
                            <div className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl">
                                <div className="text-center flex-1">
                                    <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">From</p>
                                    <p className="font-bold text-slate-900 truncate">{player.club.club_name}</p>
                                </div>
                                <div className="px-4 text-blue-600">
                                    <ArrowRightLeft size={20} />
                                </div>
                                <div className="text-center flex-1">
                                    <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">To</p>
                                    <p className="font-bold text-blue-600 truncate">
                                        {clubs.find(c => c.club_id === targetClubId)?.club_name || "Select Club"}
                                    </p>
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-2">
                                    Select Destination Club
                                </label>
                                <select
                                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                                    value={targetClubId}
                                    onChange={e => setTargetClubId(e.target.value)}
                                >
                                    <option value="">Choose a club...</option>
                                    {clubs.filter(c => c.club_id !== player.club.club_id).map(club => (
                                        <option key={club.club_id} value={club.club_id}>
                                            {club.club_name} (#{club.club_number})
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {isAdmin && (
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 mb-2">
                                        Transfer Fee (Optional)
                                    </label>
                                    <input
                                        type="number"
                                        className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                                        placeholder={`Default: ${player.transfer_fee.toLocaleString()}`}
                                        value={customTransferFee}
                                        onChange={e => setCustomTransferFee(e.target.value)}
                                        min="0"
                                    />
                                    <p className="text-xs text-slate-500 mt-1">Leave empty to use default player value</p>
                                </div>
                            )}

                            <div className="pt-2 flex flex-col gap-3">
                                <button
                                    onClick={handleTransfer}
                                    disabled={isTransferring || !targetClubId}
                                    className="w-full py-4 bg-blue-600 text-white font-bold rounded-2xl shadow-lg shadow-blue-100 active:scale-[0.98] transition-all disabled:opacity-50"
                                >
                                    {isTransferring ? "Processing..." : "Confirm Transfer"}
                                </button>
                                <button
                                    onClick={() => setShowTransferModal(false)}
                                    className="w-full py-4 text-slate-500 font-bold active:scale-[0.98] transition-all"
                                >
                                    Cancel
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Delete Modal */}
            {showDeleteModal && (
                <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4">
                    <div className="bg-white w-full max-w-sm rounded-3xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-200">
                        <div className="p-6 text-center">
                            <div className="w-16 h-16 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
                                <AlertTriangle size={32} />
                            </div>
                            <h2 className="text-xl font-bold text-slate-900 mb-2">Delete Player?</h2>
                            <p className="text-slate-500 mb-6">
                                Are you sure you want to delete <span className="font-bold text-slate-900">{player.player_name}</span>? This action cannot be undone.
                            </p>
                            <div className="flex flex-col gap-3">
                                <button
                                    onClick={handleDelete}
                                    disabled={isDeleting}
                                    className="w-full py-4 bg-red-600 text-white font-bold rounded-2xl shadow-lg shadow-red-100 active:scale-[0.98] transition-all disabled:opacity-50"
                                >
                                    {isDeleting ? "Deleting..." : "Yes, Delete Player"}
                                </button>
                                <button
                                    onClick={() => setShowDeleteModal(false)}
                                    className="w-full py-4 text-slate-500 font-bold active:scale-[0.98] transition-all"
                                >
                                    Cancel
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Edit Value Modal */}
            {showEditValueModal && (
                <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4">
                    <div className="bg-white w-full max-w-sm rounded-3xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-200">
                        <div className="p-6 border-b border-slate-100 flex items-center justify-between">
                            <h2 className="text-xl font-bold text-slate-900">Edit Player Value</h2>
                            <button
                                onClick={() => setShowEditValueModal(false)}
                                className="p-2 hover:bg-slate-50 rounded-full transition-colors"
                            >
                                <X size={20} className="text-slate-400" />
                            </button>
                        </div>
                        <div className="p-6 space-y-4">
                            <div className="p-4 bg-slate-50 rounded-2xl text-center">
                                <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Current Value</p>
                                <p className="text-2xl font-bold text-slate-900">{player.transfer_fee.toLocaleString()}</p>
                            </div>
                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-2">
                                    New Value
                                </label>
                                <input
                                    type="number"
                                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 text-lg font-bold"
                                    placeholder="Enter new value"
                                    value={newPlayerValue}
                                    onChange={e => setNewPlayerValue(e.target.value)}
                                    min="0"
                                />
                                <p className="text-xs text-slate-500 mt-2">This will update the player's value in leaderboards.</p>
                            </div>
                            <div className="pt-2 flex flex-col gap-3">
                                <button
                                    onClick={handleUpdateValue}
                                    disabled={isUpdatingValue || !newPlayerValue}
                                    className="w-full py-4 bg-emerald-600 text-white font-bold rounded-2xl shadow-lg shadow-emerald-100 active:scale-[0.98] transition-all disabled:opacity-50"
                                >
                                    {isUpdatingValue ? "Updating..." : "Update Value"}
                                </button>
                                <button
                                    onClick={() => setShowEditValueModal(false)}
                                    className="w-full py-4 text-slate-500 font-bold active:scale-[0.98] transition-all"
                                >
                                    Cancel
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {player.created_at && (
                <div className="mt-8 text-center">
                    <p className="text-xs text-slate-400">
                        Added on {new Date(player.created_at).toLocaleDateString()}
                    </p>
                </div>
            )}

            <BottomNav />
        </div>
    )
}
