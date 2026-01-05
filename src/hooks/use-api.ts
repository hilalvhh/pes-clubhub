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

    let response = await fetch(path, { ...options, headers })

    // Handle 401 - Refresh once
    if (response.status === 401) {
      const newToken = await refresh()
      if (newToken) {
        headers.set("Authorization", `Bearer ${newToken}`)
        response = await fetch(path, { ...options, headers })
      } else {
        logout()
        toast.error("Session expired")
        return response
      }
    }

    // Handle other errors generically
    if (!response.ok) {
      switch (response.status) {
        case 400:
          toast.error("Invalid request")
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

    return response
  }, [accessToken, refresh, logout])

  return fetcher
}
