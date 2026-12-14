/// <reference types="node" />  // the test reads theme.css from disk
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { cn } from './utils'

/** Every font size in the one theme file: `--text-<name>:` (not its `--line-height` and other parts). */
const sizes = [...readFileSync('src/theme.css', 'utf8').matchAll(/--text-([a-z0-9-]+):/g)]
  .map((m) => m[1])
  .filter((name) => !name.includes('--'))

test('cn() keeps every font-size token beside a text colour', () => {
  expect(sizes).toContain('stamp')
  const dropped = sizes.filter((name) => !cn(`text-${name}`, 'text-muted-foreground').includes(`text-${name}`))
  expect(dropped).toEqual([])
})

test('no font size shares its name with a colour (Tailwind would make text-<name> the colour)', () => {
  const colours = [...readFileSync('src/theme.css', 'utf8').matchAll(/--color-([a-z0-9-]+):/g)].map((m) => m[1])
  expect(sizes.filter((name) => colours.includes(name))).toEqual([])
})
