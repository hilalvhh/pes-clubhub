"use client"

import { useParams, useRouter } from "next/navigation"
import { useEffect, useState, useCallback } from "react"
import { useApi } from "@/hooks/use-api"
import { Bell, ArrowLeft, CheckCheck, Trash2, Clock, Info } from "lucide-react"
import { formatDistanceToNow } from "date-fns"
import { toast } from "sonner"
import { BottomNav } from "@/components/bottom-nav"

interface Notification {
  id: string
  title: string
  message: string
  tournament_name?: string
  club_name?: string
  status: "read" | "unread"
  metadata?: any
  created_at: string
}

interface NotificationsResponse {
  notifications: Notification[]
  pagination: {
    page: number
    limit: number
    total: number
    total_pages: number
  }
}

export default function NotificationsPage() {
  const params = useParams()
  const router = useRouter()
  const fetcher = useApi()

  const tournamentId = params.id as string

  const [notifications, setNotifications] = useState<Notification[]>([])
  const [filter, setFilter] = useState<"all" | "unread">("all")
  const [pagination, setPagination] = useState<NotificationsResponse["pagination"] | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [currentPage, setCurrentPage] = useState(1)

  const loadNotifications = useCallback(async (page: number, reset: boolean = false, currentFilter: "all" | "unread" = filter) => {
    try {
      if (reset) {
        setLoading(true)
        setError(null)
      } else {
        setLoadingMore(true)
      }

      const statusQuery = currentFilter === "unread" ? "&status=unread" : ""
      const response = await fetcher(
        `/api/notifications?tournament_id=${tournamentId}&page=${page}&limit=20${statusQuery}`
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

      const data: NotificationsResponse = await response.json()

      if (reset) {
        setNotifications(data.notifications)
      } else {
        setNotifications((prev) => [...prev, ...data.notifications])
      }

      setPagination(data.pagination)
      setCurrentPage(page)
    } catch (err) {
      setError("Failed to load")
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }, [tournamentId, fetcher, router, filter])

  useEffect(() => {
    loadNotifications(1, true)
  }, [loadNotifications])

  const handleFilterChange = (newFilter: "all" | "unread") => {
    if (newFilter === filter) return
    setFilter(newFilter)
    loadNotifications(1, true, newFilter)
  }

  const handleMarkAsRead = async (id: string) => {
    // Optimistic UI
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, status: "read" } : n))

    try {
      const res = await fetcher(`/api/notifications/${id}/mark-read`, {
        method: "POST"
      })

      if (!res.ok) {
        // Revert on failure
        setNotifications(prev => prev.map(n => n.id === id ? { ...n, status: "unread" } : n))
      }
    } catch (err) {
      // Revert on error
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, status: "unread" } : n))
    }
  }

  const handleMarkAllAsRead = async () => {
    const unreadCount = notifications.filter(n => n.status === "unread").length
    if (unreadCount === 0) return

    // Optimistic UI
    const previousNotifications = [...notifications]
    setNotifications(prev => prev.map(n => ({ ...n, status: "read" })))

    try {
      const res = await fetcher(`/api/notifications/mark-all-read?tournament_id=${tournamentId}`, {
        method: "POST"
      })

      if (res.ok) {
        toast.success("All marked as read")
      } else {
        setNotifications(previousNotifications)
      }
    } catch (err) {
      setNotifications(previousNotifications)
    }
  }

  const handleNotificationClick = async (notification: Notification) => {
    if (notification.status === "unread") {
      handleMarkAsRead(notification.id)
    }

    if (notification.metadata?.url) {
      router.push(notification.metadata.url)
    }
  }

  const handleLoadMore = () => {
    if (pagination && currentPage < pagination.total_pages) {
      loadNotifications(currentPage + 1, false)
    }
  }

  if (loading) {
    return (
      <div className="mobile-container pb-24">
        <div className="flex items-center gap-3 mb-6 pt-2">
          <div className="h-10 w-10 bg-slate-100 rounded-full animate-pulse" />
          <div className="h-8 bg-slate-100 rounded-lg w-32 animate-pulse" />
        </div>
        <div className="flex gap-2 mb-6">
          <div className="h-10 w-20 bg-slate-100 rounded-full animate-pulse" />
          <div className="h-10 w-24 bg-slate-100 rounded-full animate-pulse" />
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
            <Bell size={32} />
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
  const unreadCountInList = notifications.filter(n => n.status === "unread").length

  return (
    <div className="mobile-container pb-24">
      {/* Header */}
      <header className="flex items-center justify-between mb-6 pt-2">
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.push(`/tournament/${tournamentId}`)}
            className="p-2 -ml-2 text-slate-600 hover:bg-white rounded-full transition-colors"
          >
            <ArrowLeft size={24} />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Alerts</h1>
            <p className="text-sm text-slate-500">
              {pagination?.total || 0} notification{pagination?.total !== 1 ? 's' : ''}
            </p>
          </div>
        </div>
        
        {unreadCountInList > 0 && (
          <button 
            onClick={handleMarkAllAsRead}
            className="p-2 text-blue-600 hover:bg-blue-50 rounded-xl transition-colors flex items-center gap-1.5"
            title="Mark all as read"
          >
            <CheckCheck size={20} />
            <span className="text-xs font-bold uppercase tracking-tight">All</span>
          </button>
        )}
      </header>

      {/* Tabs */}
      <div className="flex gap-2 mb-6">
        <button
          onClick={() => handleFilterChange("all")}
          className={`px-6 py-2 rounded-full text-sm font-bold transition-all ${
            filter === "all"
              ? "bg-slate-900 text-white shadow-lg shadow-slate-200"
              : "bg-white text-slate-500 hover:bg-slate-50 border border-slate-100"
          }`}
        >
          All
        </button>
        <button
          onClick={() => handleFilterChange("unread")}
          className={`px-6 py-2 rounded-full text-sm font-bold transition-all flex items-center gap-2 ${
            filter === "unread"
              ? "bg-slate-900 text-white shadow-lg shadow-slate-200"
              : "bg-white text-slate-500 hover:bg-slate-50 border border-slate-100"
          }`}
        >
          Unread
          {unreadCountInList > 0 && (
            <span className={`w-2 h-2 rounded-full ${filter === 'unread' ? 'bg-white' : 'bg-blue-500 animate-pulse'}`} />
          )}
        </button>
      </div>

      {/* Empty State */}
      {notifications.length === 0 && (
        <div className="text-center py-16 space-y-4 bg-white rounded-3xl border border-slate-100 shadow-sm">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-slate-50 text-slate-300 rounded-full mb-4">
            <Bell size={36} />
          </div>
          <h3 className="text-lg font-bold text-slate-900">
            {filter === 'unread' ? 'No unread alerts' : 'No alerts yet'}
          </h3>
          <p className="text-slate-500 max-w-[200px] mx-auto text-sm leading-relaxed">
            {filter === 'unread' 
              ? "You've caught up with everything! Check back later for updates." 
              : "When something happens in the tournament, we'll let you know here."}
          </p>
        </div>
      )}

      {/* Notifications List */}
      <div className="space-y-3">
        {notifications.map((notification) => (
          <div
            key={notification.id}
            onClick={() => handleNotificationClick(notification)}
            className={`card relative group transition-all active:scale-[0.98] ${
              notification.status === "unread" 
                ? "bg-white border-l-4 border-l-blue-500" 
                : "bg-slate-50/50 opacity-80"
            }`}
          >
            <div className="flex items-start gap-4">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                notification.status === "unread" ? "bg-blue-50 text-blue-600" : "bg-slate-200 text-slate-500"
              }`}>
                <Info size={20} />
              </div>
              <div className="flex-1 min-w-0 pr-6">
                <div className="flex items-center justify-between mb-1">
                  <h4 className={`font-bold truncate text-sm ${
                    notification.status === "unread" ? "text-slate-900" : "text-slate-600"
                  }`}>
                    {notification.title}
                  </h4>
                </div>
                <p className={`text-xs mb-3 leading-relaxed ${
                  notification.status === "unread" ? "text-slate-600" : "text-slate-500"
                }`}>
                  {notification.message}
                </p>
                <div className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <span className="flex items-center gap-1">
                    <Clock size={12} />
                    {formatDistanceToNow(new Date(notification.created_at), { addSuffix: true })}
                  </span>
                  {notification.club_name && (
                    <span className="truncate">• {notification.club_name}</span>
                  )}
                </div>
              </div>
            </div>
            
            {notification.status === "unread" && (
              <div className="absolute top-4 right-4 w-2 h-2 bg-blue-500 rounded-full shadow-lg shadow-blue-200" />
            )}
          </div>
        ))}
      </div>

      {/* Load More */}
      {hasMorePages && (
        <div className="mt-8 text-center pb-8">
          <button
            onClick={handleLoadMore}
            disabled={loadingMore}
            className="btn-secondary w-full max-w-[200px] mx-auto py-3 rounded-2xl border-2 border-slate-100 hover:border-blue-100 hover:text-blue-600 transition-all font-bold text-sm"
          >
            {loadingMore ? "Loading..." : "Load More"}
          </button>
        </div>
      )}
      <BottomNav />
    </div>
  )
}
