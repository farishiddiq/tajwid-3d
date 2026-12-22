import { useSyncExternalStore } from 'react'
import type { Timeline } from '../engine/timeline'

export function useTimelineState(tl: Timeline) {
  return useSyncExternalStore(
    (cb) => tl.subscribe(cb),
    () => tl.state,
  )
}
