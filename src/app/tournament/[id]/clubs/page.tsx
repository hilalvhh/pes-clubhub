"use client"

import { useParams, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { useApi } from "@/hooks/use-api"
import { Users, ChevronRight, ArrowLeft } from "lucide-react"
import Link from "next/link"
import { BottomNav } from "@/components/bottom-nav"

interface ClubOwner {
    user_id: string
    username: string
}

interface Club {
    club_id: string
    club_name: string
    club_number: number
    owner: ClubOwner | null
    balance: number
    player_count: number
}

interface ClubsResponse {
    clubs: Club[]
    pagination: {
        page: number
        limit: number
        total: number
        total_pages: number
    }
}

export default function ClubsPage() {
    const params = useParams()
    const router = useRouter()
    const fetcher = useApi()

    const tournamentId = params.id as string

    const [clubs, setClubs] = useState<Club[]>([])
    const [pagination, setPagination] = useState<ClubsResponse['pagination'] | null>(null)
    const [loading, setLoading] = useState(true)
    const [loadingMore, setLoadingMore] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [currentPage, setCurrentPage] = useState(1)

    useEffect(() => {
        loadClubs(1, true)
    }, [tournamentId])

    async function loadClubs(page: number, reset: boolean = false) {
        try {
            if (reset) {
                setLoading(true)
                setError(null)
            } else {
                setLoadingMore(true)
            }

            const response = await fetcher(
                `/api/clubs?tournament_id=${tournamentId}&page=${page}&limit=20`
            )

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

            const data: ClubsResponse = await response.json()

            if (reset) {
                setClubs(data.clubs)
            } else {
                setClubs(prev => [...prev, ...data.clubs])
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

    function handleLoadMore() {
        if (pagination && currentPage < pagination.total_pages) {
            loadClubs(currentPage + 1, false)
        }
    }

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
                        <Users size={32} />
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
            <header className="flex items-center gap-3 mb-6">
                <button
                    onClick={() => router.push(`/tournament/${tournamentId}`)}
                    className="p-2 -ml-2 text-slate-600 hover:bg-white rounded-full transition-colors"
                >
                    <ArrowLeft size={24} />
                </button>
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Clubs</h1>
                    <p className="text-sm text-slate-500">
                        {pagination?.total || 0} club{pagination?.total !== 1 ? 's' : ''}
                    </p>
                </div>
            </header>

            {/* Empty State */}
            {clubs.length === 0 && (
                <div className="text-center py-16 space-y-4">
                    <div className="inline-flex items-center justify-center w-20 h-20 bg-slate-100 text-slate-400 rounded-full mb-4">
                        <Users size={36} />
                    </div>
                    <h3 className="text-lg font-bold text-slate-900">No clubs yet</h3>
                    <p className="text-slate-500 max-w-xs mx-auto">
                        Clubs will appear here once they're added to the tournament
                    </p>
                </div>
            )}

            {/* Clubs List */}
            {clubs.length > 0 && (
                <div className="space-y-3">
                    {clubs.map((club) => (
                        <Link
                            key={club.club_id}
                            href={`/tournament/${tournamentId}/clubs/${club.club_id}`}
                            className="card flex items-center justify-between active:bg-slate-50 transition-colors"
                        >
                            <div className="flex items-center gap-4 flex-1">
                                <div className="w-12 h-12 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600 font-bold flex-shrink-0">
                                    {club.club_number}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="font-bold text-slate-900 truncate">
                                        {club.club_name}
                                    </p>
                                    <div className="flex items-center gap-3 text-sm text-slate-500">
                                        <span>
                                            {club.player_count} player{club.player_count !== 1 ? 's' : ''}
                                        </span>
                                        {club.owner && (
                                            <span className="truncate">
                                                • {club.owner.username}
                                            </span>
                                        )}
                                    </div>
                                    {/* Balance shown only if present in response */}
                                    {club.balance !== undefined && (
                                        <p className="text-xs font-bold text-emerald-600 mt-1">
                                            {club.balance.toLocaleString()} CR
                                        </p>
                                    )}
                                </div>
                            </div>
                            <ChevronRight size={20} className="text-slate-300 flex-shrink-0" />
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
