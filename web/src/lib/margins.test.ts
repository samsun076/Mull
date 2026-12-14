import { expect, test } from 'vitest'
import { marginSlots } from './margins'

/** `count` Videos, as Home has them: newest added first. Video 1 was added first. */
function library(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    id: `v${i + 1}`,
    added: `2026-12-${String(1 + Math.floor(i / 24)).padStart(2, '0')}T${String(i % 24).padStart(2, '0')}:00:00+00:00`,
  })).reverse()
}

const ids = (count: number) => marginSlots(library(count)).map((episode) => episode?.id ?? null)

test('with no Videos every slot is a starter tile', () => {
  expect(ids(0)).toEqual(Array(12).fill(null))
})

test('the first Video takes slot 1; the rest stay starters', () => {
  expect(ids(1)).toEqual(['v1', ...Array(11).fill(null)])
})

test('twelve Videos fill slots 1 to 12 in the order they were added', () => {
  expect(ids(12)).toEqual(['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7', 'v8', 'v9', 'v10', 'v11', 'v12'])
})

test('the thirteenth Video overwrites slot 1, the oldest', () => {
  expect(ids(13)).toEqual(['v13', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7', 'v8', 'v9', 'v10', 'v11', 'v12'])
})

test('with 25 Videos the newest twelve show, Video 25 in slot 1', () => {
  expect(ids(25)).toEqual(['v25', 'v14', 'v15', 'v16', 'v17', 'v18', 'v19', 'v20', 'v21', 'v22', 'v23', 'v24'])
})
