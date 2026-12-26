'use client'

import { Component } from 'react'

/**
 * Catches WebGL initialisation failures (blocked GPU, software rendering
 * disabled, context limits) so a heavy scene can never take down the page.
 */
export class SceneBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
