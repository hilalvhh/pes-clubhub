"use client"

import { useParams, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { useApi } from "@/hooks/use-api"
import {
    Users,
    UserCircle,
    Trophy,
    Menu,
    X,
    Home,
    Settings,
    LogOut,
    ChevronRight,
    Wallet,
    ArrowLeft,
    Shield,
    Receipt,
    BarChart3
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

interface UserClub {
    club_id: string
    club_name: string
    club_number: number
}

export default function TournamentDashboard() {
    const params = useParams()
    const router = useRouter()
    const fetcher = useApi()
    const { logout, user } = useAuth()

    const tournamentId = params.id as string

    const [tournament, setTournament] = useState<Tournament | null>(null)
    const [analytics, setAnalytics] = useState<TournamentAnalytics | null>(null)
    const [userClub, setUserClub] = useState<UserClub | null>(null)
    const [isAdmin, setIsAdmin] = useState(false)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [isDrawerOpen, setIsDrawerOpen] = useState(false)

    useEffect(() => {
        async function loadData() {
            try {
                setLoading(true)
                setError(null)

                const [tournamentRes, analyticsRes, clubsRes] = await Promise.all([
                    fetcher(`/api/tournaments/${tournamentId}`),
                    fetcher(`/api/analytics/tournaments/${tournamentId}`),
                    fetcher(`/api/clubs?tournament_id=${tournamentId}`)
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

                if (!tournamentRes.ok) {
                    setError("Failed to load")
                    return
                }

                const tournamentData = await tournamentRes.json()
                const analyticsData = analyticsRes.ok ? await analyticsRes.json() : null
                const clubsData = clubsRes.ok ? await clubsRes.json() : null

                setTournament(tournamentData)
                setAnalytics(analyticsData)

                if (clubsData?.clubs && clubsData.clubs.length > 0) {
                    const myClub = user?.userId ? clubsData.clubs.find(
                        (c: any) => c.owner?.user_id === user?.userId
                    ) : null
                    if (myClub) {
                        setUserClub({
                            club_id: myClub.club_id,
                            club_name: myClub.club_name,
                            club_number: myClub.club_number
                        })
                    }
                    if (clubsData.clubs.length > 1 || user?.isOwner) {
                        setIsAdmin(true)
                    }
                }

                if (user?.isOwner) {
                    setIsAdmin(true)
                }
            } catch (err) {
                setError("Failed to load")
            } finally {
                setLoading(false)
            }
        }

        if (tournamentId) {
            loadData()
        }
    }, [tournamentId, fetcher, router, user?.userId, user?.isOwner])

    const handleLogout = async () => {
        await logout()
    }

    if (loading) {
        return (
            <div className="mobile-container pb-24">
                <div className="flex items-center gap-4 mb-6 pt-2">
                    <div className="h-10 w-10 bg-slate-100 rounded-full animate-pulse" />
                    <div className="flex-1">
                        <div className="h-6 bg-slate-100 rounded-lg w-40 animate-pulse mb-2" />
                        <div className="h-3 bg-slate-100 rounded w-24 animate-pulse" />
                    </div>
                </div>
                <div className="space-y-3 mb-6">
                    <div className="h-20 bg-slate-100 rounded-2xl animate-pulse" />
                    <div className="h-20 bg-slate-100 rounded-2xl animate-pulse" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                    {[1, 2, 3, 4].map((i) => (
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

    if (!tournament) return null

    const drawerItems = [
        { label: "Tournament Home", icon: Home, href: `/tournament/${tournamentId}` },
        ...(isAdmin ? [{ label: "Admin Panel", icon: Shield, href: `/tournament/${tournamentId}/admin` }] : []),
        { label: "Settings", icon: Settings, href: `/tournament/${tournamentId}/admin/settings` },
    ]

    const primaryActions = [
        { label: "Clubs", icon: Users, href: `/tournament/${tournamentId}/clubs`, color: "bg-blue-50 text-blue-600" },
        { label: "Players", icon: UserCircle, href: `/tournament/${tournamentId}/players`, color: "bg-emerald-50 text-emerald-600" },
        { label: "Leaderboards", icon: Trophy, href: `/tournament/${tournamentId}/leaderboards`, color: "bg-amber-50 text-amber-600" },
        { label: "Transactions", icon: Receipt, href: `/tournament/${tournamentId}/transactions`, color: "bg-purple-50 text-purple-600" },
    ]

    return (
        <div className="flex flex-col min-h-screen bg-slate-50">
            {isDrawerOpen && (
                <div
                    className="fixed inset-0 bg-black/40 z-50 transition-opacity"
                    onClick={() => setIsDrawerOpen(false)}
                />
            )}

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

            <div className="mobile-container !bg-transparent pb-32">
                <header className="flex items-center justify-between mb-6 pt-2">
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
                            <p className="text-xs text-slate-500">
                                {analytics?.total_clubs || 0} clubs · {analytics?.total_players || 0} players
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={handleLogout}
                            className="w-10 h-10 flex items-center justify-center bg-white border border-slate-200 rounded-xl shadow-sm active:scale-95 transition-transform"
                            aria-label="Logout"
                        >
                            <LogOut size={20} className="text-slate-600" />
                        </button>
                        <button
                            onClick={() => setIsDrawerOpen(true)}
                            className="w-10 h-10 flex items-center justify-center bg-white border border-slate-200 rounded-xl shadow-sm active:scale-95 transition-transform"
                        >
                            <Menu size={20} className="text-slate-700" />
                        </button>
                    </div>
                </header>

                {userClub ? (
                    <section className="mb-6">
                        <Link
                            href={`/tournament/${tournamentId}/clubs/${userClub.club_id}`}
                            className="block p-4 bg-gradient-to-r from-blue-600 to-blue-700 rounded-2xl shadow-lg shadow-blue-200 active:scale-[0.98] transition-all"
                        >
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-4">
                                    <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center text-white font-bold text-lg">
                                        {userClub.club_number}
                                    </div>
                                    <div className="text-white">
                                        <p className="text-[10px] font-bold text-blue-100 uppercase tracking-wider">Your Club</p>
                                        <p className="font-bold text-lg">{userClub.club_name}</p>
                                        <p className="text-xs text-blue-100">Manage squad & finances</p>
                                    </div>
                                </div>
                                <ChevronRight size={20} className="text-blue-200" />
                            </div>
                        </Link>
                    </section>
                ) : (
                    <section className="mb-6">
                        <div className="p-4 bg-slate-100 border border-slate-200 rounded-2xl">
                            <div className="flex items-start gap-3">
                                <div className="w-10 h-10 bg-slate-200 rounded-xl flex items-center justify-center">
                                    <Users size={18} className="text-slate-500" />
                                </div>
                                <div className="flex-1">
                                    <p className="font-semibold text-slate-700 text-sm">No club assigned</p>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                        Ask an admin to assign you a club, or browse available clubs below.
                                    </p>
                                </div>
                            </div>
                        </div>
                    </section>
                )}

                {isAdmin && (
                    <section className="mb-6">
                        <Link
                            href={`/tournament/${tournamentId}/admin`}
                            className="block p-4 bg-white border border-slate-200 rounded-2xl active:scale-[0.98] transition-all"
                        >
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-4">
                                    <div className="w-12 h-12 bg-purple-50 rounded-xl flex items-center justify-center">
                                        <Shield size={20} className="text-purple-600" />
                                    </div>
                                    <div>
                                        <p className="font-bold text-slate-900">Admin Panel</p>
                                        <p className="text-xs text-slate-500">Manage users, clubs & settings</p>
                                    </div>
                                </div>
                                <ChevronRight size={18} className="text-slate-300" />
                            </div>
                        </Link>
                    </section>
                )}

                <section className="mb-6">
                    <h2 className="text-xs font-bold text-slate-400 uppercase tracking-widest px-1 mb-3">
                        Quick Actions
                    </h2>
                    <div className="grid grid-cols-2 gap-3">
                        {primaryActions.map((action) => (
                            <Link
                                key={action.label}
                                href={action.href}
                                className="p-4 bg-white border border-slate-100 rounded-2xl active:scale-[0.97] transition-all min-h-[88px] flex flex-col justify-between"
                            >
                                <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${action.color}`}>
                                    <action.icon size={20} />
                                </div>
                                <p className="font-bold text-slate-900 text-sm mt-2">{action.label}</p>
                            </Link>
                        ))}
                    </div>
                </section>

                {analytics && (analytics.total_clubs > 0 || analytics.total_players > 0) && (
                    <section className="mb-6">
                        <h2 className="text-xs font-bold text-slate-400 uppercase tracking-widest px-1 mb-3">
                            Overview
                        </h2>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="p-4 bg-white border border-slate-100 rounded-2xl">
                                <div className="flex items-center gap-2 mb-2">
                                    <Wallet size={14} className="text-slate-400" />
                                    <span className="text-[10px] font-bold text-slate-400 uppercase">Total Money</span>
                                </div>
                                <p className="text-lg font-bold text-slate-900">
                                    {(analytics.total_money_in_circulation || 0).toLocaleString()}
                                </p>
                            </div>
                            <div className="p-4 bg-white border border-slate-100 rounded-2xl">
                                <div className="flex items-center gap-2 mb-2">
                                    <BarChart3 size={14} className="text-slate-400" />
                                    <span className="text-[10px] font-bold text-slate-400 uppercase">Active Users</span>
                                </div>
                                <p className="text-lg font-bold text-slate-900">
                                    {analytics.active_users || 0}
                                </p>
                            </div>
                        </div>
                    </section>
                )}

                {analytics?.top_club_by_balance && (
                    <section>
                        <h2 className="text-xs font-bold text-slate-400 uppercase tracking-widest px-1 mb-3">
                            Highlights
                        </h2>
                        <div className="space-y-3">
                            <Link
                                href={`/tournament/${tournamentId}/leaderboards`}
                                className="block p-4 bg-white border border-slate-100 rounded-2xl active:scale-[0.98] transition-all"
                            >
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-4">
                                        <div className="w-10 h-10 bg-amber-50 rounded-xl flex items-center justify-center">
                                            <Trophy size={18} className="text-amber-600" />
                                        </div>
                                        <div>
                                            <p className="text-[10px] font-bold text-amber-600 uppercase">Richest Club</p>
                                            <p className="font-semibold text-slate-900 text-sm">{analytics.top_club_by_balance.club_name}</p>
                                            <p className="text-xs text-slate-500">{analytics.top_club_by_balance.balance.toLocaleString()} CR</p>
                                        </div>
                                    </div>
                                    <ChevronRight size={16} className="text-slate-300" />
                                </div>
                            </Link>
                        </div>
                    </section>
                )}

                {!analytics?.total_clubs && !userClub && (
                    <section className="py-8 text-center">
                        <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4">
                            <Trophy size={28} className="text-slate-400" />
                        </div>
                        <p className="font-semibold text-slate-700 mb-1">Getting started</p>
                        <p className="text-sm text-slate-500 max-w-[240px] mx-auto">
                            Explore the clubs and players to get familiar with the tournament.
                        </p>
                    </section>
                )}
            </div>

            <BottomNav />
        </div>
    )
}
