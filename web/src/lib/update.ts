/**
 * Mull's own update, live: what GET /api/update says, then every `update` event. The gear's dot and Settings › About
 * show it. `check`: ask GitHub again now (Settings opened).
 */
import { useEffect, useState } from 'react'
import { getUpdate, type UpdateState } from './api'
import { onLive } from './live'

let restarting = false

/** The server went away because it is restarting into a new version (so the Stopped page says so). */
export function isRestarting(): boolean {
  return restarting
}

export function useUpdate(check = false): [UpdateState | null, (update: UpdateState) => void] {
  const [update, setUpdate] = useState<UpdateState | null>(null)
  useEffect(() => {
    let live = true
    void getUpdate(check).then((got) => live && got && setUpdate(got))
    const off = onLive<UpdateState>('update', (got) => {
      restarting = got.state === 'restarting'
      setUpdate(got)
    })
    return () => {
      live = false
      off()
    }
  }, [check])
  return [update, setUpdate]
}

/** There is a newer version to update to (the gear shows a dot). */
export function hasUpdate(update: UpdateState | null): boolean {
  return !!update && ['available', 'waiting', 'failed'].includes(update.state)
}
