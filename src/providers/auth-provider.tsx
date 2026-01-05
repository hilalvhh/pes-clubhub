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
      await fetch("/api/auth/logout", { method: "POST" })
    } finally {
      setUser(null)
      setAccessToken(null)
      router.push("/login")
    }
  }, [router])

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/refresh", { method: "POST" })
      if (res.ok) {
        const data = await res.json()
        setAuth(data.user, data.accessToken)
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
