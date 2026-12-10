import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ default: { app: { getPath: () => '' } } }))
const { moveOldProfile } = await import('../src/main/paths')

let dir = ''
afterEach(() => { if (dir) rmSync(dir, { recursive: true, force: true }) })
const fresh = () => (dir = mkdtempSync(join(tmpdir(), 'burun-profile-')))

it('moves the Yogurt profile to Burun once', () => {
  const appData = fresh()
  mkdirSync(join(appData, 'Yogurt', 'notes'), { recursive: true })
  writeFileSync(join(appData, 'Yogurt', 'settings.json'), '{"theme":"dark"}')
  expect(moveOldProfile(appData, {})).toBe('moved')
  expect(readFileSync(join(appData, 'Burun', 'settings.json'), 'utf8')).toBe('{"theme":"dark"}')
  expect(existsSync(join(appData, 'Burun', 'notes'))).toBe(true)
  expect(existsSync(join(appData, 'Yogurt'))).toBe(false)
  expect(moveOldProfile(appData, {})).toBe('none')
})

it('leaves both alone when Burun already has a profile, or in a test profile', () => {
  const appData = fresh()
  mkdirSync(join(appData, 'Yogurt')); mkdirSync(join(appData, 'Burun'))
  expect(moveOldProfile(appData, {})).toBe('none')
  expect(existsSync(join(appData, 'Yogurt'))).toBe(true)
  rmSync(join(appData, 'Burun'), { recursive: true })
  expect(moveOldProfile(appData, { YOGURT_USER_DATA: '/tmp/x' })).toBe('none')
  expect(existsSync(join(appData, 'Yogurt'))).toBe(true)
})
