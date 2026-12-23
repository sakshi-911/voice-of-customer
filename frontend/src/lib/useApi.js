import { useEffect, useState } from 'react'

/** Runs an async loader whenever deps change. Keeps the previous data while reloading (no flicker). */
export function useApi(load, deps) {
  const [state, setState] = useState({ data: null, error: '', loading: true })

  useEffect(() => {
    let alive = true
    setState((s) => ({ ...s, loading: true, error: '' }))
    Promise.resolve()
      .then(load)
      .then((data) => alive && setState({ data, error: '', loading: false }))
      .catch((err) => alive && setState((s) => ({ ...s, error: err.message || 'Something went wrong', loading: false })))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return state
}
