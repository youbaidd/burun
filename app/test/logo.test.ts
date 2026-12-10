import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { MARK, MARK_FIT, WORD } from '../src/shared/logo'
import { Logo, Wordmark } from '../src/renderer/src/components/Logo'

const svg = (name: string) => readFileSync(join(import.meta.dirname, '../build', name), 'utf8')
const paths = (text: string) => [...text.matchAll(/ d="([^"]+)"/g)].map(m => m[1])

it('uses the approved bun and Inter Display outlines in the renderer and packaging', () => {
  const hash = (path: string) => createHash('sha256').update(path).digest('hex')
  expect(hash(MARK)).toBe('64f05fbaef72de9d0a4cc22eeea6ca8da9534defb868da588afb765c50c9dbd5')
  expect(hash(WORD)).toBe('5263e6d0618923431ee07ca20fee1e9af92783e283b8718236b91aea99e912b9')
  expect(paths(svg('logo.svg'))).toEqual([MARK])
  expect(paths(svg('wordmark.svg'))).toEqual([WORD])
  expect(paths(svg('icon.svg'))).toEqual([MARK])
  const lockup = renderToStaticMarkup(createElement(Wordmark, { height: 22 }))
  expect(paths(lockup)).toEqual([MARK, WORD])
  expect(lockup).toContain('viewBox="0 0 650.548 135.601"')
  expect(lockup).toContain('translate(0 2.71202) scale(1.0276858)')
  expect(lockup).toContain('translate(192.583 0)')
})

it('keeps the small mark in its square and fills 58% of the Mac tile', () => {
  const corner = renderToStaticMarkup(createElement(Logo, { size: 18, className: 'corner-brand' }))
  expect(paths(corner)).toEqual([MARK])
  expect(corner).toContain('width="18" height="18"')
  expect(corner).toContain('fill="currentColor"')
  expect(corner).toContain(MARK_FIT)
  const icon = svg('icon.svg')
  expect(icon).toContain(MARK_FIT)
  const transform = icon.match(/<g transform="translate\(([^ ]+) ([^)]+)\) scale\(([^)]+)\)" fill="url\(#bun\)"/)!
  const [, x, y, scale] = transform.map(Number)
  const [, dx, dy, fit] = MARK_FIT.match(/translate\(([^ ]+) ([^)]+)\) scale\(([^)]+)\)/)!.map(Number)
  expect(147.81 * fit * scale / 236).toBeCloseTo(.58, 6)
  expect(x + (dx + 73.905 * fit) * scale).toBeCloseTo(128, 0)
  expect(y + (dy + 63.335 * fit) * scale).toBeCloseTo(128, 0)
})
