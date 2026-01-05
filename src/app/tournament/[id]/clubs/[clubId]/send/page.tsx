"use client"

import { useParams, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { useApi } from "@/hooks/use-api"
import { ArrowLeft, Send } from "lucide-react"
import { BottomNav } from "@/components/bottom-nav"

interface Club {
    club_id: string
    club_name: string
    club_number: number
    balance?: number
}

export default function SendMoneyPage() {
    const params = useParams()
    const router = useRouter()
    const fetcher = useApi()

    const tournamentId = params.id as string
    const clubId = params.clubId as string

    const [fromClub, setFromClub] = useState<Club | null>(null)
    const [clubs, setClubs] = useState<Club[]>([])
    const [selectedToClubId, setSelectedToClubId] = useState("")
    const [amount, setAmount] = useState("")

    const [loading, setLoading] = useState(true)
    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        loadData()
    }, [clubId, tournamentId])

    async function loadData() {
        try {
            setLoading(true)
            setError(null)

            const [clubRes, clubsRes] = await Promise.all([
                fetcher(`/api/clubs/${clubId}`),
                fetcher(`/api/clubs?tournament_id=${tournamentId}&limit=50`)
            ])

            if (clubRes.status === 401 || clubsRes.status === 401) {
                router.push("/login")
                return
            }

            if (clubRes.status === 403) {
                setError("Access denied")
                return
            }

            if (clubRes.status === 404) {
                setError("Not found")
                return
            }

            if (!clubRes.ok || !clubsRes.ok) {
                setError("Failed to load")
                return
            }

            const clubData = await clubRes.json()
            const clubsData = await clubsRes.json()

            setFromClub(clubData)
            setClubs((clubsData.clubs || []).filter((c: Club) => c.club_id !== clubId))
        } catch (err) {
            setError("Failed to load")
        } finally {
            setLoading(false)
        }
    }

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault()

        if (!selectedToClubId || !amount) {
            return
        }

        const amountNum = parseFloat(amount)
        if (isNaN(amountNum) || amountNum <= 0) {
            return
        }

        try {
            setSubmitting(true)

            const response = await fetcher("/api/money/send", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    from_club_id: clubId,
                    to_club_id: selectedToClubId,
                    amount: amountNum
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

            if (response.status === 404) {
                setError("Not found")
                return
            }

            if (response.status === 409) {
                setError("Conflict")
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

            router.push(`/tournament/${tournamentId}/clubs/${clubId}`)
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
                    <div className="h-32 bg-slate-100 rounded-2xl animate-pulse" />
                    <div className="h-32 bg-slate-100 rounded-2xl animate-pulse" />
                </div>
            </div>
        )
    }

    if (error || !fromClub) {
        return (
            <div className="mobile-container justify-center">
                <div className="text-center space-y-4">
                    <h2 className="text-xl font-bold text-slate-900">Oops!</h2>
                    <p className="text-slate-500">{error || "Failed to load"}</p>
                    <button
                        onClick={() => router.push(`/tournament/${tournamentId}/clubs/${clubId}`)}
                        className="btn-primary"
                    >
                        Back to Club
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
                    onClick={() => router.push(`/tournament/${tournamentId}/clubs/${clubId}`)}
                    className="p-2 -ml-2 text-slate-600 hover:bg-white rounded-full transition-colors"
                >
                    <ArrowLeft size={24} />
                </button>
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Send Money</h1>
                    <p className="text-sm text-slate-500">Transfer funds to another club</p>
                </div>
            </header>

            <form onSubmit={handleSubmit} className="space-y-6">
                {/* From Club (Read-only) */}
                <div className="card">
                    <label className="block text-sm font-medium text-slate-700 mb-2">
                        From Club
                    </label>
                    <div className="p-4 bg-slate-50 rounded-lg">
                        <p className="font-bold text-slate-900">{fromClub.club_name}</p>
                        <p className="text-sm text-slate-500">Club #{fromClub.club_number}</p>
                        {fromClub.balance !== undefined && (
                            <p className="text-xs font-bold text-emerald-600 mt-2">
                                Balance: {fromClub.balance.toLocaleString()} CR
                            </p>
                        )}
                    </div>
                </div>

                {/* To Club */}
                <div className="card">
                    <label htmlFor="toClub" className="block text-sm font-medium text-slate-700 mb-2">
                        To Club
                    </label>
                    <select
                        id="toClub"
                        value={selectedToClubId}
                        onChange={(e) => setSelectedToClubId(e.target.value)}
                        required
                        className="w-full px-4 py-3 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                        <option value="">Select a club</option>
                        {clubs.map(club => (
                            <option key={club.club_id} value={club.club_id}>
                                {club.club_name} (#{club.club_number})
                            </option>
                        ))}
                    </select>
                </div>

                {/* Amount */}
                <div className="card">
                    <label htmlFor="amount" className="block text-sm font-medium text-slate-700 mb-2">
                        Amount (CR)
                    </label>
                    <input
                        id="amount"
                        type="number"
                        min="1"
                        step="1"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        required
                        placeholder="Enter amount"
                        className="w-full px-4 py-3 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                </div>

                {/* Submit */}
                <button
                    type="submit"
                    disabled={submitting || !selectedToClubId || !amount}
                    className="btn-primary w-full flex items-center justify-center gap-2 py-4"
                >
                    <Send size={18} />
                    {submitting ? "Sending..." : "Send Money"}
                </button>
            </form>

            <BottomNav />
        </div>
    )
}
