"use client"

import { useParams, useRouter, usePathname } from "next/navigation"
import { useEffect, useState } from "react"
import { useApi } from "@/hooks/use-api"
import {
    Users,
    UserCircle,
    Trophy,
    Bell,
    Menu,
    X,
    Home,
    Settings,
    LogOut,
    ChevronRight,
    TrendingUp,
    Wallet,
    Activity,
    ArrowLeft
} from "lucide-react"
import Link from "next/link"
import { useAuth } from "@/providers/auth-provider"
import { BottomNav } from "@/components/bottom-nav"

interface Tournament {
    tournament_id: string
    tournament_name: string
    club_count: number
    created_at: string
}

interface TournamentAnalytics {
    tournament_id: string
    tournament_name: string
    total_clubs: number
    total_players: number
    total_money_in_circulation: number
    total_transactions: number
    total_admin_grants: number
    active_users: number
    top_club_by_balance?: {
        club_id: string
        club_name: string
        balance: number
    }
    top_club_by_squad_value?: {
        club_id: string
        club_name: string
        squad_value: number
    }
}

export default function TournamentDashboard() {
    const params = useParams()
    const router = useRouter()
    const pathname = usePathname()
    const fetcher = useApi()
    const { logout } = useAuth()

    const tournamentId = params.id as string

    const [tournament, setTournament] = useState<Tournament | null>(null)
    const [analytics, setAnalytics] = useState<TournamentAnalytics | null>(null)
    const [userClub, setUserClub] = useState<any>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [isDrawerOpen, setIsDrawerOpen] = useState(false)

    useEffect(() => {
        async function loadData() {
            try {
                setLoading(true)
                setError(null)

                const [tournamentRes, analyticsRes, userRes] = await Promise.all([
                    fetcher(`/api/tournaments/${tournamentId}`),
                    fetcher(`/api/analytics/tournaments/${tournamentId}`),
                    fetcher(`/api/analytics/users/me/finance?tournament_id=${tournamentId}`)
                ])

                if (tournamentRes.status === 401) {
                    router.push("/login")
                    return
                }

                if (tournamentRes.status === 403) {
                    setError("Access denied")
                    return
                }

                if (tournamentRes.status === 404) {
                    setError("Not found")
                    return
                }

                if (!tournamentRes.ok || !analyticsRes.ok) {
                    setError("Failed to load")
                    return
                }

                const tournamentData = await tournamentRes.json()
                const analyticsData = await analyticsRes.json()
                const userData = userRes.ok ? await userRes.json() : null

                setTournament(tournamentData)
                setAnalytics(analyticsData)
                setUserClub(userData?.club || null)
            } catch (err) {
                setError("Failed to load")
            } finally {
                setLoading(false)
            }
        }

        if (tournamentId) {
            loadData()
        }
    }, [tournamentId, fetcher, router])

    const handleLogout = async () => {
        await logout()
    }

    if (loading) {
        return (
            <div className="mobile-container pb-24">
                <div className="flex items-center gap-4 mb-8">
                    <div className="h-10 w-10 bg-slate-100 rounded-full animate-pulse" />
                    <div className="h-8 bg-slate-100 rounded-lg w-48 animate-pulse" />
                </div>
                <div className="stats-grid mb-6">
                    {[1, 2, 3, 4].map((i) => (
                        <div key={i} className="h-24 bg-slate-100 rounded-2xl animate-pulse" />
                    ))}
                </div>
                <div className="space-y-4">
                    {[1, 2].map((i) => (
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
                    <div className="inline-flex items-center justify-center w-16 h-16 bg-red-50 text-red-500 rounded-full mb-2">
                        <X size={32} />
                    </div>
                    <h2 className="text-xl font-bold text-slate-900">Oops!</h2>
                    <p className="text-slate-500">{error}</p>
                    <button
                        onClick={() => router.push("/tournaments")}
                        className="btn-primary"
                    >
                        Back to Tournaments
                    </button>
                </div>
            </div>
        )
    }

    if (!tournament || !analytics) return null

    const navItems = [
        { label: "Clubs", icon: Users, href: `/tournament/${tournamentId}/clubs` },
        { label: "Players", icon: UserCircle, href: `/tournament/${tournamentId}/players` },
        { label: "Leaderboards", icon: Trophy, href: `/tournament/${tournamentId}/leaderboards` },
        { label: "Alerts", icon: Bell, href: `/tournament/${tournamentId}/notifications` },
    ]

    const drawerItems = [
        { label: "Tournament Home", icon: Home, href: `/tournament/${tournamentId}` },
        { label: "Admin Panel", icon: Shield, href: `/tournament/${tournamentId}/admin` },
        { label: "Settings", icon: Settings, href: `/tournament/${tournamentId}/settings` },
    ]

    function Shield({ size }: { size: number }) {
        return <Users size={size} className="text-slate-600" />
    }

    return (
        <div className="flex flex-col min-h-screen bg-slate-50">
            {/* Drawer Overlay */}
            {isDrawerOpen && (
                <div
                    className="fixed inset-0 bg-black/40 z-50 transition-opacity"
                    onClick={() => setIsDrawerOpen(false)}
                />
            )}

            {/* Side Drawer */}
            <div className={`fixed top-0 left-0 bottom-0 w-72 bg-white z-50 transform transition-transform duration-300 ease-in-out shadow-2xl ${isDrawerOpen ? 'translate-x-0' : '-translate-x-full'}`}>
                <div className="p-6 h-full flex flex-col">
                    <div className="flex items-center justify-between mb-8">
                        <span className="font-bold text-xl text-blue-600">ClubHub</span>
                        <button onClick={() => setIsDrawerOpen(false)} className="p-2 hover:bg-slate-50 rounded-lg">
                            <X size={20} />
                        </button>
                    </div>

                    <div className="flex-1 space-y-1">
                        {drawerItems.map((item) => (
                            <Link
                                key={item.label}
                                href={item.href}
                                className="flex items-center gap-4 px-4 py-3 text-slate-700 hover:bg-blue-50 hover:text-blue-600 rounded-xl transition-colors font-medium"
                                onClick={() => setIsDrawerOpen(false)}
                            >
                                <item.icon size={20} />
                                {item.label}
                            </Link>
                        ))}
                    </div>

                    <button
                        onClick={handleLogout}
                        className="flex items-center gap-4 px-4 py-3 text-red-600 hover:bg-red-50 rounded-xl transition-colors font-medium mt-auto"
                    >
                        <LogOut size={20} />
                        Logout
                    </button>
                </div>
            </div>

            {/* Main Content */}
            <div className="mobile-container !bg-transparent pb-32">
                {/* Header */}
                <header className="flex items-center justify-between mb-8 pt-2">
                    <div className="flex items-center gap-3">
                        <button
                            onClick={() => router.push("/tournaments")}
                            className="p-2 -ml-2 text-slate-600 hover:bg-white rounded-full transition-colors"
                        >
                            <ArrowLeft size={24} />
                        </button>
                        <div>
                            <h1 className="text-xl font-bold text-slate-900 leading-tight">
                                {tournament.tournament_name}
                            </h1>
                            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                                Tournament Dashboard
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={() => setIsDrawerOpen(true)}
                        className="w-10 h-10 flex items-center justify-center bg-white border border-slate-200 rounded-xl shadow-sm active:scale-95 transition-transform"
                    >
                        <Menu size={20} className="text-slate-700" />
                    </button>
                </header>

                {/* Quick Stats */}
                <section className="stats-grid mb-6">
                    <div className="card flex flex-col justify-between">
                        <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center text-blue-600 mb-2">
                            <Users size={16} />
                        </div>
                        <div>
                            <p className="text-2xl font-bold text-slate-900">{analytics.total_clubs}</p>
                            <p className="text-[10px] font-bold text-slate-400 uppercase">Clubs</p>
                        </div>
                    </div>

                    <div className="card flex flex-col justify-between">
                        <div className="w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center text-emerald-600 mb-2">
                            <UserCircle size={16} />
                        </div>
                        <div>
                            <p className="text-2xl font-bold text-slate-900">{analytics.total_players}</p>
                            <p className="text-[10px] font-bold text-slate-400 uppercase">Players</p>
                        </div>
                    </div>

                    <div className="card flex flex-col justify-between">
                        <div className="w-8 h-8 rounded-lg bg-amber-100 flex items-center justify-center text-amber-600 mb-2">
                            <Wallet size={16} />
                        </div>
                        <div>
                            <p className="text-xl font-bold text-slate-900 tracking-tight">
                                {analytics.total_money_in_circulation.toLocaleString()}
                            </p>
                            <p className="text-[10px] font-bold text-slate-400 uppercase whitespace-nowrap">Money</p>
                        </div>
                    </div>

                    <div className="card flex flex-col justify-between">
                        <div className="w-8 h-8 rounded-lg bg-purple-100 flex items-center justify-center text-purple-600 mb-2">
                            <Activity size={16} />
                        </div>
                        <div>
                            <p className="text-2xl font-bold text-slate-900">{analytics.active_users}</p>
                            <p className="text-[10px] font-bold text-slate-400 uppercase">Active</p>
                        </div>
                    </div>
                </section>

                {/* Your Club Quick Link */}
                {userClub && (
                    <section className="mb-6">
                        <h2 className="text-sm font-bold text-slate-400 uppercase tracking-widest px-1 mb-3">Your Management</h2>
                        <Link
                            href={`/tournament/${tournamentId}/clubs/${userClub.club_id}`}
                            className="card flex items-center justify-between bg-blue-600 text-white border-none shadow-lg shadow-blue-100 active:scale-[0.98] transition-all"
                        >
                            <div className="flex items-center gap-4">
                                <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center text-white font-bold">
                                    {userClub.club_number}
                                </div>
                                <div>
                                    <p className="text-[10px] font-bold text-blue-100 uppercase">Your Club</p>
                                    <p className="font-bold text-lg">{userClub.club_name}</p>
                                    <p className="text-xs text-blue-100">Manage squad & finances</p>
                                </div>
                            </div>
                            <ChevronRight size={20} className="text-blue-200" />
                        </Link>
                    </section>
                )}

                {/* Leaderboard Snippets */}
                <section className="space-y-4">
                    <h2 className="text-sm font-bold text-slate-400 uppercase tracking-widest px-1">Highlights</h2>

                    {analytics.top_club_by_balance && (
                        <div className="card flex items-center justify-between group active:bg-slate-50 transition-colors">
                            <div className="flex items-center gap-4">
                                <div className="w-12 h-12 bg-amber-50 rounded-xl flex items-center justify-center text-amber-600 font-bold">
                                    <Trophy size={20} />
                                </div>
                                <div>
                                    <p className="text-xs font-bold text-amber-600 uppercase">Richest Club</p>
                                    <p className="font-bold text-slate-900">{analytics.top_club_by_balance.club_name}</p>
                                    <p className="text-sm text-slate-500">{analytics.top_club_by_balance.balance.toLocaleString()} CR</p>
                                </div>
                            </div>
                            <ChevronRight size={18} className="text-slate-300" />
                        </div>
                    )}

                    {analytics.top_club_by_squad_value && (
                        <div className="card flex items-center justify-between group active:bg-slate-50 transition-colors">
                            <div className="flex items-center gap-4">
                                <div className="w-12 h-12 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600 font-bold">
                                    <TrendingUp size={20} />
                                </div>
                                <div>
                                    <p className="text-xs font-bold text-blue-600 uppercase">Top Squad Value</p>
                                    <p className="font-bold text-slate-900">{analytics.top_club_by_squad_value.club_name}</p>
                                    <p className="text-sm text-slate-500">{analytics.top_club_by_squad_value.squad_value.toLocaleString()} CR</p>
                                </div>
                            </div>
                            <ChevronRight size={18} className="text-slate-300" />
                        </div>
                    )}
                </section>
            </div>

            <BottomNav />
        </div>
    )
}
