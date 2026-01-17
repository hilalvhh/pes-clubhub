"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useApi } from "@/hooks/use-api"
import { useAuth } from "@/providers/auth-provider"
import { Skeleton } from "@/components/ui/skeleton"
import { Users, ArrowLeft, Trash2, Shield, Crown, Search, Mail, Calendar } from "lucide-react"

interface User {
    id: string
    username: string
    email: string
    displayName: string | null
    isOwner: boolean
    clubCount: number
    adminCount: number
    totalLeagues: number
    createdAt: string
}

export default function UserManagementPage() {
    const [users, setUsers] = useState<User[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const [searchQuery, setSearchQuery] = useState("")
    const router = useRouter()
    const api = useApi()
    const { user: currentUser } = useAuth()

    useEffect(() => {
        if (currentUser && !currentUser.isOwner) {
            router.push("/tournaments")
            return
        }

        const fetchUsers = async () => {
            try {
                const res = await api("/api/admin/users")
                if (res.ok) {
                    const data = await res.json()
                    setUsers(data.users || [])
                }
            } catch (error) {
                console.error("Failed to fetch users:", error)
            } finally {
                setIsLoading(false)
            }
        }

        fetchUsers()
    }, [api, currentUser, router])

    const handlePromoteToOwner = async (userId: string, username: string) => {
        if (!confirm(`Are you sure you want to promote "${username}" to Owner? Owners have full control over the entire system. This action cannot be easily undone.`)) {
            return
        }

        try {
            const res = await api(`/api/admin/users/${userId}/role`, {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ role: "owner" })
            })

            if (res.ok) {
                setUsers(prev => prev.map(u => u.id === userId ? { ...u, isOwner: true } : u))
                alert(`${username} has been promoted to Owner successfully.`)
            } else {
                const data = await res.json()
                alert(data.error || "Failed to promote user")
            }
        } catch (error) {
            alert("An error occurred while promoting the user")
        }
    }

    const handleDeleteUser = async (userId: string, username: string) => {
        if (!confirm(`Are you sure you want to delete user "${username}"? This will unassign them from all clubs and remove all their permissions. This action cannot be undone.`)) {
            return
        }

        try {
            const res = await api(`/api/admin/users/${userId}`, {
                method: "DELETE"
            })

            if (res.ok) {
                setUsers(prev => prev.filter(u => u.id !== userId))
            } else {
                const data = await res.json()
                alert(data.error || "Failed to delete user")
            }
        } catch (error) {
            alert("An error occurred while deleting the user")
        }
    }

    const filteredUsers = users.filter(u => 
        u.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (u.displayName?.toLowerCase().includes(searchQuery.toLowerCase()) || false)
    )

    if (isLoading) {
        return (
            <div className="mobile-container min-h-screen bg-slate-50">
                <div className="p-4 space-y-4">
                    <div className="flex items-center gap-4 mb-6">
                        <Skeleton className="h-10 w-10 rounded-full" />
                        <Skeleton className="h-8 w-48" />
                    </div>
                    {[...Array(5)].map((_, i) => (
                        <Skeleton key={i} className="h-32 w-full rounded-2xl" />
                    ))}
                </div>
            </div>
        )
    }

    return (
        <div className="mobile-container min-h-screen bg-slate-50 pb-24">
            <div className="p-4">
                <header className="flex items-center gap-4 mb-6">
                    <button
                        onClick={() => router.back()}
                        className="p-2 -ml-2 text-slate-600 hover:bg-white rounded-full transition-colors"
                    >
                        <ArrowLeft size={24} />
                    </button>
                    <div>
                        <h1 className="text-2xl font-bold text-slate-900">Manage Users</h1>
                        <p className="text-sm text-slate-500">
                            {users.length} total users in the system
                        </p>
                    </div>
                </header>

                <div className="relative mb-6">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                    <input
                        type="text"
                        placeholder="Search users..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-10 pr-4 py-3 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all shadow-sm"
                    />
                </div>

                <div className="space-y-4">
                    {filteredUsers.map((u) => (
                        <div key={u.id} className="p-4 bg-white border border-slate-100 rounded-2xl shadow-sm space-y-3">
                            <div className="flex items-start justify-between">
                                <div className="flex items-center gap-3">
                                    <div className={`w-12 h-12 rounded-xl flex items-center justify-center font-bold text-lg ${u.isOwner ? 'bg-purple-50 text-purple-600' : 'bg-blue-50 text-blue-600'}`}>
                                        {u.username.substring(0, 2).toUpperCase()}
                                    </div>
                                    <div>
                                        <h3 className="font-bold text-slate-900 flex items-center gap-2">
                                            {u.username}
                                            {u.isOwner && <Crown size={14} className="text-amber-500" />}
                                        </h3>
                                        <p className="text-xs text-slate-500 flex items-center gap-1">
                                            <Mail size={12} />
                                            {u.email}
                                        </p>
                                    </div>
                                </div>
                                    <div className="flex items-center gap-1">
                                        {!u.isOwner && (
                                            <button
                                                onClick={() => handlePromoteToOwner(u.id, u.username)}
                                                className="p-2 text-slate-300 hover:text-amber-500 hover:bg-amber-50 rounded-lg transition-colors"
                                                title="Promote to Owner"
                                            >
                                                <Crown size={20} />
                                            </button>
                                        )}
                                        {u.id !== currentUser?.userId && (
                                            <button
                                                onClick={() => handleDeleteUser(u.id, u.username)}
                                                className="p-2 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                                                title="Delete User"
                                            >
                                                <Trash2 size={20} />
                                            </button>
                                        )}
                                    </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div className="p-2 bg-slate-50 rounded-lg">
                                    <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider mb-0.5">Joined Leagues</p>
                                    <p className="font-bold text-slate-700">{u.totalLeagues}</p>
                                </div>
                                <div className="p-2 bg-slate-50 rounded-lg">
                                    <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider mb-0.5">Club Owner</p>
                                    <p className="font-bold text-slate-700">{u.clubCount}</p>
                                </div>
                            </div>

                            <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1">
                                <span className="flex items-center gap-1">
                                    <Calendar size={12} />
                                    Joined {new Date(u.createdAt).toLocaleDateString()}
                                </span>
                                {u.adminCount > 0 && (
                                    <span className="flex items-center gap-1 text-blue-500 font-bold uppercase tracking-tighter">
                                        <Shield size={12} />
                                        Admin in {u.adminCount} leagues
                                    </span>
                                )}
                            </div>
                        </div>
                    ))}

                    {filteredUsers.length === 0 && (
                        <div className="text-center py-12 text-slate-500">
                            No users found matching your search.
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}
