import { Settings } from 'lucide-react'
import mark from '@/assets/mark.svg'
import { Button } from '@/components/ui/button'
import { openSettings } from '@/lib/route'

/** "Mull" with its Mulled mark (made from docs/design/icon/mulled/ by scripts/make-icon.sh), left of the top bar. */
export function Logo() {
  return (
    <div className="flex items-center gap-logo-gap whitespace-nowrap font-display text-logo">
      <img src={mark} alt="" className="size-logo" />
      Mull
    </div>
  )
}

/** The gear: opens Settings. On Home and in the Hub. */
export function SettingsButton() {
  return (
    <Button variant="ghost" size="icon-sm" aria-label="Settings" title="Settings" onClick={openSettings}
      className="text-muted-foreground hover:text-foreground">
      <Settings aria-hidden className="size-icon" />
    </Button>
  )
}
