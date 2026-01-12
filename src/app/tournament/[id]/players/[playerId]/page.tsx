"use client"

import { useParams, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { useApi } from "@/hooks/use-api"
import { ArrowLeft, UserCircle, Award, DollarSign, Shield, ChevronRight } from "lucide-react"
import Link from "next/link"
import { BottomNav } from "@/components/bottom-nav"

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

export default function PlayerDetailPage() {
    const params = useParams()
    const router = useRouter()
    const fetcher = useApi()

    const tournamentId = params.id as string
    const playerId = params.playerId as string

    const [player, setPlayer] = useState<Player | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        loadPlayer()
    }, [playerId, tournamentId])

    async function loadPlayer() {
        try {
            setLoading(true)
            setError(null)

            const response = await fetcher(
                `/api/players?tournament_id=${tournamentId}&limit=100`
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

            const data = await response.json()
            const foundPlayer = data.players?.find((p: Player) => p.player_id === playerId)

            if (!foundPlayer) {
                setError("Not found")
                return
            }

            setPlayer(foundPlayer)
        } catch (err) {
            setError("Failed to load")
        } finally {
            setLoading(false)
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
        <div className="mobile-container pb-24">
            {/* Header */}
            <header className="flex items-center gap-3 mb-6">
                <button
                    onClick={() => router.push(`/tournament/${tournamentId}/players`)}
                    className="p-2 -ml-2 text-slate-600 hover:bg-white rounded-full transition-colors"
                >
                    <ArrowLeft size={24} />
                </button>
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">{player.player_name}</h1>
                    <p className="text-sm text-slate-500">Player Details</p>
                </div>
            </header>

            {/* Player Info Card */}
            <div className="card mb-4">
                <div className="flex items-center gap-4 mb-4">
                    <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center text-blue-600">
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
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-purple-50 rounded-lg flex items-center justify-center text-purple-600">
                            <Award size={20} />
                        </div>
                        <div>
                            <p className="text-xs text-slate-500">Rating</p>
                            <p className="text-lg font-bold text-slate-900">{player.rating}</p>
                        </div>
                    </div>

                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-emerald-50 rounded-lg flex items-center justify-center text-emerald-600">
                            <DollarSign size={20} />
                        </div>
                        <div>
                            <p className="text-xs text-slate-500">Fee</p>
                            <p className="text-lg font-bold text-slate-900">
                                {player.transfer_fee.toLocaleString()}
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Club Info Card */}
            <Link 
                href={`/tournament/${tournamentId}/clubs/${player.club.club_id}`}
                className="card block active:scale-[0.98] transition-all"
            >
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-blue-50 rounded-lg flex items-center justify-center text-blue-600">
                            <Shield size={20} />
                        </div>
                        <div>
                            <p className="text-xs text-slate-500">Current Club</p>
                            <p className="text-lg font-bold text-slate-900">{player.club.club_name}</p>
                            <p className="text-sm text-slate-500">Club #{player.club.club_number}</p>
                        </div>
                    </div>
                    <ChevronRight size={20} className="text-slate-300" />
                </div>
            </Link>

            {/* Created Date (optional) */}
            {player.created_at && (
                <div className="mt-4 text-center">
                    <p className="text-xs text-slate-400">
                        Added on {new Date(player.created_at).toLocaleDateString()}
                    </p>
                </div>
            )}

            <BottomNav />
        </div>
    )
}
