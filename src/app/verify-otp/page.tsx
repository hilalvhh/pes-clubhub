"use client"

import { useState, useEffect, Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { useApi } from "@/hooks/use-api"
import { toast } from "sonner"

function OTPContent() {
  const [otp, setOtp] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const router = useRouter()
  const searchParams = useSearchParams()
  const email = searchParams.get("email")
  const api = useApi()

  useEffect(() => {
    if (!email) {
      router.push("/login")
    }
  }, [email, router])

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isLoading || otp.length !== 6) return

    setIsLoading(true)
    try {
      const res = await api("/api/auth/verify-otp", {
        method: "POST",
        body: JSON.stringify({ email, otp_code: otp }),
      })

      if (res.ok) {
        toast.success("Email verified successfully")
        router.push("/login")
      }
    } catch (error) {
      // Error handled by useApi
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="mobile-container justify-center">
      <div className="space-y-6">
        <div className="text-center">
          <h1 className="text-3xl font-bold">Verify Email</h1>
          <p className="text-gray-500 mt-2">
            Enter the 6-digit code sent to <br />
            <span className="font-semibold text-gray-900">{email}</span>
          </p>
        </div>

        <form onSubmit={handleVerify} className="space-y-6">
          <div className="flex justify-center">
            <input
              type="text"
              inputMode="numeric"
              pattern="\d{6}"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
              placeholder="000000"
              required
              className="text-center text-4xl tracking-[1em] font-mono w-full p-4 rounded-xl border border-gray-200 bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
              autoFocus
            />
          </div>

          <button
            type="submit"
            disabled={isLoading || otp.length !== 6}
            className="btn-primary"
          >
            {isLoading ? "Verifying..." : "Verify Code"}
          </button>
        </form>

        <div className="text-center">
          <button 
            type="button"
            onClick={() => router.back()}
            className="text-sm font-medium text-gray-500"
          >
            Back
          </button>
        </div>
      </div>
    </div>
  )
}

export default function VerifyOTPPage() {
  return (
    <Suspense fallback={<div className="mobile-container justify-center">Loading...</div>}>
      <OTPContent />
    </Suspense>
  )
}
