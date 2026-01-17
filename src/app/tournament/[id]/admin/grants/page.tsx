"use client"

import { useParams, useRouter, useSearchParams } from "next/navigation"
import { useEffect, useState, Suspense } from "react"
import { useApi } from "@/hooks/use-api"
import { ArrowLeft, Banknote, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { BottomNav } from "@/components/bottom-nav"

interface Club {
    club_id: string
    club_name: string
    club_number: number
}

function MoneyAdminGrantForm() {
    const params = useParams()
    const router = useRouter()
    const searchParams = useSearchParams()
    const fetcher = useApi()

    const tournamentId = params.id as string
    const initialClubId = searchParams.get("clubId") || ""

    const [clubs, setClubs] = useState<Club[]>([])
    const [loading, setLoading] = useState(true)
    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState<string | null>(null)

    // Form state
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
            const response = await fetcher("/api/money/admin-grant", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    club_id: selectedClubId,
                    amount: parseFloat(amount),
                    reason
                })
            })

            if (response.ok) {
                toast.success("Money granted successfully")
                router.push(`/tournament/${tournamentId}/admin`)
            }
        } catch (err) {
            // Generic error handled by useApi
        } finally {
            setSubmitting(false)
        }
    }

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
            {/* Header */}
            <header className="flex items-center gap-3 mb-6">
                <button
                    onClick={() => router.push(`/tournament/${tournamentId}/admin`)}
                    className="p-2 -ml-2 text-slate-600 hover:bg-white rounded-full transition-colors"
                >
                    <ArrowLeft size={24} />
                </button>
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Financial Grants</h1>
                    <p className="text-sm text-slate-500">Inject money into clubs</p>
                </div>
            </header>

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-6">
                <div className="card space-y-4">
                    {/* Club Selector */}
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

                    {/* Amount Input */}
                    <div>
                        <label className="block text-sm font-bold text-slate-900 mb-2">
                            Amount
                        </label>
                        <div className="relative">
                            <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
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

                    {/* Reason Textarea */}
                    <div>
                        <label className="block text-sm font-bold text-slate-900 mb-2">
                            Reason
                        </label>
                        <textarea
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            placeholder="e.g. Tournament Prize, Correction"
                            required
                            minLength={3}
                            rows={3}
                            className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-base resize-none"
                        />
                    </div>
                </div>

                {/* Submit Button */}
                <button
                    type="submit"
                    disabled={submitting || !selectedClubId || !amount || reason.length < 3}
                    className="w-full btn-primary h-14 text-lg font-bold flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-blue-100"
                >
                    {submitting ? (
                        <>
                            <Loader2 className="animate-spin" size={20} />
                            Granting...
                        </>
                    ) : (
                        "Confirm Grant"
                    )}
                </button>
            </form>
        </div>
    )
}

export default function MoneyAdminGrantPage() {
    return (
        <Suspense fallback={
            <div className="mobile-container pb-24">
                <div className="flex items-center gap-3 mb-6 animate-pulse">
                    <div className="w-8 h-8 bg-slate-100 rounded-full" />
                    <div className="h-8 bg-slate-100 rounded-lg w-48" />
                </div>
            </div>
        }>
            <MoneyAdminGrantForm />
            <BottomNav />
        </Suspense>
    )
}
