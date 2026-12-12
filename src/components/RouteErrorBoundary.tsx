import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle } from 'lucide-react'
import { EmptyState } from '@/components/ui'

/**
 * The last line before a white screen.
 *
 * React unmounts the whole tree when a render throws, so one bad field on one
 * page takes the entire app down to an empty document — no message, nothing to
 * report, and no way back except a reload. This catches that and shows the
 * page's own surface instead, with the error text, because "something went
 * wrong" on its own gives a site engineer nothing to send us.
 *
 * It is mounted inside the route key, so navigating anywhere else resets it.
 */
interface State { error: Error | null }

export default class RouteErrorBoundary
  extends Component<{ children: ReactNode }, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // The console is where this gets read from in practice — a screenshot of
    // it is usually the whole bug report.
    console.error('Page crashed:', error, info.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children

    return (
      <div className="card">
        <EmptyState
          icon={<AlertTriangle className="w-6 h-6" />}
          title="This page could not be displayed"
          description={error.message || 'An unexpected error occurred.'}
          action={
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => this.setState({ error: null })}
              >
                Try again
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => window.location.reload()}
              >
                Reload
              </button>
            </div>
          }
        />
      </div>
    )
  }
}
