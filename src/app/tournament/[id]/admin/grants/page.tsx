"use client"

import { useParams, useRouter, useSearchParams } from "next/navigation"
import { useEffect, useState, Suspense } from "react"
import { useApi } from "@/hooks/use-api"
import { ArrowLeft, Banknote, Loader2, Plus, Minus } from "lucide-react"
import { toast } from "sonner"
import { BottomNav } from "@/components/bottom-nav"

interface Club {
    club_id: string
    club_name: string
    club_number: number
    balance?: number
}

function MoneyAdminForm() {
    const params = useParams()
    const router = useRouter()
    const searchParams = useSearchParams()
    const fetcher = useApi()

    const tournamentId = params.id as string
    const initialClubId = searchParams.get("clubId") || ""
    const initialMode = searchParams.get("mode") === "fine" ? "fine" : "grant"

    const [clubs, setClubs] = useState<Club[]>([])
    const [loading, setLoading] = useState(true)
    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const [mode, setMode] = useState<"grant" | "fine">(initialMode)
    const [selectedClubId, setSelectedClubId] = useState(initialClubId)
    const [amount, setAmount] = useState("")
    const [reason, setReason] = useState("")

    useEffect(() => {
        if (!tournamentId) return
        loadClubs()
    }, [tournamentId])

    useEffect(() => {
        if (initialClubId) {
            setSelectedClubId(initialClubId)
        }
    }, [initialClubId])

    async function loadClubs() {
        try {
            setLoading(true)
            setError(null)

            const response = await fetcher(`/api/clubs?tournament_id=${tournamentId}&limit=50`)

            if (response.status === 401) {
                router.push("/login")
                return
            }

            if (response.status === 403) {
                setError("Access denied")
                return
            }

            if (!response.ok) {
                setError("Failed to load")
                return
            }

            const data = await response.json()
            setClubs(data.clubs || [])
        } catch (err) {
            setError("Failed to load")
        } finally {
            setLoading(false)
        }
    }

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault()
        if (!selectedClubId || !amount || reason.length < 3 || submitting) return

        try {
            setSubmitting(true)
            const endpoint = mode === "grant" ? "/api/money/admin-grant" : "/api/money/admin-fine"
            const response = await fetcher(endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    club_id: selectedClubId,
                    amount: parseFloat(amount),
                    reason
                })
            })

            if (response.ok) {
                toast.success(mode === "grant" ? "Money granted successfully" : "Fine issued successfully")
                router.push(`/tournament/${tournamentId}/admin`)
            } else {
                const data = await response.json()
                toast.error(data.error || "Operation failed")
            }
        } catch (err) {
        } finally {
            setSubmitting(false)
        }
    }

    const selectedClub = clubs.find(c => c.club_id === selectedClubId)

    if (loading) {
        return (
            <div className="mobile-container pb-24">
                <div className="flex items-center gap-3 mb-6 animate-pulse">
                    <div className="w-8 h-8 bg-slate-100 rounded-full" />
                    <div className="h-8 bg-slate-100 rounded-lg w-48" />
                </div>
                <div className="space-y-6">
                    <div className="h-64 bg-slate-100 rounded-2xl animate-pulse" />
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
                    <h1 className="text-2xl font-bold text-slate-900">Financial Management</h1>
                    <p className="text-sm text-slate-500">Grant or fine clubs</p>
                </div>
            </header>

            <div className="flex gap-2 mb-6 p-1 bg-slate-100 rounded-xl">
                <button
                    onClick={() => setMode("grant")}
                    className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-lg font-bold transition-all ${
                        mode === "grant"
                            ? "bg-white text-emerald-600 shadow-sm"
                            : "text-slate-500"
                    }`}
                >
                    <Plus size={18} />
                    Grant
                </button>
                <button
                    onClick={() => setMode("fine")}
                    className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-lg font-bold transition-all ${
                        mode === "fine"
                            ? "bg-white text-red-600 shadow-sm"
                            : "text-slate-500"
                    }`}
                >
                    <Minus size={18} />
                    Fine
                </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
                <div className="card space-y-4">
                    <div>
                        <label className="block text-sm font-bold text-slate-900 mb-2">
                            Select Club
                        </label>
                        <select
                            value={selectedClubId}
                            onChange={(e) => setSelectedClubId(e.target.value)}
                            required
                            className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-base"
                        >
                            <option value="">Choose a club...</option>
                            {clubs.map((club) => (
                                <option key={club.club_id} value={club.club_id}>
                                    {club.club_name} (#{club.club_number})
                                </option>
                            ))}
                        </select>
                    </div>

                    {selectedClub && selectedClub.balance !== undefined && (
                        <div className="p-3 bg-slate-50 rounded-xl">
                            <p className="text-xs font-bold text-slate-400 uppercase mb-1">Current Balance</p>
                            <p className="text-lg font-bold text-slate-900">{selectedClub.balance.toLocaleString()}</p>
                        </div>
                    )}

                    <div>
                        <label className="block text-sm font-bold text-slate-900 mb-2">
                            Amount
                        </label>
                        <div className="relative">
                            <div className={`absolute left-4 top-1/2 -translate-y-1/2 ${mode === "grant" ? "text-emerald-500" : "text-red-500"}`}>
                                <Banknote size={20} />
                            </div>
                            <input
                                type="number"
                                value={amount}
                                onChange={(e) => setAmount(e.target.value)}
                                placeholder="0.00"
                                required
                                min="0.01"
                                step="0.01"
                                className="w-full pl-12 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-base"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-bold text-slate-900 mb-2">
                            Reason
                        </label>
                        <textarea
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            placeholder={mode === "grant" 
                                ? "e.g. Tournament Prize, Correction" 
                                : "e.g. Rule violation, Late submission"}
                            required
                            minLength={3}
                            rows={3}
                            className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-base resize-none"
                        />
                        <p className="text-xs text-slate-500 mt-1">
                            {mode === "fine" && "This reason will be shown to the club owner in their alerts."}
                        </p>
                    </div>
                </div>

                <button
                    type="submit"
                    disabled={submitting || !selectedClubId || !amount || reason.length < 3}
                    className={`w-full h-14 text-lg font-bold flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg rounded-2xl transition-all active:scale-[0.98] ${
                        mode === "grant"
                            ? "bg-emerald-600 text-white shadow-emerald-100"
                            : "bg-red-600 text-white shadow-red-100"
                    }`}
                >
                    {submitting ? (
                        <>
                            <Loader2 className="animate-spin" size={20} />
                            {mode === "grant" ? "Granting..." : "Issuing Fine..."}
                        </>
                    ) : (
                        mode === "grant" ? "Confirm Grant" : "Issue Fine"
                    )}
                </button>
            </form>
        </div>
    )
}

export default function MoneyAdminPage() {
    return (
        <Suspense fallback={
            <div className="mobile-container pb-24">
                <div className="flex items-center gap-3 mb-6 animate-pulse">
                    <div className="w-8 h-8 bg-slate-100 rounded-full" />
                    <div className="h-8 bg-slate-100 rounded-lg w-48" />
                </div>
            </div>
        }>
            <MoneyAdminForm />
            <BottomNav />
        </Suspense>
    )
}
