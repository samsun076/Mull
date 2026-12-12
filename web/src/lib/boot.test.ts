import { afterEach, expect, test, vi } from 'vitest'
import page from '../../index.html?raw'

/** The page's inline boot script (index.html): it runs before first paint, with the Look the server wrote on <html>. */
function boot(look: string, macIsDark: boolean, search = '') {
  const root = document.documentElement
  root.className = ''
  root.dataset.look = look
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(prefers-color-scheme: dark)' && macIsDark }))
  history.replaceState(null, '', `/${search}`)
  const script = page.match(/<script>([\s\S]*?)<\/script>/)
  expect(script, 'index.html has an inline boot script').not.toBeNull()
  new Function(script![1])()
  return root
}

afterEach(() => {
  vi.unstubAllGlobals()
  history.replaceState(null, '', '/')
})

test('System follows the Mac before first paint', () => {
  expect(boot('system', true)).toHaveClass('dark')
  expect(boot('system', false)).not.toHaveClass('dark')
})

test('Light and Dark win over the Mac', () => {
  expect(boot('light', true)).not.toHaveClass('dark')
  expect(boot('dark', false)).toHaveClass('dark')
})

test('?theme= in the URL forces one (for screenshots)', () => {
  expect(boot('light', false, '?theme=dark')).toHaveClass('dark')
  expect(boot('dark', true, '?theme=light')).not.toHaveClass('dark')
})
