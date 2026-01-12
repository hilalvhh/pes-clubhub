"use client"

import { useParams, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { useApi } from "@/hooks/use-api"
import { ArrowLeft, UserX, UserCheck, Shield, ShieldOff } from "lucide-react"
import { BottomNav } from "@/components/bottom-nav"

interface User {
    user_id: string
    username: string
    email: string
    status: string
    roles: string[]
    clubs: Array<{
        tournament_id: string
        tournament_name: string
        club_id: string
        club_name: string
    }>
}

interface UsersResponse {
    users: User[]
    pagination: {
        page: number
        limit: number
        total: number
        total_pages: number
    }
}

export default function UserManagementPage() {
    const params = useParams()
    const router = useRouter()
    const fetcher = useApi()

    const tournamentId = params.id as string

    const [users, setUsers] = useState<User[]>([])
    const [pagination, setPagination] = useState<UsersResponse['pagination'] | null>(null)
    const [loading, setLoading] = useState(true)
    const [loadingMore, setLoadingMore] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [currentPage, setCurrentPage] = useState(1)

    useEffect(() => {
        loadUsers(1, true)
    }, [tournamentId])

    async function loadUsers(page: number, reset: boolean) {
        try {
            if (reset) {
                setLoading(true)
                setError(null)
            } else {
                setLoadingMore(true)
            }

            const response = await fetcher(
                `/api/admin/users?tournament_id=${tournamentId}&page=${page}&limit=20`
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

            const data: UsersResponse = await response.json()

            if (reset) {
                setUsers(data.users)
            } else {
                setUsers(prev => [...prev, ...data.users])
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

    async function handleStatusChange(userId: string, newStatus: string) {
        try {
            const response = await fetcher(`/api/admin/users/${userId}/status`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status: newStatus })
            })

            if (response.ok) {
                loadUsers(1, true)
            }
        } catch (err) {
            // Silent fail
        }
    }

    async function handleRoleChange(userId: string, newRole: string) {
        try {
            const response = await fetcher(`/api/admin/users/${userId}/role`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ tournament_id: tournamentId, role: newRole })
            })

            if (response.ok) {
                loadUsers(1, true)
            }
        } catch (err) {
            // Silent fail
        }
    }

    if (loading) {
        return (
            <div className="mobile-container pb-24">
                <div className="h-10 bg-slate-100 rounded-lg w-32 mb-6 animate-pulse" />
                <div className="space-y-3">
                    {[1, 2, 3, 4, 5].map((i) => (
                        <div key={i} className="h-32 bg-slate-100 rounded-2xl animate-pulse" />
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
                    <h1 className="text-2xl font-bold text-slate-900">User Management</h1>
                    <p className="text-sm text-slate-500">
                        {pagination?.total || 0} user{pagination?.total !== 1 ? 's' : ''}
                    </p>
                </div>
            </header>

            {users.length === 0 && (
                <div className="card text-center py-8">
                    <p className="text-slate-500">No users found</p>
                </div>
            )}

            <div className="space-y-3">
                {users.map((user) => (
                    <div key={user.user_id} className="card">
                        <div className="flex items-start justify-between mb-3">
                            <div className="flex-1 min-w-0">
                                <h3 className="font-bold text-slate-900 truncate">{user.username}</h3>
                                <p className="text-sm text-slate-500 truncate">{user.email}</p>
                                <div className="flex items-center gap-2 mt-1">
                                    <span className={`text-xs px-2 py-1 rounded ${user.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                                        }`}>
                                        {user.status}
                                    </span>
                                    {user.roles?.includes('admin') && (
                                        <span className="text-xs px-2 py-1 rounded bg-blue-50 text-blue-700">
                                            Admin
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="flex gap-2">
                            {user.status === 'ACTIVE' ? (
                                <button
                                    onClick={() => handleStatusChange(user.user_id, 'BANNED')}
                                    className="flex-1 px-3 py-2 text-sm bg-red-50 text-red-600 rounded-lg hover:bg-red-100 flex items-center justify-center gap-2"
                                >
                                    <UserX size={16} />
                                    Ban
                                </button>
                            ) : (
                                <button
                                    onClick={() => handleStatusChange(user.user_id, 'ACTIVE')}
                                    className="flex-1 px-3 py-2 text-sm bg-emerald-50 text-emerald-600 rounded-lg hover:bg-emerald-100 flex items-center justify-center gap-2"
                                >
                                    <UserCheck size={16} />
                                    Unban
                                </button>
                            )}

                            {user.roles?.includes('admin') ? (
                                <button
                                    onClick={() => handleRoleChange(user.user_id, 'user')}
                                    className="flex-1 px-3 py-2 text-sm bg-slate-100 text-slate-600 rounded-lg hover:bg-slate-200 flex items-center justify-center gap-2"
                                >
                                    <ShieldOff size={16} />
                                    Demote
                                </button>
                            ) : (
                                <button
                                    onClick={() => handleRoleChange(user.user_id, 'admin')}
                                    className="flex-1 px-3 py-2 text-sm bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 flex items-center justify-center gap-2"
                                >
                                    <Shield size={16} />
                                    Promote
                                </button>
                            )}
                        </div>
                    </div>
                ))}
            </div>

            {hasMorePages && (
                <div className="mt-6 text-center">
                    <button
                        onClick={() => loadUsers(currentPage + 1, false)}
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
