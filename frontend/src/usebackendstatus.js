
import { useCallback, useEffect, useRef, useState } from 'react'

export const BACKEND_URL =
  import.meta.env.VITE_BACKEND_URL || 'http://localhost:8000'

const POLL_INTERVAL_MS = 3000
const TIMEOUT_MS = 2000

export default function useBackendStatus() {
  const [state, setState] = useState({
    status: 'checking',
    latency: null,
    lastChecked: null,
    info: null,
    error: null,
  })

  const mounted = useRef(true)

  const check = useCallback(async () => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
    const started = performance.now()

    try {
      const res = await fetch(`${BACKEND_URL}/health`, {
        signal: controller.signal,
      })

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`)
      }

      let info = null

      try {
        info = await res.json()
      } catch {
        // Health endpoint may return plain text.
      }

      const latency = Math.round(performance.now() - started)

      if (!mounted.current) return

      setState({
        status: 'connected',
        latency,
        lastChecked: new Date(),
        info,
        error: null,
      })
    } catch (err) {
      if (!mounted.current) return

      setState((previous) => ({
        ...previous,
        status: 'disconnected',
        latency: null,
        lastChecked: new Date(),
        error:
          err.name === 'AbortError'
            ? 'Request timed out'
            : err.message,
      }))
    } finally {
      clearTimeout(timer)
    }
  }, [])

  useEffect(() => {
    mounted.current = true

    check()

    const id = setInterval(check, POLL_INTERVAL_MS)

    return () => {
      mounted.current = false
      clearInterval(id)
    }
  }, [check])

  return {
    ...state,
    retry: check,
  }
}
