import React, { useState } from 'react'
import { Mail, X } from 'lucide-react'
import { supabase } from '../lib/supabase'

interface AuthModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccessMessage: (msg: string) => void
}

export function AuthModal({ isOpen, onClose, onSuccessMessage }: AuthModalProps) {
  const [mode, setMode] = useState<'signin' | 'signup' | 'magic'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  if (!isOpen || !supabase) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!supabase) return
    setError('')
    const trimmedEmail = email.trim()
    if (!trimmedEmail) {
      setError('Email is required')
      return
    }

    setLoading(true)
    try {
      if (mode === 'magic') {
        const { error: otpError } = await supabase.auth.signInWithOtp({
          email: trimmedEmail,
          options: { emailRedirectTo: window.location.origin },
        })
        if (otpError) throw otpError
        onSuccessMessage('Magic link sent! Check your inbox.')
        onClose()
      } else if (mode === 'signup') {
        if (password.length < 8) {
          setError('Password must be at least 8 characters')
          setLoading(false)
          return
        }
        const { error: signUpError } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
        })
        if (signUpError) throw signUpError
        onSuccessMessage('Account created! Check your email if confirmation is enabled.')
        onClose()
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        })
        if (signInError) throw signInError
        onSuccessMessage('Signed in! Syncing your birthdays...')
        onClose()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 id="auth-modal-title" className="text-xl font-bold text-gray-900">
            {mode === 'signup'
              ? 'Create Cloud Sync Account'
              : mode === 'magic'
                ? 'Sign In via Magic Link'
                : 'Sign In to Sync'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="text-xs text-gray-600">
          Any birthdays you added locally will automatically merge into your account without
          duplicates.
        </p>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label htmlFor="auth-email" className="block text-sm font-medium text-gray-700 mb-1">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3 py-2 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>

          {mode !== 'magic' && (
            <div>
              <label
                htmlFor="auth-password"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full px-3 py-2 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>
          )}

          {error && <p className="text-xs text-red-600">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-lg bg-purple-600 text-white hover:bg-purple-700 disabled:opacity-50 font-medium inline-flex items-center justify-center gap-2"
          >
            <Mail className="h-4 w-4" />
            {loading
              ? 'Please wait...'
              : mode === 'signup'
                ? 'Create Account'
                : mode === 'magic'
                  ? 'Send Magic Link'
                  : 'Sign In'}
          </button>
        </form>

        <div className="flex items-center justify-between text-xs text-purple-700 pt-1">
          {mode !== 'signin' && (
            <button type="button" onClick={() => setMode('signin')} className="hover:underline">
              Use password sign in
            </button>
          )}
          {mode !== 'signup' && (
            <button type="button" onClick={() => setMode('signup')} className="hover:underline">
              Create account
            </button>
          )}
          {mode !== 'magic' && (
            <button type="button" onClick={() => setMode('magic')} className="hover:underline">
              Use magic link
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
