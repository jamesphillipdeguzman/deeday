import React, { useState } from 'react'
import { Lock, X } from 'lucide-react'
import { registerWithEmail, signInWithEmail, type AuthUser } from '../lib/storage'

interface AuthModalProps {
  isOpen: boolean
  onClose: () => void
  onAuthenticated: (user: AuthUser) => void
}

export function AuthModal({ isOpen, onClose, onAuthenticated }: AuthModalProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  if (!isOpen) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    const trimmedEmail = email.trim()
    if (!trimmedEmail) {
      setError('Email is required')
      return
    }
    if (password.length < 10 || password.length > 72) {
      setError('Password must be between 10 and 72 characters')
      return
    }

    setLoading(true)
    try {
      const user =
        mode === 'signup'
          ? await registerWithEmail(trimmedEmail, password)
          : await signInWithEmail(trimmedEmail, password)
      setPassword('')
      onAuthenticated(user)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="bg-white dark:bg-gray-900 dark:border dark:border-gray-800 rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 id="auth-modal-title" className="text-xl font-bold text-gray-900 dark:text-gray-100">
            {mode === 'signup' ? 'Create Cloud Sync Account' : 'Sign In to Cloud Sync'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="p-1.5 rounded-lg text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="text-xs text-gray-600 dark:text-gray-400">
          Your session uses secure HttpOnly cookies. Any birthdays saved locally will automatically
          merge into your Neon cloud account without duplicates.
        </p>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label htmlFor="auth-email" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
            >
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={10}
              maxLength={72}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="10–72 characters"
              className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>

          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-lg bg-purple-600 text-white hover:bg-purple-700 disabled:opacity-50 font-medium inline-flex items-center justify-center gap-2"
          >
            <Lock className="h-4 w-4" />
            {loading
              ? 'Please wait...'
              : mode === 'signup'
                ? 'Create Account'
                : 'Sign In'}
          </button>
        </form>

        <div className="flex items-center justify-between text-xs text-purple-700 dark:text-purple-300 pt-1">
          {mode !== 'signin' ? (
            <button type="button" onClick={() => setMode('signin')} className="hover:underline">
              Already have an account? Sign in
            </button>
          ) : (
            <button type="button" onClick={() => setMode('signup')} className="hover:underline">
              Need an account? Register
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
