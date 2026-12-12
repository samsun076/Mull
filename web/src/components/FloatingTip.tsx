import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/utils'

/** The box a chip shows on hover, beside it (`near`: where the chip is) and inside the window: above it, or below it
 * when the chip is near the top. It floats over everything, so a scrolling pane never cuts it off. */
export function FloatingTip({ id, near, children }: { id: string; near: DOMRect; children: ReactNode }) {
  const below = near.top < window.innerHeight / 3
  return createPortal(
    <span
      role="tooltip"
      id={id}
      style={{
        left: `max(var(--spacing-tip-edge), min(${near.left}px, calc(100vw - var(--spacing-tip-width) - var(--spacing-tip-edge))))`,
        top: `calc(${below ? near.bottom : near.top}px ${below ? '+' : '-'} var(--spacing-tip-edge))`,
      }}
      className={cn(
        'pointer-events-none fixed z-50 w-tip-width rounded-lg bg-popover p-tip text-tip text-popover-foreground shadow-tip',
        !below && '-translate-y-full',
      )}
    >
      {children}
    </span>,
    document.body,
  )
}
