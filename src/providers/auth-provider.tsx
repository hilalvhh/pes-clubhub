"use client"

import React, { createContext, useContext, useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"

interface User {
  userId: string
  username: string
  email: string
  isOwner: boolean
}

interface AuthContextType {
  user: User | null
  accessToken: string | null
  setAuth: (user: User, token: string) => void
  logout: () => Promise<void>
  refresh: () => Promise<string | null>
  isLoading: boolean
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [accessToken, setAccessToken] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const router = useRouter()

  const setAuth = useCallback((user: User, token: string) => {
    setUser(user)
    setAccessToken(token)
    setIsLoading(false)
  }, [])

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: 'include' })
    } finally {
      setUser(null)
      setAccessToken(null)
      router.push("/login")
    }
  }, [router])

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/refresh", { method: "POST", credentials: 'include' })
      if (res.ok) {
        const data = await res.json()
        
        // If user is missing in refresh response, try to reconstruct it from JWT
        let userData = data.user
        if (!userData && data.accessToken) {
          try {
            const payload = JSON.parse(atob(data.accessToken.split('.')[1]))
            userData = {
              userId: payload.userId,
              email: payload.email,
              isOwner: !!payload.isOwner,
              username: payload.email.split('@')[0] // Fallback username
            }
          } catch (e) {
            console.error("Failed to parse JWT", e)
          }
        }
        
        if (userData) {
          setAuth(userData, data.accessToken)
        } else {
          setAuth(data.user, data.accessToken)
        }
        return data.accessToken
      }
      throw new Error("Refresh failed")
    } catch (error) {
      setUser(null)
      setAccessToken(null)
      return null
    }
  }, [setAuth])

  // Initial refresh to check session
  useEffect(() => {
    refresh().finally(() => setIsLoading(false))
  }, [refresh])

  return (
    <AuthContext.Provider value={{ user, accessToken, setAuth, logout, refresh, isLoading }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider")
  }
  return context
}
