import { Component, type ReactNode } from 'react'

interface Props {
  children: ReactNode
  /** What failed to load, e.g. "the tree view". */
  what: string
}

interface State {
  failed: boolean
}

/**
 * Contains a failed lazy chunk (offline before first visit, stale deploy)
 * so the rest of the app keeps working, instead of React unmounting
 * everything to a blank page.
 */
export class ChunkErrorBoundary extends Component<Props, State> {
  state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" className="py-8 px-4 text-center text-sm text-stone-400">
        <p>Couldn’t load {this.props.what}. You may be offline, or a new version was just published.</p>
        <button
          onClick={() => location.reload()}
          className="mt-3 text-xs px-3 py-1.5 rounded bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-700"
        >
          Reload
        </button>
      </div>
    )
  }
}
