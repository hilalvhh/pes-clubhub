"use client"

import { useParams, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { useApi } from "@/hooks/use-api"
import { ArrowLeft, TrendingUp, ArrowUpRight, ArrowDownLeft, Gift } from "lucide-react"
import { BottomNav } from "@/components/bottom-nav"

interface Transaction {
    transaction_id: string
    type: string
    from_club: {
        club_id: string
        club_name: string
    } | null
    to_club: {
        club_id: string
        club_name: string
    } | null
    amount: number
    initiated_by: {
        user_id: string
        username: string
    }
    created_at: string
    metadata: any
}

interface TransactionsResponse {
    transactions: Transaction[]
    pagination: {
        page: number
        limit: number
        total: number
        total_pages: number
    }
}

export default function TransactionsPage() {
    const params = useParams()
    const router = useRouter()
    const fetcher = useApi()

    const tournamentId = params.id as string

    const [transactions, setTransactions] = useState<Transaction[]>([])
    const [pagination, setPagination] = useState<TransactionsResponse['pagination'] | null>(null)

    const [loading, setLoading] = useState(true)
    const [loadingMore, setLoadingMore] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const [currentPage, setCurrentPage] = useState(1)
    const [filterType, setFilterType] = useState<string>("")

    useEffect(() => {
        loadTransactions(1, true)
    }, [tournamentId, filterType])

    async function loadTransactions(page: number, reset: boolean) {
        try {
            if (reset) {
                setLoading(true)
                setError(null)
            } else {
                setLoadingMore(true)
            }

            const queryParams = new URLSearchParams({
                tournament_id: tournamentId,
                page: page.toString(),
                limit: '20'
            })
            if (filterType) queryParams.append('type', filterType)

            const response = await fetcher(
                `/api/money/transactions?${queryParams.toString()}`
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

            const data: TransactionsResponse = await response.json()

            if (reset) {
                setTransactions(data.transactions)
            } else {
                setTransactions(prev => [...prev, ...data.transactions])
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
            loadTransactions(currentPage + 1, false)
        }
    }

    function getTransactionIcon(type: string) {
        if (type === 'ADMIN_GRANT') return Gift
        return TrendingUp
    }

    function getTransactionLabel(tx: Transaction) {
        if (tx.type === 'USER_TRANSFER') return 'Money Transfer'
        if (tx.type === 'PLAYER_TRANSFER') return 'Player Transfer'
        if (tx.type === 'ADMIN_GRANT') return 'Admin Grant'
        return 'Transaction'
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
                        <TrendingUp size={32} />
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
                    <h1 className="text-2xl font-bold text-slate-900">Transactions</h1>
                    <p className="text-sm text-slate-500">
                        {pagination?.total || 0} transaction{pagination?.total !== 1 ? 's' : ''}
                    </p>
                </div>
            </header>

            {/* Filter Tabs */}
            <div className="flex gap-2 mb-6 overflow-x-auto pb-2 -mx-1 px-1 no-scrollbar">
                {[
                    { label: 'All', value: '' },
                    { label: 'Transfers', value: 'USER_TRANSFER' },
                    { label: 'Players', value: 'PLAYER_TRANSFER' },
                    { label: 'Grants', value: 'ADMIN_GRANT' }
                ].map((t) => (
                    <button
                        key={t.label}
                        onClick={() => setFilterType(t.value)}
                        className={`px-4 py-2 rounded-full text-xs font-bold transition-all whitespace-nowrap ${
                            filterType === t.value
                                ? "bg-slate-900 text-white shadow-lg shadow-slate-200"
                                : "bg-white text-slate-500 border border-slate-100"
                        }`}
                    >
                        {t.label}
                    </button>
                ))}
            </div>

            {/* Empty State */}
            {transactions.length === 0 && (
                <div className="text-center py-16 space-y-4">
                    <div className="inline-flex items-center justify-center w-20 h-20 bg-slate-100 text-slate-400 rounded-full mb-4">
                        <TrendingUp size={36} />
                    </div>
                    <h3 className="text-lg font-bold text-slate-900">No transactions yet</h3>
                    <p className="text-slate-500 max-w-xs mx-auto">
                        Transactions will appear here once money is transferred
                    </p>
                </div>
            )}

            {/* Transactions List */}
            {transactions.length > 0 && (
                <div className="space-y-3">
                    {transactions.map((tx) => {
                        const Icon = getTransactionIcon(tx.type)
                        const isGrant = tx.type === 'ADMIN_GRANT'

                        return (
                            <div key={tx.transaction_id} className="card">
                                <div className="flex items-start gap-4">
                                    <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 ${isGrant ? 'bg-purple-50 text-purple-600' : 'bg-blue-50 text-blue-600'
                                        }`}>
                                        <Icon size={18} />
                                    </div>

                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center justify-between mb-1">
                                            <p className="font-bold text-slate-900">
                                                {getTransactionLabel(tx)}
                                            </p>
                                            <p className="text-lg font-bold text-emerald-600">
                                                {tx.amount.toLocaleString()} CR
                                            </p>
                                        </div>

                                        <div className="flex items-center gap-2 text-sm text-slate-600 mb-2">
                                            <span className="truncate">
                                                {tx.from_club?.club_name || 'System'}
                                            </span>
                                            <ArrowUpRight size={14} className="flex-shrink-0 text-slate-400" />
                                            <span className="truncate">
                                                {tx.to_club?.club_name || 'System'}
                                            </span>
                                        </div>

                                        <div className="flex items-center gap-3 text-xs text-slate-400">
                                            <span>by {tx.initiated_by?.username || 'Unknown'}</span>
                                            <span>•</span>
                                            <span>{new Date(tx.created_at).toLocaleDateString()}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )
                    })}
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
