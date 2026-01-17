"use client"

import { useParams, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { useApi } from "@/hooks/use-api"
import { ArrowLeft, FileText, CheckCircle, XCircle, Clock } from "lucide-react"
import { BottomNav } from "@/components/bottom-nav"

interface AuditLog {
    id: string
    action: string
    command: string
    performed_by: {
        user_id: string
        username: string
    }
    target_id: string | null
    target_type: string | null
    tournament: {
        tournament_id: string
        tournament_name: string
    }
    status: string
    metadata: any
    created_at: string
}

interface LogsResponse {
    page: number
    limit: number
    total: number
    total_pages: number
    logs: AuditLog[]
}

export default function AuditLogsPage() {
    const params = useParams()
    const router = useRouter()
    const fetcher = useApi()

    const tournamentId = params.id as string

    const [logs, setLogs] = useState<AuditLog[]>([])
    const [pagination, setPagination] = useState<{ page: number; limit: number; total: number; total_pages: number } | null>(null)
    const [loading, setLoading] = useState(true)
    const [loadingMore, setLoadingMore] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [currentPage, setCurrentPage] = useState(1)

    useEffect(() => {
        loadLogs(1, true)
    }, [tournamentId])

    async function loadLogs(page: number, reset: boolean) {
        try {
            if (reset) {
                setLoading(true)
                setError(null)
            } else {
                setLoadingMore(true)
            }

            const response = await fetcher(
                `/api/admin/audit-logs?tournament_id=${tournamentId}&page=${page}&limit=20`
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

            const data: LogsResponse = await response.json()

            if (reset) {
                setLogs(data.logs || [])
            } else {
                setLogs(prev => [...prev, ...(data.logs || [])])
            }

            setPagination({
                page: data.page,
                limit: data.limit,
                total: data.total,
                total_pages: data.total_pages
            })
            setCurrentPage(page)
        } catch (err) {
            setError("Failed to load")
        } finally {
            setLoading(false)
            setLoadingMore(false)
        }
    }

    function getStatusIcon(status: string) {
        switch (status?.toUpperCase()) {
            case 'SUCCESS':
                return <CheckCircle size={16} className="text-emerald-500" />
            case 'FAILED':
                return <XCircle size={16} className="text-red-500" />
            default:
                return <Clock size={16} className="text-amber-500" />
        }
    }

    function formatActionType(action: string) {
        if (!action) return 'Unknown'
        return action.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
    }

    if (loading) {
        return (
            <div className="mobile-container pb-24">
                <div className="h-10 bg-slate-100 rounded-lg w-32 mb-6 animate-pulse" />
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
                    <h2 className="text-xl font-bold text-slate-900">Oops!</h2>
                    <p className="text-slate-500">{error}</p>
                    <button
                        onClick={() => router.push(`/tournament/${tournamentId}/admin`)}
                        className="btn-primary"
                    >
                        Back to Admin Panel
                    </button>
                </div>
                <BottomNav />
            </div>
        )
    }

    const hasMorePages = pagination && currentPage < pagination.total_pages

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
                    <h1 className="text-2xl font-bold text-slate-900">Audit Logs</h1>
                    <p className="text-sm text-slate-500">
                        {pagination?.total || 0} log{pagination?.total !== 1 ? 's' : ''}
                    </p>
                </div>
            </header>

            {logs.length === 0 && (
                <div className="card text-center py-8">
                    <p className="text-slate-500">No logs found</p>
                </div>
            )}

            <div className="space-y-3">
                {logs.map((log) => (
                    <div key={log.id} className="card">
                        <div className="flex items-start gap-3">
                            <div className="w-10 h-10 bg-slate-50 rounded-lg flex items-center justify-center flex-shrink-0">
                                <FileText size={20} className="text-slate-400" />
                            </div>
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-1">
                                    <p className="font-bold text-slate-900">{formatActionType(log.action)}</p>
                                    {getStatusIcon(log.status)}
                                </div>
                                {log.command && (
                                    <p className="text-xs font-mono text-slate-600 bg-slate-50 px-2 py-1 rounded mb-2 truncate">
                                        {log.command}
                                    </p>
                                )}
                                <p className="text-sm text-slate-500">
                                    By: {log.performed_by?.username || 'Unknown'}
                                </p>
                                <p className="text-xs text-slate-400 mt-1">
                                    {new Date(log.created_at).toLocaleString()}
                                </p>
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            {hasMorePages && (
                <div className="mt-6 text-center">
                    <button
                        onClick={() => loadLogs(currentPage + 1, false)}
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
