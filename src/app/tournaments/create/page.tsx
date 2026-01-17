"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useApi } from "@/hooks/use-api"
import { useAuth } from "@/providers/auth-provider"
import { ChevronLeft, Loader2 } from "lucide-react"
import { toast } from "sonner"
import Link from "next/link"

export default function CreateTournamentPage() {
  const router = useRouter()
  const api = useApi()
  const { user } = useAuth()
  const [isSubmitting, setIsSubmitting] = useState(false)

  const [formData, setFormData] = useState({
    tournament_name: "",
    club_count: 8,
    daily_transfer_limit: 10000,
    initial_club_balance: 10000,
    max_squad_size: 25,
    allow_player_trading: true
  })

  if (!user?.isOwner) {
    return (
      <div className="mobile-container p-4 flex flex-col items-center justify-center h-[80vh]">
        <h1 className="text-xl font-bold text-red-600 mb-2">Access Denied</h1>
        <p className="text-gray-500 text-center mb-6">Only owners can create tournaments.</p>
        <Link href="/tournaments" className="text-blue-600 font-bold underline">
          Back to Tournaments
        </Link>
      </div>
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (formData.tournament_name.length < 3) {
      toast.error("Tournament name must be at least 3 characters")
      return
    }

    setIsSubmitting(true)
    try {
      const res = await api("/api/tournaments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(formData)
      })

      if (res.ok) {
        toast.success("Tournament created successfully")
        router.push("/tournaments")
      }
    } catch (error) {
      toast.error("Failed to create tournament")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="mobile-container p-4">
      <header className="mb-6 flex items-center gap-3">
        <button 
          onClick={() => router.back()}
          className="p-2 -ml-2 text-gray-400 active:text-gray-900"
        >
          <ChevronLeft size={24} />
        </button>
        <h1 className="text-2xl font-bold">Create Tournament</h1>
      </header>

      <form onSubmit={handleSubmit} className="space-y-5 pb-10">
        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-gray-500 ml-1">
            Tournament Name
          </label>
          <input
            type="text"
            required
            placeholder="e.g. Summer League 2026"
            className="w-full p-4 bg-gray-50 border border-gray-100 rounded-2xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all"
            value={formData.tournament_name}
            onChange={(e) => setFormData({ ...formData, tournament_name: e.target.value })}
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-gray-500 ml-1">
            Number of Clubs ({formData.club_count})
          </label>
          <input
            type="range"
            min="2"
            max="20"
            step="1"
            className="w-full h-2 bg-gray-100 rounded-lg appearance-none cursor-pointer accent-blue-600"
            value={formData.club_count}
            onChange={(e) => {
              const value = parseInt(e.target.value, 10)
              if (!isNaN(value)) {
                setFormData({ ...formData, club_count: value })
              }
            }}
          />
          <div className="flex justify-between text-[10px] text-gray-400 font-bold px-1">
            <span>2 CLUBS</span>
            <span>20 CLUBS</span>
          </div>
        </div>

        <div className="pt-4 border-t border-gray-100">
          <h3 className="text-sm font-bold text-gray-900 mb-4">Advanced Settings</h3>
          
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                Initial Balance
              </label>
              <input
                type="number"
                className="w-full p-3 bg-gray-50 border border-gray-100 rounded-xl text-sm"
                value={formData.initial_club_balance}
                onChange={(e) => setFormData({ ...formData, initial_club_balance: parseInt(e.target.value) })}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                Daily Limit
              </label>
              <input
                type="number"
                className="w-full p-3 bg-gray-50 border border-gray-100 rounded-xl text-sm"
                value={formData.daily_transfer_limit}
                onChange={(e) => setFormData({ ...formData, daily_transfer_limit: parseInt(e.target.value) })}
              />
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between p-4 bg-gray-50 rounded-2xl">
            <div>
              <p className="text-sm font-bold">Allow Trading</p>
              <p className="text-[10px] text-gray-500">Enable player swaps between clubs</p>
            </div>
            <button
              type="button"
              onClick={() => setFormData({ ...formData, allow_player_trading: !formData.allow_player_trading })}
              className={`w-12 h-6 rounded-full transition-colors relative ${formData.allow_player_trading ? 'bg-blue-600' : 'bg-gray-200'}`}
            >
              <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${formData.allow_player_trading ? 'left-7' : 'left-1'}`} />
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full py-4 bg-blue-600 text-white rounded-2xl font-bold shadow-lg shadow-blue-500/20 active:scale-[0.98] transition-all disabled:opacity-50 disabled:active:scale-100 flex items-center justify-center gap-2 mt-8"
        >
          {isSubmitting ? (
            <>
              <Loader2 size={20} className="animate-spin" />
              Creating...
            </>
          ) : (
            "Create Tournament"
          )}
        </button>
      </form>
    </div>
  )
}
