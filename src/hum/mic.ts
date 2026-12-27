// The microphone on the audio clock.

const TAP = `registerProcessor('tap', class extends AudioWorkletProcessor {
  process([[channel]]) { if (channel) this.port.postMessage([currentTime, channel.slice()]); return true }
})`
let tapReady: Promise<void> | undefined

export interface Mic {
  /** Seconds between a sound leaving the page and its echo from a singer reaching us, as far as the browser knows. */
  lag: number
  inputs: { id: string; label: string }[]
  /** The recording between two moments of the audio clock. */
  cut(from: number, to: number): Float32Array
  close(): void
}

/** Opened only for a take. Bluetooth headphones sound awful while their microphone is on. */
export async function openMic(ctx: AudioContext, deviceId: string): Promise<Mic> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { deviceId: deviceId ? { exact: deviceId } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  })
  const release = () => stream.getTracks().forEach((t) => t.stop())
  try {
    tapReady ??= ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([TAP], { type: 'text/javascript' })))
    await tapReady
    const blocks: [number, Float32Array][] = []
    const source = new MediaStreamAudioSourceNode(ctx, { mediaStream: stream })
    const tap = new AudioWorkletNode(ctx, 'tap', { channelCount: 1, channelCountMode: 'explicit' })
    const mute = new GainNode(ctx, { gain: 0 })
    tap.port.onmessage = ({ data }) => blocks.push(data)
    source.connect(tap).connect(mute).connect(ctx.destination)
    // Names are only given away once the microphone is allowed.
    const devices = await navigator.mediaDevices.enumerateDevices()
    const settings = stream.getAudioTracks()[0].getSettings() as MediaTrackSettings & { latency?: number }
    return {
      lag: ctx.baseLatency + (ctx.outputLatency || 0) + (settings.latency ?? 0.01),
      inputs: devices.filter((d) => d.kind === 'audioinput' && d.deviceId !== 'default').map((d) => ({ id: d.deviceId, label: d.label })),
      cut(from, to) {
        const out = new Float32Array(Math.max(1, Math.round((to - from) * ctx.sampleRate)))
        // From the back: mostly the last moment is wanted.
        for (let b = blocks.length - 1; b >= 0; b--) {
          const [t, data] = blocks[b]
          const at = Math.round((t - from) * ctx.sampleRate)
          if (at >= out.length) continue
          if (at + data.length <= 0) break
          for (let i = Math.max(0, -at); i < data.length && at + i < out.length; i++) out[at + i] = data[i]
        }
        return out
      },
      close() {
        source.disconnect()
        tap.disconnect()
        mute.disconnect()
        release()
      },
    }
  } catch (e) {
    release()
    throw e
  }
}
