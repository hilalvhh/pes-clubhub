"use client"

import { useParams, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { useApi } from "@/hooks/use-api"

interface Tournament {
    tournament_id: string
    tournament_name: string
    club_count: number
    created_at: string
}

interface TournamentAnalytics {
    tournament_id: string
    tournament_name: string
    total_clubs: number
    total_players: number
    total_money_in_circulation: number
    total_transactions: number
    total_admin_grants: number
    active_users: number
    top_club_by_balance?: {
        club_id: string
        club_name: string
        balance: number
    }
    top_club_by_squad_value?: {
        club_id: string
        club_name: string
        squad_value: number
    }
}

export default function TournamentDashboard() {
    const params = useParams()
    const router = useRouter()
    const fetcher = useApi()

    const tournamentId = params.id as string

    const [tournament, setTournament] = useState<Tournament | null>(null)
    const [analytics, setAnalytics] = useState<TournamentAnalytics | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        async function loadData() {
            try {
                setLoading(true)
                setError(null)

                const [tournamentRes, analyticsRes] = await Promise.all([
                    fetcher(`/api/tournaments/${tournamentId}`),
                    fetcher(`/api/analytics/tournaments/${tournamentId}`)
                ])

                if (tournamentRes.status === 401) {
                    router.push("/login")
                    return
                }

                if (tournamentRes.status === 403) {
                    setError("Access denied")
                    return
                }

                if (tournamentRes.status === 404) {
                    setError("Not found")
                    return
                }

                if (!tournamentRes.ok || !analyticsRes.ok) {
                    setError("Failed to load")
                    return
                }

                const tournamentData = await tournamentRes.json()
                const analyticsData = await analyticsRes.json()

                setTournament(tournamentData)
                setAnalytics(analyticsData)
            } catch (err) {
                setError("Failed to load")
            } finally {
                setLoading(false)
            }
        }

        if (tournamentId) {
            loadData()
        }
    }, [tournamentId, fetcher, router])

    if (loading) {
        return (
            <div className="p-4 max-w-2xl mx-auto">
                <div className="h-8 bg-gray-200 rounded w-48 mb-6 animate-pulse"></div>
                <div className="space-y-4">
                    {[1, 2, 3, 4].map((i) => (
                        <div key={i} className="h-24 bg-gray-200 rounded animate-pulse"></div>
                    ))}
                </div>
            </div>
        )
    }

    if (error) {
        return (
            <div className="p-4 max-w-2xl mx-auto">
                <div className="bg-red-50 border border-red-200 rounded p-4 text-center">
                    <p className="text-red-800">{error}</p>
                    <button
                        onClick={() => router.push("/tournaments")}
                        className="mt-4 px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
                    >
                        Back to Tournaments
                    </button>
                </div>
            </div>
        )
    }

    if (!tournament || !analytics) {
        return null
    }

    return (
        <div className="p-4 max-w-2xl mx-auto">
            {/* Header */}
            <div className="mb-6">
                <button
                    onClick={() => router.push("/tournaments")}
                    className="text-blue-500 hover:underline mb-2"
                >
                    ← Back to Tournaments
                </button>
                <h1 className="text-2xl font-bold">{tournament.tournament_name}</h1>
                <p className="text-gray-600">{tournament.club_count} clubs</p>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-1 gap-4 mb-6">
                <div className="bg-white border rounded-lg p-4">
                    <div className="text-sm text-gray-600">Total Clubs</div>
                    <div className="text-2xl font-bold">{analytics.total_clubs}</div>
                </div>

                <div className="bg-white border rounded-lg p-4">
                    <div className="text-sm text-gray-600">Total Players</div>
                    <div className="text-2xl font-bold">{analytics.total_players}</div>
                </div>

                <div className="bg-white border rounded-lg p-4">
                    <div className="text-sm text-gray-600">Money in Circulation</div>
                    <div className="text-2xl font-bold">
                        {analytics.total_money_in_circulation.toLocaleString()}
                    </div>
                </div>

                <div className="bg-white border rounded-lg p-4">
                    <div className="text-sm text-gray-600">Total Transactions</div>
                    <div className="text-2xl font-bold">{analytics.total_transactions ></div>
                </div>

                <div className="bg-white border rounded-lg p-4">
                    <div className="text-sm text-gray-600">Active Users</div>
                    <div className="text-2xl font-bold">{analytics.active_users}</div>
                </div>
            </div>

            {/* Top Clubs */}
            {analytics.top_club_by_balance && (
                <div className="bg-white border rounded-lg p-4 mb-4">
                    <div className="text-sm text-gray-600 mb-2">Richest Club</div>
                    <div className="font-semibold">{analytics.top_club_by_balance.club_name}</div>
                    <div className="text-gray-600">
                        Balance: {analytics.top_club_by_balance.balance.toLocaleString()}
                    </div>
                </div>
            )}

            {analytics.top_club_by_squad_value && (
                <div className="bg-white border rounded-lg p-4">
                    <div className="text-sm text-gray-600 mb-2">Best Squad Value</div>
                    <div className="font-semibold">{analytics.top_club_by_squad_value.club_name}</div>
                    <div className="text-gray-600">
                        Value: {analytics.top_club_by_squad_value.squad_value.toLocaleString()}
                    </div>
                </div>
            )}
        </div>
    )
}
