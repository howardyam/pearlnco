import { Component, ErrorInfo, ReactNode } from 'react'
import { PageKind, reportSiteError } from '../lib/telemetry'

interface ErrorBoundaryProps {
  children: ReactNode
  getPage: () => PageKind
  getKnownName: () => string | null
}

interface ErrorBoundaryState {
  hasError: boolean
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true }
  }

  componentDidCatch(error: Error, _info: ErrorInfo): void {
    reportSiteError({
      page: this.props.getPage(),
      where: 'crash',
      error,
      knownName: this.props.getKnownName(),
    })
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="phone-shell">
          <div className="card stack">
            <p className="brand-eyebrow">Pearl &amp; Co.</p>
            <h1 className="title">Sip Streak</h1>
            <p className="body-text">Something went wrong. Please try again.</p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => window.location.reload()}
            >
              Try again
            </button>
          </div>
        </main>
      )
    }

    return this.props.children
  }
}
