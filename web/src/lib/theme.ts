import type { LightStyle, Look } from './api'

/**
 * Settings › Look. Mode: light or dark; System follows the Mac's setting, live. `?theme=light|dark` in the URL forces
 * one (handy for screenshots). Light style: how Mull looks whenever it is light (Mist, or Linen as `data-light` on
 * <html>; theme.css holds both). The server writes the saved ones on <html> and index.html's boot script applies
 * them before first paint; this keeps them up to date.
 */
const root = document.documentElement
let look: Look = root.dataset.look === 'light' || root.dataset.look === 'dark' ? root.dataset.look : 'system'

function apply() {
  const forced = new URLSearchParams(location.search).get('theme')
  const system = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
  const dark = forced ? forced === 'dark' : look === 'system' ? system : look === 'dark'
  root.classList.toggle('dark', dark)
}

export function followTheme(): void {
  apply()
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener('change', apply)
}

export function setLook(next: Look): void {
  look = next
  root.dataset.look = next
  apply()
}

export function setLightStyle(next: LightStyle): void {
  root.dataset.light = next
}
