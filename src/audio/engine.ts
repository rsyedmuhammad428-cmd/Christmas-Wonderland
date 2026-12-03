/**
 * Synthesized audio (Web Audio API). No audio files, so no licences or downloads.
 *
 * Music: a music-box arrangement of two public-domain carols, "Silent Night" (Franz Gruber, 1818)
 * and "Jingle Bells" (James Lord Pierpont, 1857), over a soft bass, through a gentle synthetic reverb.
 * Effects: short synthesized cues triggered by scene events (gift, ornament, globe, sleigh…).
 *
 * Rules (§6): never autoplays; the AudioContext is only created inside a user gesture; fades in/out;
 * suspends while the tab is hidden.
 */

type Note = [midi: number | null, beats: number]

const n = (name: string): number => {
  const m = /^([A-G])(#|b)?(\d)$/.exec(name)!
  const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1] as 'C']
  return 12 * (Number(m[3]) + 1) + base + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0)
}
const seq = (s: string): Note[] =>
  s
    .trim()
    .split(/\s+/)
    .map((tok) => {
      const [name, beats] = tok.split(':')
      return [name === 'r' ? null : n(name), Number(beats)]
    })

/** Silent Night (6/8, counted in eighths), C major. Public domain. */
const SILENT_NIGHT = {
  beat: 0.42,
  melody: seq(`
    G4:1.5 A4:0.5 G4:1 E4:3  G4:1.5 A4:0.5 G4:1 E4:3
    D5:2 D5:1 B4:3  C5:2 C5:1 G4:3
    A4:2 A4:1 C5:1.5 B4:0.5 A4:1  G4:1.5 A4:0.5 G4:1 E4:3
    A4:2 A4:1 C5:1.5 B4:0.5 A4:1  G4:1.5 A4:0.5 G4:1 E4:3
    D5:2 D5:1 F5:1.5 D5:0.5 B4:1  C5:3 E5:3
    C5:1 G4:1 E4:1 G4:1.5 F4:0.5 D4:1  C4:6
  `),
  bass: seq(`C3:6 C3:6 G2:6 C3:6 F2:6 C3:6 F2:6 C3:6 G2:6 C3:6 C3:3 G2:3 C3:6`),
}

/** Jingle Bells chorus (4/4, counted in quarters), C major. Public domain. */
const JINGLE_BELLS = {
  beat: 0.34,
  melody: seq(`
    E5:1 E5:1 E5:2  E5:1 E5:1 E5:2  E5:1 G5:1 C5:1.5 D5:0.5  E5:4
    F5:1 F5:1 F5:1.5 F5:0.5  F5:1 E5:1 E5:1 E5:0.5 E5:0.5  E5:1 D5:1 D5:1 E5:1  D5:2 G5:2
    E5:1 E5:1 E5:2  E5:1 E5:1 E5:2  E5:1 G5:1 C5:1.5 D5:0.5  E5:4
    F5:1 F5:1 F5:1.5 F5:0.5  F5:1 E5:1 E5:1 E5:0.5 E5:0.5  G5:1 G5:1 F5:1 D5:1  C5:4
  `),
  bass: seq(`C3:4 C3:4 C3:4 C3:4 F2:4 C3:4 G2:4 G2:4 C3:4 C3:4 C3:4 C3:4 F2:4 C3:4 G2:4 C3:4`),
}

const TUNES = [SILENT_NIGHT, JINGLE_BELLS]

/** 0.1 s of 8 kHz mono silence (WAV), used only to unlock iOS media playback. */
const SILENT_WAV = (() => {
  const samples = 800
  const buf = new ArrayBuffer(44 + samples)
  const v = new DataView(buf)
  const str = (o: number, t: string) => [...t].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)))
  str(0, 'RIFF'); v.setUint32(4, 36 + samples, true); str(8, 'WAVE'); str(12, 'fmt ')
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true)
  str(36, 'data'); v.setUint32(40, samples, true)
  for (let i = 0; i < samples; i++) v.setUint8(44 + i, 128)
  let bin = ''
  new Uint8Array(buf).forEach((b) => (bin += String.fromCharCode(b)))
  return 'data:audio/wav;base64,' + btoa(bin)
})()
const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12)

export class AudioEngine {
  private ctx: AudioContext | null = null
  private master!: GainNode
  private musicBus!: GainNode
  private sfxBus!: GainNode
  private reverb!: ConvolverNode
  private musicOn = false
  private sfxOn = false
  private musicLevel = 0.6
  private timer = 0
  private tune = 0
  private step = 0
  private bassStep = 0
  private nextTime = 0
  private nextBassTime = 0
  private tuneStartGap = 0

  /** Must be called from inside a user gesture the first time. Safe to call repeatedly. */
  ensure(): boolean {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctor) return false
      this.ctx = new Ctor()
      const c = this.ctx
      this.master = c.createGain()
      this.master.gain.value = 0.9
      this.master.connect(c.destination)
      this.reverb = c.createConvolver()
      this.reverb.buffer = this.impulse(2.6)
      const wet = c.createGain()
      wet.gain.value = 0.35
      this.reverb.connect(wet).connect(this.master)
      this.musicBus = c.createGain()
      this.musicBus.gain.value = 0
      this.musicBus.connect(this.master)
      this.musicBus.connect(this.reverb)
      this.sfxBus = c.createGain()
      this.sfxBus.gain.value = 0.7
      this.sfxBus.connect(this.master)
      this.sfxBus.connect(this.reverb)
      document.addEventListener('visibilitychange', this.onVisibility)
    }
    this.unlockIosSession()
    // 'interrupted' (iOS: a call, Siri, the lock screen) needs a resume too, not only 'suspended'.
    if (this.ctx.state !== 'running' && document.visibilityState === 'visible') void this.ctx.resume().catch(() => {})
    return true
  }

  /** True once the browser actually lets the context make sound. */
  get running() {
    return this.ctx?.state === 'running'
  }

  private silentEl: HTMLAudioElement | null = null

  /**
   * iPhones mute Web Audio when the ring/silent switch is on, because a bare AudioContext uses the
   * "ambient" audio session. Declaring a "playback" session (Safari 17+), or, on older iOS, keeping a
   * silent <audio> element playing, moves the page to the media channel so the music is heard.
   * Must run inside a user gesture.
   */
  private unlockIosSession() {
    const nav = navigator as Navigator & { audioSession?: { type: string } }
    if (nav.audioSession) {
      try {
        nav.audioSession.type = 'playback'
      } catch {
        /* unsupported value: ignore */
      }
      return
    }
    if (!/iP(hone|ad|od)|Macintosh/.test(navigator.userAgent) || !('ontouchend' in document)) return
    if (!this.silentEl) {
      this.silentEl = new Audio(SILENT_WAV)
      this.silentEl.loop = true
      this.silentEl.setAttribute('playsinline', '')
      this.silentEl.setAttribute('aria-hidden', 'true')
    }
    if (this.silentEl.paused) void this.silentEl.play().catch(() => {})
  }

  get started() {
    return this.ctx !== null
  }

  setMusic(on: boolean) {
    this.musicOn = on
    if (!this.musicOn && !this.sfxOn) this.silentEl?.pause()
    if (!this.ctx) return
    const t = this.ctx.currentTime
    const g = this.musicBus.gain
    g.cancelScheduledValues(t)
    g.setValueAtTime(g.value, t)
    // Fade in over 80 ms, out over 1.2 s. The fade-in was 2 s: the first notes played into a near-silent bus, so the
    // music seemed to start a second or more after the click (measured offline: first audible at 780 ms).
    // Each music-box note has its own soft attack, so a short fade does not click.
    g.linearRampToValueAtTime(on ? this.musicLevel * 0.5 : 0, t + (on ? 0.08 : 1.2))
    if (on && !this.timer) {
      this.nextTime = t + 0.03
      this.nextBassTime = this.nextTime
      this.timer = window.setInterval(() => this.schedule(), 60)
      this.schedule() // first notes now, not on the first interval tick
    }
    if (!on && this.timer) {
      const stopAt = performance.now() + 1300
      const id = this.timer
      setTimeout(() => {
        if (!this.musicOn && this.timer === id) {
          clearInterval(this.timer)
          this.timer = 0
        }
      }, stopAt - performance.now())
    }
  }

  setSfx(on: boolean) {
    this.sfxOn = on
    if (!this.musicOn && !this.sfxOn) this.silentEl?.pause()
  }

  /** Section music level (0..1) from the choreography map; ramps smoothly. */
  setLevel(level: number) {
    this.musicLevel = level
    if (!this.ctx || !this.musicOn) return
    const t = this.ctx.currentTime
    const g = this.musicBus.gain
    g.cancelScheduledValues(t)
    g.setValueAtTime(g.value, t)
    g.linearRampToValueAtTime(level * 0.5, t + 1.5)
  }

  private onVisibility = () => {
    if (!this.ctx) return
    if (document.visibilityState === 'hidden') {
      void this.ctx.suspend()
      this.silentEl?.pause()
    } else if (this.musicOn || this.sfxOn) {
      // May be refused without a gesture on mobile; useAudio retries on the next tap.
      void this.ctx.resume().catch(() => {})
      if (this.silentEl?.paused) void this.silentEl.play().catch(() => {})
    }
  }

  /* ───────── music ───────── */

  private schedule() {
    const c = this.ctx
    if (!c || !this.musicOn) return
    // After a stall (throttled timer, resumed context) never burst-play every missed note at once.
    if (this.nextTime < c.currentTime - 0.05) {
      const shift = c.currentTime + 0.05 - this.nextTime
      this.nextTime += shift
      this.nextBassTime += shift
    }
    const horizon = c.currentTime + 0.25
    const tune = TUNES[this.tune]
    while (this.nextTime < horizon) {
      if (this.step >= tune.melody.length) {
        // Rest between tunes, then switch.
        this.tune = (this.tune + 1) % TUNES.length
        this.step = 0
        this.bassStep = 0
        this.nextTime += 3.2
        this.nextBassTime = this.nextTime
        this.tuneStartGap++
        return
      }
      const [midi, beats] = tune.melody[this.step++]
      const dur = beats * tune.beat
      if (midi !== null) this.musicBox(midi, this.nextTime, Math.min(2.4, dur + 1.4))
      this.nextTime += dur
    }
    while (this.nextBassTime < horizon && this.bassStep < tune.bass.length) {
      const [midi, beats] = tune.bass[this.bassStep++]
      const dur = beats * tune.beat
      if (midi !== null) this.pad(midi, this.nextBassTime, dur)
      this.nextBassTime += dur
    }
  }

  /** Music-box tone: sine fundamental + quiet inharmonic partials, sharp attack, long decay. */
  private musicBox(midi: number, t: number, decay: number) {
    const c = this.ctx!
    const f = hz(midi)
    const out = c.createGain()
    out.gain.setValueAtTime(0, t)
    out.gain.linearRampToValueAtTime(0.16, t + 0.004)
    out.gain.exponentialRampToValueAtTime(0.0005, t + decay)
    out.connect(this.musicBus)
    for (const [mult, amp] of [
      [1, 1],
      [2.0, 0.28],
      [3.01, 0.08],
      [5.4, 0.04],
    ]) {
      const o = c.createOscillator()
      o.type = 'sine'
      o.frequency.value = f * mult
      const g = c.createGain()
      g.gain.value = amp
      o.connect(g).connect(out)
      o.start(t)
      o.stop(t + decay + 0.05)
    }
  }

  /** Warm low pad for the bass line. */
  private pad(midi: number, t: number, dur: number) {
    const c = this.ctx!
    const o = c.createOscillator()
    o.type = 'triangle'
    o.frequency.value = hz(midi)
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 500
    const g = c.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.07, t + 0.25)
    g.gain.setValueAtTime(0.07, t + Math.max(0.3, dur - 0.3))
    g.gain.linearRampToValueAtTime(0, t + dur + 0.2)
    o.connect(lp).connect(g).connect(this.musicBus)
    o.start(t)
    o.stop(t + dur + 0.3)
  }

  /* ───────── effects ───────── */

  play(name: SfxName) {
    if (!this.sfxOn || !this.ensure()) return
    const c = this.ctx!
    const t = c.currentTime + 0.01
    switch (name) {
      case 'bell':
        this.bell(t, 1)
        break
      case 'sleighbells':
        for (let i = 0; i < 8; i++) this.jingle(t + i * 0.09 + Math.random() * 0.03)
        break
      case 'chime':
        this.bell(t, 2, 0.5)
        break
      case 'sparkle':
        ;[84, 88, 91, 96, 100].forEach((m, i) => this.tone(m, t + i * 0.06, 0.6, 0.05))
        break
      case 'shake':
        this.noise(t, 0.12, 2200, 0.12)
        break
      case 'open':
        this.tone(67, t, 1.2, 0.06)
        this.tone(74, t + 0.08, 1.2, 0.05)
        this.tone(79, t + 0.16, 1.6, 0.05)
        break
      case 'swirl':
        this.noise(t, 1.6, 900, 0.07, 3000)
        break
      case 'knock':
        // Three raps on a wooden door, with the music ducked so they are heard over it.
        this.duck(t, 1.1)
        this.rap(t)
        this.rap(t + 0.2)
        this.rap(t + 0.4)
        break
      case 'whoosh':
        this.noise(t, 1.2, 400, 0.12, 1800)
        break
      case 'twinkle':
        this.tone(96, t, 0.5, 0.05)
        this.tone(103, t + 0.07, 0.6, 0.04)
        break
      case 'tick':
        this.tone(79, t, 0.15, 0.03)
        break
    }
  }

  private tone(midi: number, t: number, decay: number, amp: number) {
    const c = this.ctx!
    const o = c.createOscillator()
    o.type = 'sine'
    o.frequency.value = hz(midi)
    const g = c.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(amp, t + 0.005)
    g.gain.exponentialRampToValueAtTime(0.0003, t + decay)
    o.connect(g).connect(this.sfxBus)
    o.start(t)
    o.stop(t + decay + 0.05)
  }

  /** Bell: inharmonic partials typical of a struck bell. */
  private bell(t: number, octave = 1, amp = 0.7) {
    const base = 523.25 * octave
    for (const [r, a, d] of [
      [0.56, 0.4, 1.6],
      [1, 1, 1.4],
      [1.19, 0.5, 1.1],
      [1.71, 0.35, 0.9],
      [2.74, 0.2, 0.6],
    ]) {
      const c = this.ctx!
      const o = c.createOscillator()
      o.frequency.value = base * r
      const g = c.createGain()
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(0.05 * a * amp, t + 0.003)
      g.gain.exponentialRampToValueAtTime(0.0003, t + d)
      o.connect(g).connect(this.sfxBus)
      o.start(t)
      o.stop(t + d + 0.05)
    }
  }

  /** One small sleigh bell: bright, short, slightly random pitch. */
  private jingle(t: number) {
    const c = this.ctx!
    const f = 2600 + Math.random() * 900
    for (const r of [1, 1.5, 2.3]) {
      const o = c.createOscillator()
      o.type = 'triangle'
      o.frequency.value = f * r
      const g = c.createGain()
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(0.018, t + 0.002)
      g.gain.exponentialRampToValueAtTime(0.0002, t + 0.25)
      o.connect(g).connect(this.sfxBus)
      o.start(t)
      o.stop(t + 0.3)
    }
  }

  private noise(t: number, dur: number, freq: number, amp: number, sweepTo?: number) {
    const c = this.ctx!
    const src = c.createBufferSource()
    src.buffer = this.noiseBuffer(dur)
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 1.2
    bp.frequency.setValueAtTime(freq, t)
    if (sweepTo) bp.frequency.exponentialRampToValueAtTime(sweepTo, t + dur * 0.5)
    if (sweepTo) bp.frequency.exponentialRampToValueAtTime(freq, t + dur)
    const g = c.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(amp, t + Math.min(0.05, dur * 0.3))
    g.gain.linearRampToValueAtTime(0, t + dur)
    src.connect(bp).connect(g).connect(this.sfxBus)
    src.start(t)
    src.stop(t + dur + 0.05)
  }

  /**
   * One knuckle rap on a wooden door. The old knock was a 140→60 Hz sine thump: phone and laptop speakers
   * barely reproduce anything below ~200 Hz, so it was close to silent there, and inaudible under the music.
   * This one puts its energy where small speakers work: a short bandpassed "tock" (noise at ~1.4 kHz)
   * for the knuckle, plus a hollow wooden body resonance (~230 Hz and ~520 Hz).
   */
  private rap(t: number) {
    const c = this.ctx!
    // Knuckle click
    const src = c.createBufferSource()
    src.buffer = this.noiseBuffer(0.1)
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 1400
    bp.Q.value = 2.5
    const cg = c.createGain()
    cg.gain.setValueAtTime(0, t)
    cg.gain.linearRampToValueAtTime(0.9, t + 0.002)
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.045)
    src.connect(bp).connect(cg).connect(this.sfxBus)
    src.start(t)
    src.stop(t + 0.06)
    // Wooden body
    for (const [f0, amp, decay] of [
      [230, 0.32, 0.12],
      [520, 0.16, 0.07],
    ]) {
      const o = c.createOscillator()
      o.type = 'triangle'
      o.frequency.setValueAtTime(f0 * 1.15, t)
      o.frequency.exponentialRampToValueAtTime(f0, t + 0.03)
      const g = c.createGain()
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(amp, t + 0.003)
      g.gain.exponentialRampToValueAtTime(0.0005, t + decay)
      o.connect(g).connect(this.sfxBus)
      o.start(t)
      o.stop(t + decay + 0.02)
    }
  }

  /** Briefly lowers the music so a short effect is heard over it, then restores the section level. */
  private duck(t: number, dur: number) {
    if (!this.musicOn) return
    const g = this.musicBus.gain
    const level = this.musicLevel * 0.5
    g.cancelScheduledValues(t)
    g.setValueAtTime(g.value, t)
    g.linearRampToValueAtTime(level * 0.35, t + 0.05)
    g.setValueAtTime(level * 0.35, t + dur)
    g.linearRampToValueAtTime(level, t + dur + 0.4)
  }

  private noiseCache = new Map<number, AudioBuffer>()
  private noiseBuffer(dur: number) {
    const key = Math.ceil(dur * 10)
    let b = this.noiseCache.get(key)
    if (!b) {
      const c = this.ctx!
      b = c.createBuffer(1, Math.ceil(c.sampleRate * (key / 10)), c.sampleRate)
      const d = b.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
      this.noiseCache.set(key, b)
    }
    return b
  }

  /** Synthetic reverb tail: decaying stereo noise. */
  private impulse(seconds: number) {
    const c = this.ctx!
    const len = Math.floor(c.sampleRate * seconds)
    const buf = c.createBuffer(2, len, c.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch)
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3)
    }
    return buf
  }
}

export type SfxName = 'bell' | 'sleighbells' | 'chime' | 'sparkle' | 'shake' | 'open' | 'swirl' | 'knock' | 'whoosh' | 'twinkle' | 'tick'

export const audio = new AudioEngine()
