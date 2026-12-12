/** The Summary as the Hub reads it (GET /api/episodes/{id}/summary, see docs/api.md). */
import { useCallback, useEffect, useState } from 'react'
import { getSummary, notAnAd, switchSummary, type Episode, type OlderSummary, type Summary, type WorthIt } from './api'
import { onLive } from './live'

/** The Episode's Summary (null while there is none), its Worth it? while only that is written (`early`) and its older
 * versions. Fetched again once Worth it? is written (the card gets its verdict), once Write the Summary is done (a
 * first Summary or a Rewrite), and when Speaker names change (they show in it). `pick` makes an older version the
 * current one; `notAd` turns an Ad break back into normal talk (true if it worked). */
export function useSummary(episode: Episode | null | undefined) {
  const [summary, setSummary] = useState<Summary | null>(null)
  const [early, setEarly] = useState<WorthIt | null>(null)
  const [older, setOlder] = useState<OlderSummary[]>([])
  const [names, setNames] = useState(0) // bumped by each `speakers` event
  const id = episode?.id
  const written = !!episode?.steps_done.includes('summary')
  const verdict = episode?.worth_it?.verdict ?? null
  useEffect(() => {
    if (!id) return
    return onLive<{ episode: string }>('speakers', (event) => event.episode === id && setNames((n) => n + 1))
  }, [id])
  useEffect(() => {
    if (!id) return
    let gone = false
    getSummary(id).then((got) => {
      if (gone || !got) return
      setSummary(got.summary)
      setEarly(got.worth_it)
      setOlder(got.older)
    })
    return () => {
      gone = true
    }
  }, [id, written, verdict, names])
  const pick = useCallback(
    async (version: string) => {
      if (!id) return
      const got = await switchSummary(id, version)
      if (!got) return
      setSummary(got.summary)
      setOlder(got.older)
    },
    [id],
  )
  const notAd = useCallback(
    async (start: number) => {
      if (!id) return false
      const got = await notAnAd(id, start)
      if (!got) return false
      setSummary(got.summary)
      setOlder(got.older)
      return true
    },
    [id],
  )
  return { summary, early, older, pick, notAd }
}
