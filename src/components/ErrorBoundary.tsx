import { Component, type ErrorInfo, type ReactNode } from 'react'
import { logger } from '../lib/logger'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    logger.error('react_error_boundary', {
      error,
      componentStack: info.componentStack?.slice(0, 400),
    })
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-gradient-to-br from-purple-50 to-pink-50 dark:from-gray-950 dark:to-gray-900 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white dark:bg-gray-900 dark:border dark:border-gray-800 rounded-2xl shadow-lg p-6 text-center space-y-4">
            <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">Something went wrong</h1>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Deeday hit an unexpected error. Your saved birthdays are safe in storage.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 font-medium"
            >
              Reload Deeday
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
