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

it('uses the approved bun and Nunito Black outlines in the renderer and packaging', () => {
  const hash = (path: string) => createHash('sha256').update(path).digest('hex')
  expect(hash(MARK)).toBe('64f05fbaef72de9d0a4cc22eeea6ca8da9534defb868da588afb765c50c9dbd5')
  expect(hash(WORD)).toBe('ab9ab2a4506d6a52ff436cf906738df995637da6f456fb8cbd2147ee9c216803')
  expect(paths(svg('logo.svg'))).toEqual([MARK])
  expect(paths(svg('wordmark.svg'))).toEqual([WORD])
  expect(paths(svg('icon.svg'))).toEqual([MARK])
  const lockup = renderToStaticMarkup(createElement(Wordmark, { height: 22 }))
  expect(paths(lockup)).toEqual([MARK, WORD])
  expect(lockup).toContain('viewBox="0 0 586.052 118.201"')
  expect(lockup).toContain('translate(0 30.7323) scale(0.671861688)')
  expect(lockup).toContain('translate(148.952 0)')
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
