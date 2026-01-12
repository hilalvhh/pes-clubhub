"use client"

import { useParams, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { useApi } from "@/hooks/use-api"
import { ArrowLeft, Save, Loader2, CheckCircle2 } from "lucide-react"
import { BottomNav } from "@/components/bottom-nav"

interface TournamentSettings {
    daily_transfer_limit: number
    initial_club_balance: number
    max_squad_size: number
    allow_player_trading: boolean
    created_at: string | null
    updated_at: string | null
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
    const [success, setSuccess] = useState(false)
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

            const data = await response.json()
            const settingsData: TournamentSettings = data.success ? data : data

            setSettings(settingsData)
            setDailyLimit(settingsData.daily_transfer_limit.toString())
            setInitialBalance(settingsData.initial_club_balance.toString())
            setMaxSquad(settingsData.max_squad_size.toString())
            setAllowTrading(settingsData.allow_player_trading)
        } catch (err) {
            setError("Failed to load")
        } finally {
            setLoading(false)
        }
    }

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault()
        setSuccess(false)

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

            // Stay on page and refresh values
            setSuccess(true)
            await loadSettings()
            
            // Clear success message after 3 seconds
            setTimeout(() => setSuccess(false), 3000)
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
            <div className="mobile-container flex items-center justify-center min-h-[80vh]">
                <div className="text-center space-y-4 px-6">
                    <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-2">
                        <span className="text-2xl font-bold">!</span>
                    </div>
                    <h2 className="text-xl font-bold text-slate-900">Oops!</h2>
                    <p className="text-slate-500">{error || "Failed to load settings"}</p>
                    <button
                        onClick={() => router.push(`/tournament/${tournamentId}/admin`)}
                        className="w-full btn-primary py-4 rounded-2xl"
                    >
                        Back to Admin Panel
                    </button>
                </div>
            </div>
        )
    }

    return (
        <div className="mobile-container pb-32">
            <header className="flex items-center gap-3 mb-8 pt-4">
                <button
                    onClick={() => router.push(`/tournament/${tournamentId}/admin`)}
                    className="p-3 -ml-2 text-slate-600 hover:bg-slate-100 rounded-full transition-colors active:scale-95"
                >
                    <ArrowLeft size={24} />
                </button>
                <div>
                    <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Advanced Settings</h1>
                    <p className="text-sm text-slate-500 font-medium">Tournament Rules & Economics</p>
                </div>
            </header>

            <form onSubmit={handleSubmit} className="space-y-6">
                <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-6">
                    <div className="space-y-2">
                        <label htmlFor="dailyLimit" className="block text-sm font-bold text-slate-700 ml-1">
                            Daily Transfer Limit (CR)
                        </label>
                        <input
                            id="dailyLimit"
                            type="number"
                            min="0"
                            max="1000000"
                            value={dailyLimit}
                            onChange={(e) => setDailyLimit(e.target.value)}
                            required
                            placeholder="e.g. 15000"
                            className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-500 font-semibold text-slate-900 transition-all"
                        />
                    </div>

                    <div className="space-y-2">
                        <label htmlFor="initialBalance" className="block text-sm font-bold text-slate-700 ml-1">
                            Initial Club Balance (CR)
                        </label>
                        <input
                            id="initialBalance"
                            type="number"
                            min="0"
                            max="10000000"
                            value={initialBalance}
                            onChange={(e) => setInitialBalance(e.target.value)}
                            required
                            placeholder="e.g. 20000"
                            className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-500 font-semibold text-slate-900 transition-all"
                        />
                        <p className="text-xs text-slate-400 ml-1 italic">Applied to new clubs only</p>
                    </div>

                    <div className="space-y-2">
                        <label htmlFor="maxSquad" className="block text-sm font-bold text-slate-700 ml-1">
                            Max Squad Size
                        </label>
                        <input
                            id="maxSquad"
                            type="number"
                            min="1"
                            max="50"
                            value={maxSquad}
                            onChange={(e) => setMaxSquad(e.target.value)}
                            required
                            placeholder="e.g. 25"
                            className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-500 font-semibold text-slate-900 transition-all"
                        />
                    </div>

                    <div className="pt-2">
                        <label className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl cursor-pointer active:scale-[0.98] transition-all">
                            <span className="text-sm font-bold text-slate-700">Allow Player Trading</span>
                            <div className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={allowTrading}
                                    onChange={(e) => setAllowTrading(e.target.checked)}
                                    className="sr-only peer"
                                />
                                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                            </div>
                        </label>
                    </div>
                </div>

                <div className="sticky bottom-24 left-0 right-0 px-4 py-2">
                    <button
                        type="submit"
                        disabled={submitting}
                        className={`w-full flex items-center justify-center gap-3 py-4 rounded-2xl font-bold shadow-lg transition-all active:scale-[0.98] ${
                            success 
                            ? "bg-green-500 text-white shadow-green-100" 
                            : "bg-blue-600 text-white shadow-blue-100 disabled:bg-slate-300 disabled:shadow-none"
                        }`}
                    >
                        {submitting ? (
                            <Loader2 size={20} className="animate-spin" />
                        ) : success ? (
                            <CheckCircle2 size={20} />
                        ) : (
                            <Save size={20} />
                        )}
                        {submitting ? "Saving..." : success ? "Settings Saved" : "Save Changes"}
                    </button>
                </div>
            </form>

            <BottomNav />
        </div>
    )
}
