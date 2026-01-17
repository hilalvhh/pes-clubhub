"use client"

import { useParams, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { useApi } from "@/hooks/use-api"
import { ArrowLeft, UserCircle, Filter, X, Plus } from "lucide-react"
import { BottomNav } from "@/components/bottom-nav"
import { useAuth } from "@/providers/auth-provider"
import Link from "next/link"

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

interface PlayersResponse {
    players: Player[]
    pagination: {
        page: number
        limit: number
        total: number
        total_pages: number
    }
}

interface Club {
    club_id: string
    club_name: string
    club_number: number
}

const POSITIONS = ['GK', 'DEF', 'MID', 'FWD'] as const

export default function PlayersPage() {
    const params = useParams()
    const router = useRouter()
    const fetcher = useApi()
    const { user } = useAuth()

    const tournamentId = params.id as string

    const [players, setPlayers] = useState<Player[]>([])
    const [pagination, setPagination] = useState<PlayersResponse['pagination'] | null>(null)
    const [clubs, setClubs] = useState<Club[]>([])

    const [loading, setLoading] = useState(true)
    const [loadingMore, setLoadingMore] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [isAdmin, setIsAdmin] = useState(false)

    const [currentPage, setCurrentPage] = useState(1)
    const [showFilters, setShowFilters] = useState(false)
    const [showCreateModal, setShowCreateModal] = useState(false)

    // Filter states
    const [selectedClub, setSelectedClub] = useState<string>("")
    const [selectedPosition, setSelectedPosition] = useState<string>("")
    const [minRating, setMinRating] = useState<string>("")
    const [maxRating, setMaxRating] = useState<string>("")

    // Create Player Form State
    const [createForm, setCreateForm] = useState({
        player_name: "",
        position: "GK",
        rating: 75,
        transfer_fee: 0,
        club_id: ""
    })
    const [isCreating, setIsCreating] = useState(false)

    useEffect(() => {
        if (!tournamentId) return
        loadTournamentAndClubs()
        loadPlayers(1, true)
    }, [tournamentId])

    async function loadTournamentAndClubs() {
        try {
            const [tournamentRes, clubsRes] = await Promise.all([
                fetcher(`/api/tournaments/${tournamentId}`),
                fetcher(`/api/clubs?tournament_id=${tournamentId}&limit=50`)
            ])

            if (tournamentRes.ok) {
                const tournamentData = await tournamentRes.json()
                if (tournamentData.user_role === 'admin' || tournamentData.user_role === 'owner') {
                    setIsAdmin(true)
                }
            }

            if (clubsRes.ok) {
                const data = await clubsRes.json()
                setClubs(data.clubs || [])
            }
        } catch (err) {
            // Silent fail
        }
    }

    async function loadPlayers(page: number, reset: boolean) {
        try {
            if (reset) {
                setLoading(true)
                setError(null)
            } else {
                setLoadingMore(true)
            }

            const params = new URLSearchParams({
                tournament_id: tournamentId,
                page: page.toString(),
                limit: '20'
            })

            if (selectedClub) params.append('club_id', selectedClub)
            if (selectedPosition) params.append('position', selectedPosition)
            if (minRating) params.append('min_rating', minRating)
            if (maxRating) params.append('max_rating', maxRating)

            const response = await fetcher(`/api/players?${params.toString()}`)

            if (response.status === 401) {
                router.push("/login")
                return
            }

            if (response.status === 403) {
                setError("Access denied")
                return
            }

            if (response.status === 404) {
                setError("Not found")
                return
            }

            if (!response.ok) {
                setError("Failed to load")
                return
            }

            const data: PlayersResponse = await response.json()

            if (reset) {
                setPlayers(data.players)
            } else {
                setPlayers(prev => [...prev, ...data.players])
            }

            setPagination(data.pagination)
            setCurrentPage(page)
        } catch (err) {
            setError("Failed to load")
        } finally {
            setLoading(false)
            setLoadingMore(false)
        }
    }

    async function handleCreatePlayer(e: React.FormEvent) {
        e.preventDefault()
        try {
            setIsCreating(true)
            const response = await fetcher('/api/players', {
                method: 'POST',
                body: JSON.stringify({
                    ...createForm,
                    tournament_id: tournamentId
                })
            })

            if (response.ok) {
                setShowCreateModal(false)
                setCreateForm({
                    player_name: "",
                    position: "GK",
                    rating: 75,
                    transfer_fee: 0,
                    club_id: ""
                })
                loadPlayers(1, true)
            } else {
                const data = await response.json()
                alert(data.error || "Failed to create player")
            }
        } catch (err) {
            alert("An error occurred")
        } finally {
            setIsCreating(false)
        }
    }

    function handleLoadMore() {
        if (pagination && currentPage < pagination.total_pages) {
            loadPlayers(currentPage + 1, false)
        }
    }

    function clearFilters() {
        setSelectedClub("")
        setSelectedPosition("")
        setMinRating("")
        setMaxRating("")
        setShowFilters(false)
    }

    const hasActiveFilters = selectedClub || selectedPosition || minRating || maxRating

    if (loading) {
        return (
            <div className="mobile-container pb-24">
                <div className="flex items-center gap-3 mb-6">
                    <div className="h-10 w-10 bg-slate-100 rounded-full animate-pulse" />
                    <div className="h-8 bg-slate-100 rounded-lg w-32 animate-pulse" />
                </div>
                <div className="space-y-3">
                    {[1, 2, 3, 4, 5].map((i) => (
                        <div key={i} className="h-24 bg-slate-100 rounded-2xl animate-pulse" />
                    ))}
                </div>
            </div>
        )
    }

    if (error) {
        return (
            <div className="mobile-container justify-center">
                <div className="text-center space-y-4">
                    <div className="inline-flex items-center justify-center w-16 h-16 bg-red-50 text-red-500 rounded-full mb-2">
                        <UserCircle size={32} />
                    </div>
                    <h2 className="text-xl font-bold text-slate-900">Oops!</h2>
                    <p className="text-slate-500">{error}</p>
                    <button
                        onClick={() => router.push(`/tournament/${tournamentId}`)}
                        className="btn-primary"
                    >
                        Back to Dashboard
                    </button>
                </div>
            </div>
        )
    }

    const hasMorePages = pagination && currentPage < pagination.total_pages

    return (
        <div className="mobile-container pb-24">
            {/* Header */}
            <header className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                    <button
                        onClick={() => router.push(`/tournament/${tournamentId}`)}
                        className="p-2 -ml-2 text-slate-600 hover:bg-white rounded-full transition-colors"
                    >
                        <ArrowLeft size={24} />
                    </button>
                    <div>
                        <h1 className="text-2xl font-bold text-slate-900">Players</h1>
                        <p className="text-sm text-slate-500">
                            {pagination?.total || 0} player{pagination?.total !== 1 ? 's' : ''}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    {isAdmin && (
                        <button
                            onClick={() => setShowCreateModal(true)}
                            className="p-2 bg-blue-600 text-white rounded-lg active:scale-95 transition-transform"
                        >
                            <Plus size={20} />
                        </button>
                    )}
                    <button
                        onClick={() => setShowFilters(!showFilters)}
                        className={`p-2 rounded-lg transition-colors ${hasActiveFilters ? 'bg-blue-50 text-blue-600' : 'bg-white text-slate-600'}`}
                    >
                        <Filter size={20} />
                    </button>
                </div>
            </header>

            {/* Filter Panel */}
            {showFilters && (
                <div className="card mb-6">
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="font-bold text-slate-900">Filters</h3>
                        {hasActiveFilters && (
                            <button
                                onClick={clearFilters}
                                className="text-sm text-blue-600 hover:underline"
                            >
                                Clear All
                            </button>
                        )}
                    </div>

                    <div className="space-y-4">
                        {/* Club Filter */}
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-2">
                                Club
                            </label>
                            <select
                                value={selectedClub}
                                onChange={(e) => setSelectedClub(e.target.value)}
                                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                            >
                                <option value="">All Clubs</option>
                                {clubs.map(club => (
                                    <option key={club.club_id} value={club.club_id}>
                                        {club.club_name} (#{club.club_number})
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Position Filter */}
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-2">
                                Position
                            </label>
                            <div className="flex gap-2">
                                {POSITIONS.map(pos => (
                                    <button
                                        key={pos}
                                        onClick={() => setSelectedPosition(selectedPosition === pos ? "" : pos)}
                                        className={`flex-1 py-2 rounded-lg font-medium transition-colors ${selectedPosition === pos
                                            ? 'bg-blue-600 text-white'
                                            : 'bg-slate-100 text-slate-700'
                                            }`}
                                    >
                                        {pos}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Rating Filter */}
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-2">
                                Rating Range
                            </label>
                            <div className="flex gap-2 items-center">
                                <input
                                    type="number"
                                    min="1"
                                    max="99"
                                    placeholder="Min"
                                    value={minRating}
                                    onChange={(e) => setMinRating(e.target.value)}
                                    className="flex-1 px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                                />
                                <span className="text-slate-400">to</span>
                                <input
                                    type="number"
                                    min="1"
                                    max="99"
                                    placeholder="Max"
                                    value={maxRating}
                                    onChange={(e) => setMaxRating(e.target.value)}
                                    className="flex-1 px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                                />
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Create Player Modal */}
            {showCreateModal && (
                <div className="fixed inset-0 bg-black/50 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4">
                    <div className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-2xl shadow-xl overflow-hidden animate-in slide-in-from-bottom duration-300">
                        <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-white sticky top-0">
                            <h2 className="text-xl font-bold text-slate-900">Create New Player</h2>
                            <button
                                onClick={() => setShowCreateModal(false)}
                                className="p-2 hover:bg-slate-50 rounded-full transition-colors"
                            >
                                <X size={20} className="text-slate-400" />
                            </button>
                        </div>
                        <form onSubmit={handleCreatePlayer} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-1">
                                    Player Name
                                </label>
                                <input
                                    type="text"
                                    required
                                    placeholder="e.g. Lionel Messi"
                                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                                    value={createForm.player_name}
                                    onChange={e => setCreateForm({ ...createForm, player_name: e.target.value })}
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 mb-1">
                                        Position
                                    </label>
                                    <select
                                        className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                                        value={createForm.position}
                                        onChange={e => setCreateForm({ ...createForm, position: e.target.value })}
                                    >
                                        {POSITIONS.map(pos => (
                                            <option key={pos} value={pos}>{pos}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 mb-1">
                                        Rating
                                    </label>
                                    <input
                                        type="number"
                                        required
                                        min="1"
                                        max="99"
                                        className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                                        value={createForm.rating}
                                        onChange={e => setCreateForm({ ...createForm, rating: parseInt(e.target.value) || 0 })}
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-1">
                                    Transfer Fee
                                </label>
                                <input
                                    type="number"
                                    required
                                    min="0"
                                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                                    value={createForm.transfer_fee}
                                    onChange={e => setCreateForm({ ...createForm, transfer_fee: parseInt(e.target.value) || 0 })}
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-1">
                                    Initial Club
                                </label>
                                <select
                                    required
                                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                                    value={createForm.club_id}
                                    onChange={e => setCreateForm({ ...createForm, club_id: e.target.value })}
                                >
                                    <option value="">Select a club</option>
                                    {clubs.map(club => (
                                        <option key={club.club_id} value={club.club_id}>
                                            {club.club_name} (#{club.club_number})
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="pt-2 flex flex-col gap-3">
                                <button
                                    type="submit"
                                    disabled={isCreating}
                                    className="w-full py-4 bg-blue-600 text-white font-bold rounded-2xl shadow-lg shadow-blue-100 active:scale-[0.98] transition-all disabled:opacity-50"
                                >
                                    {isCreating ? "Creating..." : "Create Player"}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowCreateModal(false)}
                                    className="w-full py-4 text-slate-500 font-bold active:scale-[0.98] transition-all"
                                >
                                    Cancel
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Empty State */}
            {players.length === 0 && (
                <div className="text-center py-16 space-y-4">
                    <div className="inline-flex items-center justify-center w-20 h-20 bg-slate-100 text-slate-400 rounded-full mb-4">
                        <UserCircle size={36} />
                    </div>
                    <h3 className="text-lg font-bold text-slate-900">No players found</h3>
                    <p className="text-slate-500 max-w-xs mx-auto">
                        {hasActiveFilters
                            ? "Try adjusting your filters"
                            : "Players will appear here once they're added"}
                    </p>
                </div>
            )}

            {/* Players List */}
            {players.length > 0 && (
                <div className="space-y-3">
                    {players.map((player) => (
                        <Link
                            key={player.player_id}
                            href={`/tournament/${tournamentId}/players/${player.player_id}`}
                        >
                            <div className="card active:bg-slate-50 transition-colors">
                                <div className="flex items-center justify-between">
                                    <div className="flex-1 min-w-0">
                                        <p className="font-bold text-slate-900 truncate">
                                            {player.player_name}
                                        </p>
                                        <div className="flex items-center gap-2 text-sm text-slate-500">
                                            <span className="font-medium text-blue-600">{player.position}</span>
                                            <span>•</span>
                                            <span>Rating {player.rating}</span>
                                        </div>
                                        <p className="text-xs text-slate-400 mt-1">
                                            {player.club.club_name} (#{player.club.club_number})
                                        </p>
                                    </div>
                                    <div className="text-right flex-shrink-0 ml-4">
                                        <p className="text-xs text-slate-500">Fee</p>
                                        <p className="font-bold text-slate-900">
                                            {player.transfer_fee.toLocaleString()}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </Link>
                    ))}
                </div>
            )}

            {/* Load More */}
            {hasMorePages && (
                <div className="mt-6 text-center">
                    <button
                        onClick={handleLoadMore}
                        disabled={loadingMore}
                        className="btn-secondary"
                    >
                        {loadingMore ? "Loading..." : "Load More"}
                    </button>
                </div>
            )}
            <BottomNav />
        </div>
    )
}
