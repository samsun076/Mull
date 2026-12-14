import { Settings } from 'lucide-react'
import mark from '@/assets/mark.svg'
import { Button } from '@/components/ui/button'
import { openSettings } from '@/lib/route'
import { hasUpdate, useUpdate } from '@/lib/update'

/** "Mull" with its Mulled mark (made from docs/design/icon/mulled/ by scripts/make-icon.sh), left of the top bar. */
export function Logo() {
  return (
    <div className="flex items-center gap-logo-gap whitespace-nowrap font-display text-logo">
      <img src={mark} alt="" className="size-logo" />
      Mull
    </div>
  )
}

/** The gear: opens Settings. On Home and in the Hub. An orange dot while there is an update to Mull. */
export function SettingsButton() {
  const [update] = useUpdate()
  const dot = hasUpdate(update)
  return (
    <Button variant="ghost" size="icon-sm" aria-label="Settings" title={dot ? 'Settings · Update available' : 'Settings'}
      onClick={openSettings} className="relative text-muted-foreground hover:text-foreground">
      <Settings aria-hidden className="size-icon" />
      {dot && <i aria-hidden className="absolute top-update-dot-at right-update-dot-at size-update-dot rounded-pill bg-primary" />}
    </Button>
  )
}
