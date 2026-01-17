"use client"

import { useParams, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { useApi } from "@/hooks/use-api"
import { useAuth } from "@/providers/auth-provider"
import { ArrowLeft, UserCircle, Wallet, TrendingUp, Send, Shield, Banknote, UserMinus, ChevronRight } from "lucide-react"
import Link from "next/link"
import { BottomNav } from "@/components/bottom-nav"

interface ClubOwner {
    user_id: string
    username: string
}

interface ClubDetail {
    club_id: string
    club_name: string
    club_number: number
    tournament: {
        tournament_id: string
        tournament_name: string
    }
    owner: ClubOwner | null
    balance?: number
    daily_limit?: {
        daily_limit: number
        spent_today: number
        remaining: number
        last_reset: string
    }
    player_count: number
    created_at: string
}

interface Player {
    player_id: string
    player_name: string
    position: string
    rating: number
    transfer_fee: number
    created_at: string
}

interface Transaction {
    transaction_id: string
    type: string
    from_club: { club_id: string; club_name: string } | null
    to_club: { club_id: string; club_name: string } | null
    amount: number
    initiated_by: { user_id: string; username: string }
    created_at: string
}

export default function ClubDetailPage() {
    const params = useParams()
    const router = useRouter()
    const fetcher = useApi()
    const { user } = useAuth()

    const tournamentId = params.id as string
    const clubId = params.clubId as string

    const [club, setClub] = useState<ClubDetail | null>(null)
    const [players, setPlayers] = useState<Player[]>([])
    const [transactions, setTransactions] = useState<Transaction[]>([])

    const [clubLoading, setClubLoading] = useState(true)
    const [playersLoading, setPlayersLoading] = useState(true)
    const [transactionsLoading, setTransactionsLoading] = useState(true)

    const [clubError, setClubError] = useState<string | null>(null)
    const [playersPage, setPlayersPage] = useState(1)
    const [transactionsPage, setTransactionsPage] = useState(1)
    const [hasMorePlayers, setHasMorePlayers] = useState(false)
    const [hasMoreTransactions, setHasMoreTransactions] = useState(false)

    const [loadingMorePlayers, setLoadingMorePlayers] = useState(false)
    const [loadingMoreTransactions, setLoadingMoreTransactions] = useState(false)

    useEffect(() => {
        if (!clubId || !tournamentId) return
        loadClub()
        loadPlayers(1, true)
        loadTransactions(1, true)
    }, [clubId, tournamentId])

    async function loadClub() {
        try {
            setClubLoading(true)
            setClubError(null)

            const response = await fetcher(`/api/clubs/${clubId}`)

            if (response.status === 401) {
                router.push("/login")
                return
            }

            if (response.status === 403) {
                setClubError("Access denied")
                return
            }

            if (response.status === 404) {
                setClubError("Not found")
                return
            }

            if (!response.ok) {
                setClubError("Failed to load")
                return
            }

            const data: ClubDetail = await response.json()
            setClub(data)
        } catch (err) {
            setClubError("Failed to load")
        } finally {
            setClubLoading(false)
        }
    }

    async function loadPlayers(page: number, reset: boolean) {
        try {
            if (reset) {
                setPlayersLoading(true)
            } else {
                setLoadingMorePlayers(true)
            }

            const response = await fetcher(
                `/api/players?tournament_id=${tournamentId}&club_id=${clubId}&page=${page}&limit=20`
            )

            if (response.status === 401) {
                router.push("/login")
                return
            }

            if (!response.ok) {
                if (reset) setPlayersLoading(false)
                return
            }

            const data = await response.json()

            if (reset) {
                setPlayers(data.players || [])
            } else {
                setPlayers(prev => [...prev, ...(data.players || [])])
            }

            setHasMorePlayers(data.pagination && page < data.pagination.total_pages)
            setPlayersPage(page)
        } catch (err) {
            // Silent fail for players section
        } finally {
            setPlayersLoading(false)
            setLoadingMorePlayers(false)
        }
    }

    async function loadTransactions(page: number, reset: boolean) {
        try {
            if (reset) {
                setTransactionsLoading(true)
            } else {
                setLoadingMoreTransactions(true)
            }

            const response = await fetcher(
                `/api/money/transactions?tournament_id=${tournamentId}&club_id=${clubId}&page=${page}&limit=20`
            )

            if (response.status === 401) {
                router.push("/login")
                return
            }

            // 403 means user cannot see transactions - hide section silently
            if (response.status === 403) {
                setTransactionsLoading(false)
                return
            }

            if (!response.ok) {
                if (reset) setTransactionsLoading(false)
                return
            }

            const data = await response.json()

            if (reset) {
                setTransactions(data.transactions || [])
            } else {
                setTransactions(prev => [...prev, ...(data.transactions || [])])
            }

            setHasMoreTransactions(data.pagination && page < data.pagination.total_pages)
            setTransactionsPage(page)
        } catch (err) {
            // Silent fail for transactions section
        } finally {
            setTransactionsLoading(false)
            setLoadingMoreTransactions(false)
        }
    }

    if (clubLoading) {
        return (
            <div className="mobile-container pb-24">
                <div className="h-10 bg-slate-100 rounded-lg w-32 mb-6 animate-pulse" />
                <div className="space-y-4">
                    <div className="h-32 bg-slate-100 rounded-2xl animate-pulse" />
                    <div className="h-48 bg-slate-100 rounded-2xl animate-pulse" />
                </div>
            </div>
        )
    }

    if (clubError || !club) {
        return (
            <div className="mobile-container justify-center">
                <div className="text-center space-y-4">
                    <h2 className="text-xl font-bold text-slate-900">Oops!</h2>
                    <p className="text-slate-500">{clubError || "Failed to load"}</p>
                    <button
                        onClick={() => router.push(`/tournament/${tournamentId}/clubs`)}
                        className="btn-primary"
                    >
                        Back to Clubs
                    </button>
                </div>
            </div>
        )
    }

    const isClubOwner = !!(user?.userId && club.owner?.user_id === user?.userId)
    const isAdmin = (club as any).user_role === 'admin' || (club as any).user_role === 'owner' || user?.isOwner

    return (
        <div className="mobile-container pb-24">
            {/* Header */}
            <header className="flex items-center gap-3 mb-6">
                <button
                    onClick={() => router.push(`/tournament/${tournamentId}/clubs`)}
                    className="p-2 -ml-2 text-slate-600 hover:bg-white rounded-full transition-colors"
                >
                    <ArrowLeft size={24} />
                </button>
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">{club.club_name}</h1>
                    <p className="text-sm text-slate-500">Club #{club.club_number}</p>
                </div>
            </header>

            {/* Club Summary */}
            <div className="card mb-6">
                <div className="space-y-4">
                    {club.owner && (
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-blue-50 rounded-full flex items-center justify-center text-blue-600">
                                <UserCircle size={20} />
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-xs text-slate-500">Owner</p>
                                <p className="font-bold text-slate-900 truncate">{club.owner.username}</p>
                            </div>
                        </div>
                    )}

                    {club.balance !== undefined && (
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-emerald-50 rounded-full flex items-center justify-center text-emerald-600">
                                <Wallet size={20} />
                            </div>
                            <div>
                                <p className="text-xs text-slate-500">Balance</p>
                                <p className="text-xl font-bold text-emerald-600">
                                    {club.balance.toLocaleString()} CR
                                </p>
                            </div>
                        </div>
                    )}

                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-purple-50 rounded-full flex items-center justify-center text-purple-600">
                            <UserCircle size={20} />
                        </div>
                        <div>
                            <p className="text-xs text-slate-500">Players</p>
                            <p className="font-bold text-slate-900">{club.player_count}</p>
                        </div>
                    </div>
                </div>

                {isClubOwner && (
                    <div className="mt-4 pt-4 border-t border-slate-100">
                        <Link 
                            href={`/tournament/${tournamentId}/clubs/${clubId}/send`}
                            className="btn-primary w-full flex items-center justify-center gap-2"
                        >
                            <Send size={16} />
                            Send Money
                        </Link>
                    </div>
                )}
            </div>

            {/* Admin Actions */}
            {isAdmin && (
                <section className="mb-6">
                    <h2 className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-4">
                        Admin Actions
                    </h2>
                    <div className="grid grid-cols-2 gap-3">
                        <Link
                            href={`/tournament/${tournamentId}/admin/grants?clubId=${clubId}`}
                            className="card flex flex-col items-center justify-center py-4 gap-2 active:bg-slate-50 transition-colors"
                        >
                            <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center text-emerald-600">
                                <Banknote size={20} />
                            </div>
                            <span className="text-sm font-bold text-slate-900">Admin Grant</span>
                        </Link>
                        <Link
                            href={`/tournament/${tournamentId}/admin/clubs`}
                            className="card flex flex-col items-center justify-center py-4 gap-2 active:bg-slate-50 transition-colors"
                        >
                            <div className="w-10 h-10 bg-red-50 rounded-xl flex items-center justify-center text-red-600">
                                <UserMinus size={20} />
                            </div>
                            <span className="text-sm font-bold text-slate-900">Unassign Owner</span>
                        </Link>
                    </div>
                </section>
            )}

            {/* Players Section */}
            <section className="mb-6">
                <h2 className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-4">
                    Players
                </h2>

                {playersLoading && (
                    <div className="space-y-3">
                        {[1, 2, 3].map(i => (
                            <div key={i} className="h-20 bg-slate-100 rounded-2xl animate-pulse" />
                        ))}
                    </div>
                )}

                {!playersLoading && players.length === 0 && (
                    <div className="card text-center py-8">
                        <p className="text-slate-500">No players yet</p>
                    </div>
                )}

                {!playersLoading && players.length > 0 && (
                    <>
                        <div className="space-y-3">
                            {players.map(player => (
                                <Link 
                                    key={player.player_id} 
                                    href={`/tournament/${tournamentId}/players/${player.player_id}`}
                                    className="card block active:scale-[0.98] transition-all"
                                >
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <p className="font-bold text-slate-900">{player.player_name}</p>
                                            <p className="text-sm text-slate-500">
                                                {player.position} • Rating {player.rating}
                                            </p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-xs text-slate-500">Fee</p>
                                            <p className="font-bold text-slate-900">
                                                {player.transfer_fee.toLocaleString()}
                                            </p>
                                        </div>
                                    </div>
                                </Link>
                            ))}
                        </div>

                        {hasMorePlayers && (
                            <div className="mt-4 text-center">
                                <button
                                    onClick={() => loadPlayers(playersPage + 1, false)}
                                    disabled={loadingMorePlayers}
                                    className="btn-secondary"
                                >
                                    {loadingMorePlayers ? "Loading..." : "Load More"}
                                </button>
                            </div>
                        )}
                    </>
                )}
            </section>

            {/* Transactions Section (conditional) */}
            {!transactionsLoading && transactions.length > 0 && (
                <section>
                    <h2 className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-4">
                        Transactions
                    </h2>

                    <div className="space-y-3">
                        {transactions.map(tx => (
                            <div key={tx.transaction_id} className="card">
                                <div className="flex items-center justify-between mb-2">
                                    <div className="flex items-center gap-2">
                                        <TrendingUp size={16} className={tx.to_club?.club_id === clubId ? "text-emerald-600" : "text-red-600"} />
                                        <p className="font-bold text-slate-900">
                                            {tx.amount.toLocaleString()} CR
                                        </p>
                                    </div>
                                    <p className="text-xs text-slate-400">
                                        {new Date(tx.created_at).toLocaleDateString()}
                                    </p>
                                </div>
                                <p className="text-sm text-slate-600">
                                    {tx.from_club?.club_name || "System"} → {tx.to_club?.club_name || "System"}
                                </p>
                                <p className="text-xs text-slate-400 mt-1">
                                    by {tx.initiated_by?.username || 'Unknown'}
                                </p>
                            </div>
                        ))}
                    </div>

                    {hasMoreTransactions && (
                        <div className="mt-4 text-center">
                            <button
                                onClick={() => loadTransactions(transactionsPage + 1, false)}
                                disabled={loadingMoreTransactions}
                                className="btn-secondary"
                            >
                                {loadingMoreTransactions ? "Loading..." : "Load More"}
                            </button>
                        </div>
                    )}
                </section>
            )}

            <BottomNav />
        </div>
    )
}
