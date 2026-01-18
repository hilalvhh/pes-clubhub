"use client"

import { useParams, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { useApi } from "@/hooks/use-api"
import { ArrowLeft, Trophy, TrendingUp, Users, Zap } from "lucide-react"
import { BottomNav } from "@/components/bottom-nav"

type LeaderboardTab = 'clubs' | 'squads' | 'traders' | 'players'

interface RichestClub {
    rank: number
    club?: {
        club_id: string
        club_name: string
        club_number: number
    }
    club_id?: string
    club_name?: string
    club_number?: number
    owner: {
        user_id: string
        username: string
    } | null
    balance?: number
    current_balance?: number
}

interface BestSquad {
    rank: number
    club?: {
        club_id: string
        club_name: string
        club_number: number
    }
    club_id?: string
    club_name?: string
    club_number?: number
    owner: {
        user_id: string
        username: string
    } | null
    total_players: number
    total_squad_value: number
    average_rating?: number
    average_player_rating?: number
}

interface ActiveTrader {
    rank: number
    user: {
        user_id: string
        username: string
    }
    transaction_count: number
    total_money_moved: number
    player_transfers: number
}

interface TopPlayer {
    rank: number
    player?: {
        player_id: string
        player_name: string
        position: string
    }
    player_id?: string
    player_name?: string
    position?: string
    rating: number
    value: number
    club: {
        club_id: string
        club_name: string
        club_number: number
    } | null
}

interface Pagination {
    page: number
    limit: number
    total: number
    total_pages: number
}

export default function LeaderboardsPage() {
    const params = useParams()
    const router = useRouter()
    const fetcher = useApi()

    const tournamentId = params.id as string

    const [activeTab, setActiveTab] = useState<LeaderboardTab>('clubs')

    const [clubsData, setClubsData] = useState<RichestClub[]>([])
    const [squadsData, setSquadsData] = useState<BestSquad[]>([])
    const [tradersData, setTradersData] = useState<ActiveTrader[]>([])
    const [playersData, setPlayersData] = useState<TopPlayer[]>([])

    const [clubsPagination, setClubsPagination] = useState<Pagination | null>(null)
    const [squadsPagination, setSquadsPagination] = useState<Pagination | null>(null)
    const [tradersPagination, setTradersPagination] = useState<Pagination | null>(null)
    const [playersPagination, setPlayersPagination] = useState<Pagination | null>(null)

    const [clubsLoading, setClubsLoading] = useState(false)
    const [squadsLoading, setSquadsLoading] = useState(false)
    const [tradersLoading, setTradersLoading] = useState(false)
    const [playersLoading, setPlayersLoading] = useState(false)

    const [clubsError, setClubsError] = useState<string | null>(null)
    const [squadsError, setSquadsError] = useState<string | null>(null)
    const [tradersError, setTradersError] = useState<string | null>(null)
    const [playersError, setPlayersError] = useState<string | null>(null)

    useEffect(() => {
        if (!tournamentId) return
        loadClubs(1, true)
    }, [tournamentId])

    async function loadClubs(page: number, reset: boolean) {
        try {
            if (reset) {
                setClubsLoading(true)
                setClubsError(null)
            }

            const response = await fetcher(
                `/api/leaderboards/richest-clubs?tournament_id=${tournamentId}&page=${page}&limit=20`
            )

            if (response.status === 401) {
                router.push("/login")
                return
            }

            if (response.status === 403) {
                setClubsError("Access denied")
                return
            }

            if (response.status === 404) {
                setClubsError("Not found")
                return
            }

            if (!response.ok) {
                setClubsError("Failed to load")
                return
            }

            const data = await response.json()

            if (reset) {
                setClubsData(data.leaderboard || [])
            } else {
                setClubsData(prev => [...prev, ...(data.leaderboard || [])])
            }

            setClubsPagination(data.pagination)
        } catch (err) {
            setClubsError("Failed to load")
        } finally {
            setClubsLoading(false)
        }
    }

    async function loadSquads(page: number, reset: boolean) {
        try {
            if (reset) {
                setSquadsLoading(true)
                setSquadsError(null)
            }

            const response = await fetcher(
                `/api/leaderboards/best-squads?tournament_id=${tournamentId}&page=${page}&limit=20`
            )

            if (response.status === 401) {
                router.push("/login")
                return
            }

            if (response.status === 403) {
                setSquadsError("Access denied")
                return
            }

            if (response.status === 404) {
                setSquadsError("Not found")
                return
            }

            if (!response.ok) {
                setSquadsError("Failed to load")
                return
            }

            const data = await response.json()

            if (reset) {
                setSquadsData(data.leaderboard || [])
            } else {
                setSquadsData(prev => [...prev, ...(data.leaderboard || [])])
            }

            setSquadsPagination(data.pagination)
        } catch (err) {
            setSquadsError("Failed to load")
        } finally {
            setSquadsLoading(false)
        }
    }

    async function loadTraders(page: number, reset: boolean) {
        try {
            if (reset) {
                setTradersLoading(true)
                setTradersError(null)
            }

            const response = await fetcher(
                `/api/leaderboards/most-active-traders?tournament_id=${tournamentId}&period=all&page=${page}&limit=20`
            )

            if (response.status === 401) {
                router.push("/login")
                return
            }

            if (response.status === 403) {
                setTradersError("Access denied")
                return
            }

            if (response.status === 404) {
                setTradersError("Not found")
                return
            }

            if (!response.ok) {
                setTradersError("Failed to load")
                return
            }

            const data = await response.json()

            if (reset) {
                setTradersData(data.leaderboard || [])
            } else {
                setTradersData(prev => [...prev, ...(data.leaderboard || [])])
            }

            setTradersPagination(data.pagination)
        } catch (err) {
            setTradersError("Failed to load")
        } finally {
            setTradersLoading(false)
        }
    }

    async function loadPlayers(page: number, reset: boolean) {
        try {
            if (reset) {
                setPlayersLoading(true)
                setPlayersError(null)
            }

            const response = await fetcher(
                `/api/leaderboards/top-players?tournament_id=${tournamentId}&sort_by=rating&page=${page}&limit=20`
            )

            if (response.status === 401) {
                router.push("/login")
                return
            }

            if (response.status === 403) {
                setPlayersError("Access denied")
                return
            }

            if (response.status === 404) {
                setPlayersError("Not found")
                return
            }

            if (!response.ok) {
                setPlayersError("Failed to load")
                return
            }

            const data = await response.json()

            if (reset) {
                setPlayersData(data.leaderboard || [])
            } else {
                setPlayersData(prev => [...prev, ...(data.leaderboard || [])])
            }

            setPlayersPagination(data.pagination)
        } catch (err) {
            setPlayersError("Failed to load")
        } finally {
            setPlayersLoading(false)
        }
    }

    function handleTabChange(tab: LeaderboardTab) {
        setActiveTab(tab)

        if (tab === 'clubs' && clubsData.length === 0) {
            loadClubs(1, true)
        } else if (tab === 'squads' && squadsData.length === 0) {
            loadSquads(1, true)
        } else if (tab === 'traders' && tradersData.length === 0) {
            loadTraders(1, true)
        } else if (tab === 'players' && playersData.length === 0) {
            loadPlayers(1, true)
        }
    }

    function getRankBadge(rank: number) {
        if (rank === 1) return "🥇"
        if (rank === 2) return "🥈"
        if (rank === 3) return "🥉"
        return `#${rank}`
    }

    const tabs = [
        { id: 'clubs' as const, label: 'Richest', icon: Trophy },
        { id: 'squads' as const, label: 'Squads', icon: Users },
        { id: 'traders' as const, label: 'Traders', icon: TrendingUp },
        { id: 'players' as const, label: 'Players', icon: Zap },
    ]

    return (
        <div className="mobile-container pb-24">
            {/* Header */}
            <header className="flex items-center gap-3 mb-6">
                <button
                    onClick={() => router.push(`/tournament/${tournamentId}`)}
                    className="p-2 -ml-2 text-slate-600 hover:bg-white rounded-full transition-colors"
                >
                    <ArrowLeft size={24} />
                </button>
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Leaderboards</h1>
                    <p className="text-sm text-slate-500">Tournament rankings</p>
                </div>
            </header>

            {/* Tab Bar */}
            <div className="flex gap-2 mb-6 overflow-x-auto pb-2 -mx-4 px-4">
                {tabs.map(tab => {
                    const Icon = tab.icon
                    const isActive = activeTab === tab.id
                    return (
                        <button
                            key={tab.id}
                            onClick={() => handleTabChange(tab.id)}
                            className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium whitespace-nowrap transition-colors ${isActive
                                ? 'bg-blue-600 text-white'
                                : 'bg-white text-slate-700 border border-slate-200'
                                }`}
                        >
                            <Icon size={16} />
                            {tab.label}
                        </button>
                    )
                })}
            </div>

            {/* Richest Clubs Tab */}
            {activeTab === 'clubs' && (
                <>
                    {clubsLoading && clubsData.length === 0 && (
                        <div className="space-y-3">
                            {[1, 2, 3, 4, 5].map(i => (
                                <div key={i} className="h-20 bg-slate-100 rounded-2xl animate-pulse" />
                            ))}
                        </div>
                    )}

                    {clubsError && (
                        <div className="card text-center py-8">
                            <p className="text-slate-500">{clubsError}</p>
                        </div>
                    )}

                    {!clubsLoading && !clubsError && clubsData.length === 0 && (
                        <div className="card text-center py-8">
                            <p className="text-slate-500">No data yet</p>
                        </div>
                    )}

                    {!clubsError && clubsData.length > 0 && (
                        <>
                            <div className="space-y-3">
                                {clubsData.map((item, index) => (
                                    <div key={item.club_id || item.club?.club_id || `club-${index}`} className="card">
                                        <div className="flex items-center gap-4">
                                            <div className="text-2xl font-bold text-slate-400 w-12 text-center flex-shrink-0">
                                                {getRankBadge(item.rank)}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="font-bold text-slate-900 truncate">
                                                    {item.club_name || item.club?.club_name || 'Unknown Club'}
                                                </p>
                                                <p className="text-sm text-slate-500">
                                                    {item.owner ? `Owner: ${item.owner.username}` : 'No owner'}
                                                </p>
                                            </div>
                                            <div className="text-right flex-shrink-0">
                                                <p className="text-lg font-bold text-emerald-600">
                                                    {(item.current_balance ?? item.balance ?? 0).toLocaleString()}
                                                </p>
                                                <p className="text-xs text-slate-400">CR</p>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {clubsPagination && clubsPagination.page < clubsPagination.total_pages && (
                                <div className="mt-6 text-center">
                                    <button
                                        onClick={() => loadClubs(clubsPagination.page + 1, false)}
                                        className="btn-secondary"
                                    >
                                        Load More
                                    </button>
                                </div>
                            )}
                        </>
                    )}
                </>
            )}

            {/* Best Squads Tab */}
            {activeTab === 'squads' && (
                <>
                    {squadsLoading && squadsData.length === 0 && (
                        <div className="space-y-3">
                            {[1, 2, 3, 4, 5].map(i => (
                                <div key={i} className="h-20 bg-slate-100 rounded-2xl animate-pulse" />
                            ))}
                        </div>
                    )}

                    {squadsError && (
                        <div className="card text-center py-8">
                            <p className="text-slate-500">{squadsError}</p>
                        </div>
                    )}

                    {!squadsLoading && !squadsError && squadsData.length === 0 && (
                        <div className="card text-center py-8">
                            <p className="text-slate-500">No data yet</p>
                        </div>
                    )}

                    {!squadsError && squadsData.length > 0 && (
                        <>
                            <div className="space-y-3">
                                {squadsData.map((item, index) => (
                                    <div key={item.club_id || item.club?.club_id || `squad-${index}`} className="card">
                                        <div className="flex items-center gap-4">
                                            <div className="text-2xl font-bold text-slate-400 w-12 text-center flex-shrink-0">
                                                {getRankBadge(item.rank)}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="font-bold text-slate-900 truncate">
                                                    {item.club_name || item.club?.club_name || 'Unknown Club'}
                                                </p>
                                                <p className="text-sm text-slate-500">
                                                    {item.total_players || 0} players • Avg rating: {(item.average_player_rating ?? item.average_rating ?? 0).toFixed(1)}
                                                </p>
                                            </div>
                                            <div className="text-right flex-shrink-0">
                                                <p className="text-lg font-bold text-blue-600">
                                                    {(item.total_squad_value || 0).toLocaleString()}
                                                </p>
                                                <p className="text-xs text-slate-400">Value</p>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {squadsPagination && squadsPagination.page < squadsPagination.total_pages && (
                                <div className="mt-6 text-center">
                                    <button
                                        onClick={() => loadSquads(squadsPagination.page + 1, false)}
                                        className="btn-secondary"
                                    >
                                        Load More
                                    </button>
                                </div>
                            )}
                        </>
                    )}
                </>
            )}

            {/* Most Active Traders Tab */}
            {activeTab === 'traders' && (
                <>
                    {tradersLoading && tradersData.length === 0 && (
                        <div className="space-y-3">
                            {[1, 2, 3, 4, 5].map(i => (
                                <div key={i} className="h-20 bg-slate-100 rounded-2xl animate-pulse" />
                            ))}
                        </div>
                    )}

                    {tradersError && (
                        <div className="card text-center py-8">
                            <p className="text-slate-500">{tradersError}</p>
                        </div>
                    )}

                    {!tradersLoading && !tradersError && tradersData.length === 0 && (
                        <div className="card text-center py-8">
                            <p className="text-slate-500">No data yet</p>
                        </div>
                    )}

                    {!tradersError && tradersData.length > 0 && (
                        <>
                            <div className="space-y-3">
                                {tradersData.map((item, index) => (
                                    <div key={item.user?.user_id || `trader-${index}`} className="card">
                                        <div className="flex items-center gap-4">
                                            <div className="text-2xl font-bold text-slate-400 w-12 text-center flex-shrink-0">
                                                {getRankBadge(item.rank)}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="font-bold text-slate-900 truncate">
                                                    {item.user?.username || 'Unknown Trader'}
                                                </p>
                                                <p className="text-sm text-slate-500">
                                                    {item.transaction_count || 0} transactions • {item.player_transfers || 0} transfers
                                                </p>
                                            </div>
                                            <div className="text-right flex-shrink-0">
                                                <p className="text-lg font-bold text-purple-600">
                                                    {(item.total_money_moved || 0).toLocaleString()}
                                                </p>
                                                <p className="text-xs text-slate-400">Moved</p>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {tradersPagination && tradersPagination.page < tradersPagination.total_pages && (
                                <div className="mt-6 text-center">
                                    <button
                                        onClick={() => loadTraders(tradersPagination.page + 1, false)}
                                        className="btn-secondary"
                                    >
                                        Load More
                                    </button>
                                </div>
                            )}
                        </>
                    )}
                </>
            )}

            {/* Top Players Tab */}
            {activeTab === 'players' && (
                <>
                    {playersLoading && playersData.length === 0 && (
                        <div className="space-y-3">
                            {[1, 2, 3, 4, 5].map(i => (
                                <div key={i} className="h-20 bg-slate-100 rounded-2xl animate-pulse" />
                            ))}
                        </div>
                    )}

                    {playersError && (
                        <div className="card text-center py-8">
                            <p className="text-slate-500">{playersError}</p>
                        </div>
                    )}

                    {!playersLoading && !playersError && playersData.length === 0 && (
                        <div className="card text-center py-8">
                            <p className="text-slate-500">No data yet</p>
                        </div>
                    )}

                    {!playersError && playersData.length > 0 && (
                        <>
                            <div className="space-y-3">
                                {playersData.map((item, index) => (
                                    <div key={item.player_id || item.player?.player_id || `player-${index}`} className="card">
                                        <div className="flex items-center gap-4">
                                            <div className="text-2xl font-bold text-slate-400 w-12 text-center flex-shrink-0">
                                                {getRankBadge(item.rank)}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="font-bold text-slate-900 truncate">
                                                    {item.player_name || item.player?.player_name || 'Unknown Player'}
                                                </p>
                                                <p className="text-sm text-slate-500">
                                                    {item.position || item.player?.position || 'N/A'} • {item.club ? `${item.club.club_name}` : 'Free agent'}
                                                </p>
                                            </div>
                                            <div className="text-right flex-shrink-0">
                                                <p className="text-lg font-bold text-amber-600">
                                                    {item.rating || 0}
                                                </p>
                                                <p className="text-xs text-slate-400">Rating</p>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {playersPagination && playersPagination.page < playersPagination.total_pages && (
                                <div className="mt-6 text-center">
                                    <button
                                        onClick={() => loadPlayers(playersPagination.page + 1, false)}
                                        className="btn-secondary"
                                    >
                                        Load More
                                    </button>
                                </div>
                            )}
                        </>
                    )}
                </>
            )}
            <BottomNav />
        </div>
    )
}

