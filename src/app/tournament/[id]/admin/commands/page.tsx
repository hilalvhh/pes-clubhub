"use client"

import { useParams, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { useApi } from "@/hooks/use-api"
import { ArrowLeft, Terminal, Send } from "lucide-react"
import { BottomNav } from "@/components/bottom-nav"

interface CommandHistory {
    id: string
    command_text: string
    command_type: string
    executed_by: {
        user_id: string
        username: string
    }
    status: string
    executed_at: string
    metadata: any
}

interface HistoryResponse {
    commands: CommandHistory[]
    pagination: {
        page: number
        limit: number
        total: number
        total_pages: number
    }
}

export default function CommandExecutionPage() {
    const params = useParams()
    const router = useRouter()
    const fetcher = useApi()

    const tournamentId = params.id as string

    const [command, setCommand] = useState("")
    const [history, setHistory] = useState<CommandHistory[]>([])
    const [pagination, setPagination] = useState<HistoryResponse['pagination'] | null>(null)
    const [loading, setLoading] = useState(true)
    const [executing, setExecuting] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [currentPage, setCurrentPage] = useState(1)

    useEffect(() => {
        loadHistory(1, true)
    }, [tournamentId])

    async function loadHistory(page: number, reset: boolean) {
        try {
            if (reset) {
                setLoading(true)
                setError(null)
            }

            const response = await fetcher(
                `/api/commands/history?tournament_id=${tournamentId}&page=${page}&limit=20`
            )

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

            const data: HistoryResponse = await response.json()

            if (reset) {
                setHistory(data.commands)
            } else {
                setHistory(prev => [...prev, ...data.commands])
            }

            setPagination(data.pagination)
            setCurrentPage(page)
        } catch (err) {
            setError("Failed to load")
        } finally {
            setLoading(false)
        }
    }

    async function handleExecute(e: React.FormEvent) {
        e.preventDefault()

        if (!command.trim()) return

        try {
            setExecuting(true)

            const response = await fetcher("/api/commands/execute", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    tournament_id: tournamentId,
                    command: command.trim()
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

            if (response.ok) {
                setCommand("")
                loadHistory(1, true)
            }
        } catch (err) {
            setError("Failed to load")
        } finally {
            setExecuting(false)
        }
    }

    if (loading) {
        return (
            <div className="mobile-container pb-24">
                <div className="h-10 bg-slate-100 rounded-lg w-32 mb-6 animate-pulse" />
                <div className="h-32 bg-slate-100 rounded-2xl mb-6 animate-pulse" />
                <div className="space-y-3">
                    {[1, 2, 3].map((i) => (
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
                    <h1 className="text-2xl font-bold text-slate-900">Command Execution</h1>
                    <p className="text-sm text-slate-500">Execute admin commands</p>
                </div>
            </header>

            {/* Command Input */}
            <form onSubmit={handleExecute} className="card mb-6">
                <label htmlFor="command" className="block text-sm font-medium text-slate-700 mb-2">
                    Enter Command
                </label>
                <div className="flex gap-2">
                    <input
                        id="command"
                        type="text"
                        value={command}
                        onChange={(e) => setCommand(e.target.value)}
                        placeholder="/grantall 10000 'reason'"
                        className="flex-1 px-4 py-3 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm"
                    />
                    <button
                        type="submit"
                        disabled={executing || !command.trim()}
                        className="px-4 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400"
                    >
                        <Send size={18} />
                    </button>
                </div>
            </form>

            {/* Command Statistics */}
            <div className="grid grid-cols-2 gap-3 mb-6">
                <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm">
                    <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mb-1">Total Executed</p>
                    <p className="text-2xl font-bold text-slate-900">{pagination?.total || 0}</p>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm">
                    <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mb-1">Latest Command</p>
                    <p className="text-sm font-mono font-medium text-slate-700 truncate">
                        {history[0]?.command_text || 'None'}
                    </p>
                </div>
            </div>

            {/* Command History */}
            <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-bold text-slate-400 uppercase tracking-widest">History</h2>
                {pagination?.total && pagination.total > 0 && (
                    <span className="text-xs font-bold bg-slate-100 text-slate-500 px-2 py-1 rounded-full">
                        {pagination.total} total
                    </span>
                )}
            </div>

            {history.length === 0 && (
                <div className="card text-center py-8">
                    <p className="text-slate-500">No commands executed yet</p>
                </div>
            )}

            <div className="space-y-3">
                {history.map((cmd) => (
                    <div key={cmd.id} className="card">
                        <div className="flex items-start gap-3">
                            <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${cmd.status === 'SUCCESS' ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'
                                }`}>
                                <Terminal size={20} />
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="font-mono text-sm text-slate-900 mb-1">{cmd.command_text}</p>
                                <div className="flex items-center gap-3 text-xs">
                                    <span className={`px-2 py-1 rounded ${cmd.status === 'SUCCESS' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                                        }`}>
                                        {cmd.status}
                                    </span>
                                    <span className="text-slate-500">By: {cmd.executed_by?.username || 'Unknown'}</span>
                                    <span className="text-slate-400">{new Date(cmd.executed_at).toLocaleString()}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            {hasMorePages && (
                <div className="mt-6 text-center">
                    <button
                        onClick={() => loadHistory(currentPage + 1, false)}
                        className="btn-secondary"
                    >
                        Load More
                    </button>
                </div>
            )}

            <BottomNav />
        </div>
    )
}
