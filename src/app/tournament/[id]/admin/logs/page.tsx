"use client"

import { useParams, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { useApi } from "@/hooks/use-api"
import { ArrowLeft, FileText } from "lucide-react"
import { BottomNav } from "@/components/bottom-nav"

interface AuditLog {
    id: string
    action_type: string
    performed_by: string
    tournament_id: string
    tournament_name: string
    metadata: any
    created_at: string
}

interface LogsResponse {
    logs: AuditLog[]
    pagination: {
        page: number
        limit: number
        total: number
        total_pages: number
    }
}

export default function AuditLogsPage() {
    const params = useParams()
    const router = useRouter()
    const fetcher = useApi()

    const tournamentId = params.id as string

    const [logs, setLogs] = useState<AuditLog[]>([])
    const [pagination, setPagination] = useState<LogsResponse['pagination'] | null>(null)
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
                setLogs(data.logs)
            } else {
                setLogs(prev => [...prev, ...data.logs])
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
                                <p className="font-bold text-slate-900">{log.action_type}</p>
                                <p className="text-sm text-slate-500">By: {log.performed_by}</p>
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
