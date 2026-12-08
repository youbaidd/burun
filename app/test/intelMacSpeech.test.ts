import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { appleSilicon, asrCandidates, pickAsr, type Catalog, type Hardware } from '@yogurt/picker'
import bundled from '../../catalog/catalog.json'
import { SetupController, type ParakeetDeps, type SetupDeps, type SpeedDeps, type SpeedResult } from '../src/main/setup'
import { fakeDownloadDeps } from '../src/main/fake'
import type { DownloadDeps } from '../src/main/downloader'
import { onAppleSilicon, toHardware } from '../src/main/hardware'
import { readSpeechChoice, speechOptions, validSpeechChoice } from '../src/main/speechChoice'

const catalog = bundled as unknown as Catalog
const file = (url: string) => decodeURIComponent(new URL(url).pathname.split('/').pop()!)
const asr = (id: string) => catalog.asr.find((a) => a.id === id)!
const PARAKEET = file(catalog.parakeet!.url), SMALL = file(asr('whisper-small-q5_1').url), TURBO = file(asr('whisper-large-v3-turbo-q5_0').url), BASE = file(asr('whisper-base-q5_1').url)

// a 2017 iMac (i7-7700K, 32 GB) running macOS 15 through OpenCore Legacy Patcher
const imacSys = { platform: 'darwin', arch: 'x64', cpuModel: 'Intel(R) Core(TM) i7-7700K CPU @ 4.20GHz', totalRamBytes: 34_359_738_368, freeDiskGB: 300, cores: 8 }
const imac: Hardware = toHardware(imacSys)
const m1: Hardware = { os: 'darwin', arch: 'arm64', cpuModel: 'Apple M1 Max', totalRamGB: 32, freeDiskGB: 500, gpu: { kind: 'unified', name: 'Apple M1 Max', vramGB: 24 } }

function recorder() {
  const asked: string[] = []
  const inner = fakeDownloadDeps({ stepMs: 0 })
  const download: DownloadDeps['download'] = async (url, dir, name, onProgress, signal) => {
    asked.push(file(url))
    return inner.download(url, dir, name, onProgress, signal)
  }
  return { asked, deps: { ...inner, download } as DownloadDeps }
}

function speed(rtf: Record<string, number | null>) {
  const timed: string[] = []
  let stored: SpeedResult | undefined
  const deps: SpeedDeps = {
    measure: async (path) => { const id = catalog.asr.find((a) => path.includes(file(a.url)))!.id; timed.push(id); return { rtf: rtf[id] ?? null } },
    load: () => stored, save: (r) => { stored = r },
  }
  return { deps, timed }
}

const parakeet = (over: Partial<ParakeetDeps> = {}): ParakeetDeps => ({ off: () => null, wantsWhisper: () => false, quietPollMs: 1, ...over })

function setup(over: Partial<SetupDeps>) {
  const rec = recorder()
  const c = new SetupController({ getHardware: async () => m1, getCatalog: async () => catalog, modelsDir: mkdtempSync(join(tmpdir(), 'yogurt-intel-')), download: rec.deps, sha256Override: 'FAKE', retryDelaysMs: [0, 0], ...over })
  return { c, rec }
}

describe('an Intel Mac', () => {
  it('is not Apple silicon: no shared graphics, its processor cores counted, like a PC without a graphics card', () => {
    expect(appleSilicon(imac)).toBe(false)
    expect(appleSilicon(m1)).toBe(true)
    expect(imac).toMatchObject({ os: 'darwin', arch: 'x64', totalRamGB: 34.4, gpu: { kind: 'none', name: '', vramGB: 0 }, cores: 8 })
    // whatever the notes engine might report, the Intel build's whisper and notes model run on the processor
    expect(toHardware(imacSys, { gpuType: 'metal', vramTotalGB: 8, unifiedGB: 0, gpuNames: ['AMD Radeon Pro 580'] }).gpu.kind).toBe('none')
  })

  it('runs its speech servers on the processor; Apple silicon (and fake mode) on Metal', () => {
    expect(onAppleSilicon('darwin', 'x64')).toBe(false)
    expect(onAppleSilicon('darwin', 'arm64')).toBe(true)
    expect(onAppleSilicon('darwin', 'x64', true)).toBe(true)
    expect(onAppleSilicon('win32', 'x64')).toBe(false)
  })

  it('times the speech models like Windows and Linux, leaving out turbo, which needs graphics', () => {
    expect(asrCandidates(m1, catalog)).toEqual([])
    const ids = asrCandidates(imac, catalog).map((a) => a.id)
    expect(ids).not.toContain('whisper-large-v3-turbo-q5_0')
    expect(ids[0]).toBe('whisper-small-q5_1')
    // without the speed check, the processor-only rule still keeps turbo off it
    expect(pickAsr(imac, catalog).model.id).toBe('whisper-small-q5_1')
  })

  it('setup runs the speed check and keeps the first model that keeps up', async () => {
    const s = speed({ 'whisper-small-q5_1': 0.4 })
    const { c, rec } = setup({ getHardware: async () => imac, speed: s.deps })
    await c.start(); await c.idle()
    expect(c.state.phase).toBe('ready')
    expect(s.timed).toEqual(['whisper-small-q5_1'])
    expect(rec.asked).toContain(SMALL)
    expect(rec.asked).not.toContain(TURBO)
  })
})

describe('the speech model picked in Settings → Models', () => {
  it('offers Parakeet and every whisper, including the last-resort ones', () => {
    const o = speechOptions(catalog)
    expect(o[0]).toMatchObject({ id: catalog.parakeet!.id, engine: 'parakeet' })
    expect(o.slice(1).map((x) => x.id)).toEqual(catalog.asr.map((a) => a.id))
    expect(o.slice(1).every((x) => x.engine === 'whisper')).toBe(true)
  })

  it('reads auto for anything this build does not have, and validates what the screen sends', () => {
    expect(readSpeechChoice({}, catalog)).toEqual({ model: 'auto', afterMeeting: false })
    expect(readSpeechChoice({ speechModel: 'whisper-nowhere' }, catalog).model).toBe('auto')
    expect(readSpeechChoice({ speechModel: 'whisper-small-q5_1', speechAfterMeeting: true }, catalog)).toEqual({ model: 'whisper-small-q5_1', afterMeeting: true })
    expect(validSpeechChoice({ model: 'auto', afterMeeting: false }, catalog)).toEqual({ model: 'auto', afterMeeting: false })
    expect(validSpeechChoice({ model: 'whisper-nowhere', afterMeeting: false }, catalog)).toBeNull()
    expect(validSpeechChoice({ model: 'whisper-small-q5_1' }, catalog)).toBeNull()
    expect(validSpeechChoice('whisper-small-q5_1', catalog)).toBeNull()
  })

  it('a whisper picked by hand is used for every language: no Parakeet, no speed check', async () => {
    const s = speed({ 'whisper-small-q5_1': 0.4 })
    const { c, rec } = setup({ getHardware: async () => imac, speed: s.deps, parakeet: parakeet(), speechChoice: () => ({ model: 'whisper-large-v3-turbo-q5_0', afterMeeting: false }) })
    await c.start(); await c.idle()
    expect(c.state.phase).toBe('ready')
    expect(s.timed).toEqual([])
    expect(rec.asked).toContain(TURBO)
    expect(rec.asked).not.toContain(PARAKEET)
    expect(c.installed()).toMatchObject({ asr: expect.stringContaining(TURBO), asrCpu: true })
    expect(c.installed()?.parakeet).toBeUndefined()
    expect(c.installed()?.asrAfterMeeting).toBeUndefined()
  })

  it('a whisper picked by hand can read meetings after they end instead of live', async () => {
    const { c } = setup({ getHardware: async () => imac, speed: speed({}).deps, speechChoice: () => ({ model: 'whisper-large-v3-turbo-q5_0', afterMeeting: true }) })
    await c.start(); await c.idle()
    expect(c.installed()).toMatchObject({ asr: expect.stringContaining(TURBO), asrAfterMeeting: true })
  })

  it('a last-resort whisper can be picked too, and Apple silicon keeps it on the graphics', async () => {
    const { c, rec } = setup({ speechChoice: () => ({ model: 'whisper-base-q5_1', afterMeeting: false }) })
    await c.start(); await c.idle()
    expect(rec.asked).toContain(BASE)
    expect(rec.asked).not.toContain(TURBO)
    expect(c.installed()?.asrCpu).toBeUndefined()
  })

  it('Parakeet picked by hand is used even where its speed check says it is too slow', async () => {
    const measured: string[] = []
    const s = speed({})
    const { c, rec } = setup({ getHardware: async () => imac, speed: s.deps, parakeet: parakeet({ measure: async (m) => { measured.push(m); return 3 } }), speechChoice: () => ({ model: catalog.parakeet!.id, afterMeeting: true }) })
    await c.start(); await c.idle()
    expect(measured).toEqual([])
    expect(rec.asked).toContain(PARAKEET)
    expect(c.installed()?.parakeet).toContain(PARAKEET)
    // Parakeet only reads live
    expect(c.installed()?.asrAfterMeeting).toBeUndefined()
  })

  it('auto leaves setup as it was', async () => {
    const measured: string[] = []
    const { c } = setup({ getHardware: async () => imac, speed: speed({ 'whisper-small-q5_1': 0.4 }).deps, parakeet: parakeet({ measure: async (m) => { measured.push(m); return 3 } }), speechChoice: () => ({ model: 'auto', afterMeeting: false }) })
    await c.start(); await c.idle()
    expect(measured).toHaveLength(1)
    expect(c.installed()?.parakeet).toBeUndefined()
  })
})
