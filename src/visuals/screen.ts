import { LAYERS } from '../engine/types'
import { PICTURES } from './director'
import { CORNERS, LENS, SHADERS } from './shaders'
import { fit, type Row } from './page'
import { BANDS, WAVE, type Frame, type Senses, type Voiced } from './signal'
import type { Voyage } from './voyage'

const ROWS = 256
const PAGE = 1024
/** Lines the pictures are drawn with at most. The lens brings them to the size of the screen. */
const LINES = 1080
const SHARPNESS = [1, 0.75, 0.55, 0.4]
/** Seconds for one picture to turn into the next. */
const MELT = 0.9

interface Program {
  use: () => void
  set: (name: string, ...v: number[]) => void
  whole: (name: string, v: number) => void
  fours: (name: string, v: number[]) => void
  matrix: (name: string, v: number[]) => void
}

/** Draws everything with WebGL. A picture always sees the one before it, that is where the trails come from. */
export class Screen {
  private gl: WebGL2RenderingContext
  private programs: Program[]
  private lens: Program
  private targets: { texture: WebGLTexture; frame: WebGLFramebuffer }[] = []
  private size = [0, 0]
  private history: WebGLTexture
  private wave: WebGLTexture
  private code: WebGLTexture
  private written: string | null = null
  /** The readable code: its letters, and for every letter how much it glows and whose it is. */
  private text: WebGLTexture
  private lit: WebGLTexture
  private rows: Row[] = []
  private cells = { wide: 1, high: 1, data: new Uint8Array(2) }
  private block = [0, 0, 1, 1]
  private laidOut = ''
  private words = 0
  private row = 0
  private rowTime = 0
  private melt = 0
  /** Steps down for a picture this machine cannot draw fast enough. */
  private sharp = PICTURES.map(() => 0)
  private pace = { time: 0, frames: 0 }
  private palette = [1, 0, 0, 0, 1, 0, 0, 0, 1]

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' })
    if (!gl) throw new Error('This browser has no WebGL 2')
    this.gl = gl
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('This graphics card cannot draw the visuals')
    gl.bindVertexArray(gl.createVertexArray())
    const all = [...SHADERS, LENS].map((source) => this.compile(source))
    this.lens = all.pop()!
    this.programs = all
    this.history = this.sheet(BANDS, ROWS, gl.CLAMP_TO_EDGE, gl.REPEAT)
    this.wave = this.sheet(WAVE, 1, gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WAVE, 1, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(WAVE).fill(128))
    this.code = gl.createTexture()
    this.text = this.sheet(1, 1, gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE)
    this.lit = this.sheet(1, 1, gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE)
  }

  private compile(source: string): Program {
    const { gl } = this
    const program = gl.createProgram()
    for (const [type, text] of [[gl.VERTEX_SHADER, CORNERS], [gl.FRAGMENT_SHADER, source]] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, text)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader) ?? 'shader')
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    const places = new Map<string, WebGLUniformLocation | null>()
    const at = (name: string) => {
      if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name))
      return places.get(name)!
    }
    return {
      use: () => gl.useProgram(program),
      set: (name, ...v) => (v.length === 1 ? gl.uniform1f(at(name), v[0]) : gl.uniform2f(at(name), v[0], v[1])),
      whole: (name, v) => gl.uniform1i(at(name), v),
      fours: (name, v) => gl.uniform4fv(at(name), v),
      matrix: (name, v) => gl.uniformMatrix3fv(at(name), false, v),
    }
  }

  /** A texture of single bytes. */
  private sheet(width: number, height: number, across: number, down: number) {
    const { gl } = this
    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, width, height, 0, gl.RED, gl.UNSIGNED_BYTE, null)
    this.filter(gl.LINEAR, across, down)
    return texture
  }

  private filter(min: number, across: number, down: number) {
    const { gl } = this
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, across)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, down)
  }

  /** New canvases to draw on. What was there is stretched over, so nobody sees the change. */
  private resize(width: number, height: number) {
    const { gl } = this
    if (width === this.size[0] && height === this.size[1]) return
    const old = this.targets
    this.targets = [0, 1].map(() => {
      const texture = gl.createTexture()
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(width, height))) + 1, gl.RGBA16F, width, height)
      this.filter(gl.LINEAR_MIPMAP_LINEAR, gl.MIRRORED_REPEAT, gl.MIRRORED_REPEAT)
      const frame = gl.createFramebuffer()
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
      return { texture, frame }
    })
    if (old.length) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, old[0].frame)
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.targets[0].frame)
      gl.blitFramebuffer(0, 0, this.size[0], this.size[1], 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.LINEAR)
      for (const { texture, frame } of old) {
        gl.deleteTexture(texture)
        gl.deleteFramebuffer(frame)
      }
    }
    this.size = [width, height]
  }

  /** Fills a page with the running code, over and over, so that it can be papered onto walls. */
  private write(code: string) {
    if (code === this.written) return
    this.written = code
    const { gl } = this
    const page = new OffscreenCanvas(PAGE, PAGE)
    const g = page.getContext('2d')!
    g.fillStyle = '#000'
    g.fillRect(0, 0, PAGE, PAGE)
    g.fillStyle = '#fff'
    g.font = '700 30px ui-monospace, "SF Mono", Menlo, monospace'
    g.textBaseline = 'top'
    const wide = Math.floor(PAGE / g.measureText('x').width)
    const text = (code || 'silence').replace(/\s+/g, ' ')
    const lines = text.match(new RegExp(`.{1,${wide}}`, 'g'))!
    for (let i = 0; i * 40 < PAGE - 30; i++) g.fillText(lines[i % lines.length], 0, i * 40 + 5)
    gl.bindTexture(gl.TEXTURE_2D, this.code)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, page)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    this.filter(gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT, gl.REPEAT)
    gl.generateMipmap(gl.TEXTURE_2D)
  }

  /** Sets the code in the biggest letters that fit, again whenever it or the screen changes. */
  private layOut(voices: Voiced[], width: number) {
    const key = `${width} ${voices.map((v) => v.code).join('\0')}`
    if (key === this.laidOut) return
    this.laidOut = key
    const { gl } = this
    const { size, letter, line, rows } = fit(voices, width, LINES)
    const wide = Math.max(1, ...rows.map((r) => r.text.length))
    const high = Math.max(1, rows.length)
    this.rows = rows
    this.cells = { wide, high, data: new Uint8Array(wide * high * 2) }
    rows.forEach(({ voice }, y) => {
      const hue = LAYERS.indexOf(voices[voice].layer) / LAYERS.length
      for (let x = 0; x < wide; x++) this.cells.data[(y * wide + x) * 2 + 1] = hue * 255
    })
    const [w, h] = [wide * letter, high * line]
    this.block = [(1 - w / width) / 2, (1 - h / LINES) / 2, w / width, h / LINES]
    const page = new OffscreenCanvas(Math.ceil(w), Math.ceil(h))
    const g = page.getContext('2d')!
    g.fillRect(0, 0, page.width, page.height)
    g.fillStyle = '#fff'
    g.font = `600 ${size}px ui-monospace, "SF Mono", Menlo, monospace`
    g.textBaseline = 'middle'
    // Letter by letter, so each sits in its cell whatever the font.
    rows.forEach(({ text }, y) => [...text].forEach((c, x) => g.fillText(c, x * letter, (y + 0.5) * line)))
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.text)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, page)
  }

  /** Letters light up with their note and fade. */
  private glow(voices: Voiced[], passed: number) {
    const { gl } = this
    const { wide, high, data } = this.cells
    const fade = Math.exp(-7 * passed)
    for (let i = 0; i < data.length; i += 2) data[i] *= fade
    this.rows.forEach(({ voice, start, text }, y) => {
      for (const [from, to] of voices[voice]?.lit ?? [])
        for (let x = Math.max(0, from - start); x < Math.min(text.length, to - start); x++) data[(y * wide + x) * 2] = 255
    })
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.lit)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, wide, high, 0, gl.RG, gl.UNSIGNED_BYTE, data)
  }

  /** The next picture is a different one. */
  change() {
    this.melt = 1
    this.pace = { time: 0, frames: 0 }
  }

  /** Watches the speed and draws with fewer lines before it stutters. */
  private watch(picture: number, passed: number) {
    // A gap that long was a covered window, not a slow picture.
    if (passed > 0.25 || this.melt > 0) return
    this.pace.time += passed
    if (++this.pace.frames < 50) return
    if (this.pace.time / this.pace.frames > 1 / 42 && this.sharp[picture] < SHARPNESS.length - 1) this.sharp[picture]++
    this.pace = { time: 0, frames: 0 }
  }

  draw(frame: Frame | null, senses: Senses, voyage: Voyage, look: { picture: number; mirror: number; words: boolean; palette: number[][] }, time: number, passed: number) {
    const { gl, canvas } = this
    if (gl.isContextLost()) return
    this.watch(look.picture, passed)
    const ratio = Math.min(devicePixelRatio, 2)
    const [width, height] = [canvas.clientWidth, canvas.clientHeight].map((v) => Math.max(1, Math.round(v * ratio)))
    if (canvas.width !== width || canvas.height !== height) [canvas.width, canvas.height] = [width, height]
    const lines = Math.min(LINES, height) * SHARPNESS[this.sharp[look.picture]]
    this.resize(Math.max(1, Math.round((lines * width) / height)), Math.round(lines) || 1)

    this.melt = Math.max(0, this.melt - passed / MELT)
    this.palette = this.palette.map((v, i) => v + (look.palette[Math.floor(i / 3)][i % 3] - v) * (1 - Math.exp(-3 * passed)))
    this.remember(frame, passed)
    const voices = frame?.running ? frame.code : []
    this.write(voices.map((v) => v.code).join('\n'))
    // Two pages of code on top of each other would only be noise.
    const shown = look.words && voices.length && PICTURES[look.picture].name !== 'code' ? 1 : 0
    this.words += (shown - this.words) * (1 - Math.exp(-5 * passed))
    if (shown) {
      this.layOut(voices, Math.round((LINES * width) / height))
      this.glow(voices, passed)
    }

    const [from, to] = this.targets
    const program = this.programs[look.picture]
    program.use()
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.frame)
    gl.viewport(0, 0, this.size[0], this.size[1])
    for (const [i, [name, texture]] of Object.entries({ before: from.texture, history: this.history, wave: this.wave, code: this.code, text: this.text, lit: this.lit }).entries()) {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      program.whole(name, i)
    }
    const { kick, clap, drop, tension, energy, flow, steps, loud } = senses
    const values = { time: time % 3600, kick, clap, drop, tension, energy, flow, steps, bass: loud.bass, lead: loud.lead, hats: loud.hats, perc: loud.perc, atmos: loud.atmos }
    for (const [name, v] of Object.entries(values)) program.set(name, v)
    program.set('size', this.size[0], this.size[1])
    program.set('beat', frame?.running ? (frame.position * 4) % 1 : 0)
    program.set('awake', frame?.running ? 1 : 0)
    program.set('melt', this.melt)
    program.set('row', (this.row + 0.5) / ROWS)
    program.set('words', this.words)
    program.fours('block', this.block)
    program.whole('mirror', look.mirror)
    program.matrix('palette', this.palette)
    if (PICTURES[look.picture].name === 'planets') {
      program.fours('eye', [...voyage.eye, voyage.speed])
      program.fours('path', voyage.tail())
      program.matrix('camera', voyage.camera.flat())
      program.set('big', voyage.big)
      program.whole('here', voyage.here.planet)
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, to.texture)
    gl.generateMipmap(gl.TEXTURE_2D)
    this.lens.use()
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, width, height)
    for (const [name, v] of Object.entries({ time: time % 3600, kick, clap, tension, drop })) this.lens.set(name, v)
    this.lens.set('size', width, height)
    this.lens.whole('before', 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    this.targets.reverse()
  }

  /** The spectrum of the last seconds, one row for every sixtieth of a second, on any display. */
  private remember(frame: Frame | null, passed: number) {
    const { gl } = this
    const live = frame?.running ? frame : null
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.history)
    this.rowTime = Math.min(this.rowTime + passed, 0.2)
    for (; this.rowTime >= 1 / 60; this.rowTime -= 1 / 60) {
      this.row = (this.row + 1) % ROWS
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, this.row, BANDS, 1, gl.RED, gl.UNSIGNED_BYTE, live?.spectrum ?? new Uint8Array(BANDS))
    }
    if (!live) return
    gl.bindTexture(gl.TEXTURE_2D, this.wave)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WAVE, 1, gl.RED, gl.UNSIGNED_BYTE, live.wave)
  }
}
