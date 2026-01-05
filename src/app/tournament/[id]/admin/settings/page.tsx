"use client"

import { useParams, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { useApi } from "@/hooks/use-api"
import { ArrowLeft, Save } from "lucide-react"
import { BottomNav } from "@/components/bottom-nav"

interface TournamentSettings {
    daily_transfer_limit: number
    initial_club_balance: number
    max_squad_size: number
    allow_player_trading: boolean
    created_at: string
    updated_at: string
}

export default function TournamentSettingsPage() {
    const params = useParams()
    const router = useRouter()
    const fetcher = useApi()

    const tournamentId = params.id as string

    const [settings, setSettings] = useState<TournamentSettings | null>(null)
    const [dailyLimit, setDailyLimit] = useState("")
    const [initialBalance, setInitialBalance] = useState("")
    const [maxSquad, setMaxSquad] = useState("")
    const [allowTrading, setAllowTrading] = useState(true)

    const [loading, setLoading] = useState(true)
    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        loadSettings()
    }, [tournamentId])

    async function loadSettings() {
        try {
            setLoading(true)
            setError(null)

            const response = await fetcher(`/api/admin/tournaments/${tournamentId}/settings`)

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

            const data: TournamentSettings = await response.json()

            setSettings(data)
            setDailyLimit(data.daily_transfer_limit.toString())
            setInitialBalance(data.initial_club_balance.toString())
            setMaxSquad(data.max_squad_size.toString())
            setAllowTrading(data.allow_player_trading)
        } catch (err) {
            setError("Failed to load")
        } finally {
            setLoading(false)
        }
    }

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault()

        try {
            setSubmitting(true)

            const response = await fetcher(`/api/admin/tournaments/${tournamentId}/settings`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    daily_transfer_limit: parseInt(dailyLimit),
                    initial_club_balance: parseInt(initialBalance),
                    max_squad_size: parseInt(maxSquad),
                    allow_player_trading: allowTrading
                })
            })

            if (response.status === 401) {
                router.push("/login")
                return
            }

            if (response.status === 403) {
                setError("Access denied")
                return
            }

            if (response.status === 400) {
                setError("Invalid request")
                return
            }

            if (!response.ok) {
                setError("Failed to load")
                return
            }

            router.push(`/tournament/${tournamentId}/admin`)
        } catch (err) {
            setError("Failed to load")
        } finally {
            setSubmitting(false)
        }
    }

    if (loading) {
        return (
            <div className="mobile-container pb-24">
                <div className="h-10 bg-slate-100 rounded-lg w-32 mb-6 animate-pulse" />
                <div className="space-y-4">
                    {[1, 2, 3, 4].map((i) => (
                        <div key={i} className="h-24 bg-slate-100 rounded-2xl animate-pulse" />
                    ))}
                </div>
            </div>
        )
    }

    if (error || !settings) {
        return (
            <div className="mobile-container justify-center">
                <div className="text-center space-y-4">
                    <h2 className="text-xl font-bold text-slate-900">Oops!</h2>
                    <p className="text-slate-500">{error || "Failed to load"}</p>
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
                    <h1 className="text-2xl font-bold text-slate-900">Tournament Settings</h1>
                    <p className="text-sm text-slate-500">Configure parameters</p>
                </div>
            </header>

            <form onSubmit={handleSubmit} className="space-y-4">
                <div className="card">
                    <label htmlFor="dailyLimit" className="block text-sm font-medium text-slate-700 mb-2">
                        Daily Transfer Limit (CR)
                    </label>
                    <input
                        id="dailyLimit"
                        type="number"
                        min="0"
                        value={dailyLimit}
                        onChange={(e) => setDailyLimit(e.target.value)}
                        required
                        className="w-full px-4 py-3 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                </div>

                <div className="card">
                    <label htmlFor="initialBalance" className="block text-sm font-medium text-slate-700 mb-2">
                        Initial Club Balance (CR)
                    </label>
                    <input
                        id="initialBalance"
                        type="number"
                        min="0"
                        value={initialBalance}
                        onChange={(e) => setInitialBalance(e.target.value)}
                        required
                        className="w-full px-4 py-3 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                </div>

                <div className="card">
                    <label htmlFor="maxSquad" className="block text-sm font-medium text-slate-700 mb-2">
                        Max Squad Size
                    </label>
                    <input
                        id="maxSquad"
                        type="number"
                        min="1"
                        value={maxSquad}
                        onChange={(e) => setMaxSquad(e.target.value)}
                        required
                        className="w-full px-4 py-3 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                </div>

                <div className="card">
                    <label className="flex items-center gap-3">
                        <input
                            type="checkbox"
                            checked={allowTrading}
                            onChange={(e) => setAllowTrading(e.target.checked)}
                            className="w-5 h-5"
                        />
                        <span className="text-sm font-medium text-slate-700">Allow Player Trading</span>
                    </label>
                </div>

                <button
                    type="submit"
                    disabled={submitting}
                    className="btn-primary w-full flex items-center justify-center gap-2 py-4"
                >
                    <Save size={18} />
                    {submitting ? "Saving..." : "Save Settings"}
                </button>
            </form>

            <BottomNav />
        </div>
    )
}
