"use client"

import { useParams, useRouter } from "next/navigation"
import Link from "next/link"
import { ArrowLeft, Users, Shield, Settings, FileText, Terminal, Banknote } from "lucide-react"
import { BottomNav } from "@/components/bottom-nav"

export default function AdminPanelPage() {
    const params = useParams()
    const router = useRouter()

    const tournamentId = params.id as string

    const adminSections = [
        {
            title: "User Management",
            description: "Manage users, roles, and permissions",
            icon: Users,
            href: `/tournament/${tournamentId}/admin/users`
        },
        {
            title: "Club Assignment",
            description: "Assign and unassign clubs to users",
            icon: Shield,
            href: `/tournament/${tournamentId}/admin/clubs`
        },
        {
            title: "Financial Grants",
            description: "Inject money into clubs",
            icon: Banknote,
            href: `/tournament/${tournamentId}/admin/grants`
        },
        {
            title: "Tournament Settings",
            description: "Configure tournament parameters",
            icon: Settings,
            href: `/tournament/${tournamentId}/admin/settings`
        },
        {
            title: "Audit Logs",
            description: "View system activity and changes",
            icon: FileText,
            href: `/tournament/${tournamentId}/admin/logs`
        },
        {
            title: "Command Execution",
            description: "Execute admin commands",
            icon: Terminal,
            href: `/tournament/${tournamentId}/admin/commands`
        }
    ]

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
                    <h1 className="text-2xl font-bold text-slate-900">Admin Panel</h1>
                    <p className="text-sm text-slate-500">Tournament management</p>
                </div>
            </header>

            {/* Admin Sections */}
            <div className="space-y-3">
                {adminSections.map((section) => {
                    const Icon = section.icon
                    return (
                        <Link
                            key={section.href}
                            href={section.href}
                            className="card flex items-center gap-4 active:bg-slate-50 transition-colors"
                        >
                            <div className="w-12 h-12 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600 flex-shrink-0">
                                <Icon size={24} />
                            </div>
                            <div className="flex-1 min-w-0">
                                <h3 className="font-bold text-slate-900">{section.title}</h3>
                                <p className="text-sm text-slate-500">{section.description}</p>
                            </div>
                        </Link>
                    )
                })}
            </div>

            <BottomNav />
        </div>
    )
}
