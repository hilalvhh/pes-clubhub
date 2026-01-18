"use client"

import { useAuth } from "@/providers/auth-provider"
import { toast } from "sonner"
import { useCallback } from "react"

export function useApi() {
  const { accessToken, refresh, logout } = useAuth()

  const fetcher = useCallback(async (path: string, options: RequestInit = {}) => {
    const headers = new Headers(options.headers)
    if (accessToken) {
      headers.set("Authorization", `Bearer ${accessToken}`)
    }

    let response = await fetch(path, { ...options, headers, credentials: 'include' })

    const isAuthRoute =
      path.includes("/api/auth/login") ||
      path.includes("/api/auth/register") ||
      path.includes("/api/auth/verify-otp")

    // Handle 401 - Refresh once (except for auth routes)
    if (response.status === 401 && !isAuthRoute) {
      const newToken = await refresh()
      if (newToken) {
        headers.set("Authorization", `Bearer ${newToken}`)
        response = await fetch(path, { ...options, headers, credentials: 'include' })
      } else {
        logout()
        toast.error("Session expired")
        return response
      }
    }

    // Determine if this is a silent route (GET requests to data-fetch endpoints)
    // These routes handle errors locally (empty states, error screens)
    const isGetRequest = !options.method || options.method === 'GET'
    const isDataFetchRoute =
      path.includes("/api/clubs") ||
      path.includes("/api/players") ||
      path.includes("/api/leaderboards") ||
      path.includes("/api/tournaments") ||
      path.includes("/api/notifications") ||
      path.includes("/api/analytics")

    const shouldSuppressToast = isGetRequest && isDataFetchRoute

    // Handle other errors generically
    if (!response.ok && !shouldSuppressToast) {
      // Try to get error message from response
      let errorMessage = ""
      try {
        const data = await response.clone().json()
        errorMessage = data.error || data.message
      } catch (e) {
        // Fallback to status text
      }

      if (errorMessage) {
        toast.error(errorMessage)
      } else {
        switch (response.status) {
          case 400:
            toast.error("Invalid request")
            break
          case 401:
            if (isAuthRoute) {
              toast.error("Invalid credentials")
            } else {
              toast.error("Session expired")
            }
            break
          case 403:
            toast.error("Access denied")
            break
          case 409:
            toast.error("Conflict")
            break
          case 404:
            toast.error("Not found")
            break
          case 500:
            toast.error("Server error")
            break
        }
      }
    }

    return response
  }, [accessToken, refresh, logout])

  return fetcher
}
