'use client'

import { useEffect, useState } from 'react'

let cachedSupport: boolean | null = null

function detectWebGL(): boolean {
  if (cachedSupport !== null) return cachedSupport
  try {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('webgl2') ?? canvas.getContext('webgl')
    cachedSupport = Boolean(context)
    context?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch {
    cachedSupport = false
  }
  return cachedSupport
}

/** False on devices or browsers where a WebGL context cannot be created. */
export function useWebGLSupport(): boolean {
  const [supported, setSupported] = useState(false)

  useEffect(() => {
    setSupported(detectWebGL())
  }, [])

  return supported
}
