/**
 * Synthesizes an organic, realistic paper page-flip sound via Web Audio API
 * (filtered noise swoosh + subtle paper-edge rustle). Zero external audio files required.
 */

let bookAudioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;

function getBookAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!bookAudioCtx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    bookAudioCtx = new AudioCtx();
  }
  if (bookAudioCtx.state === 'suspended') {
    bookAudioCtx.resume().catch(() => {});
  }
  return bookAudioCtx;
}

function getPaperNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.45);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  // Pink-ish weighted noise for warm fibrous paper texture
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.95 * b2 + white * 0.048;
    data[i] = (b0 + b1 + b2 + white * 0.22) * 0.72;
  }

  noiseBuffer = buffer;
  return buffer;
}

export function playPageFlipSound(
  muted: boolean,
  style: 'turn' | 'cascade' | 'cover' = 'turn'
): void {
  if (muted) return;
  const ctx = getBookAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const buf = getPaperNoiseBuffer(ctx);

    const dur = style === 'cascade' ? 0.14 : style === 'cover' ? 0.26 : 0.24;
    const peakGain = style === 'cascade' ? 0.075 : style === 'cover' ? 0.13 : 0.125;

    // Layer 1: Soft paper air-swoosh (bandpass sweep)
    const src1 = ctx.createBufferSource();
    src1.buffer = buf;

    const filter1 = ctx.createBiquadFilter();
    filter1.type = 'bandpass';
    filter1.Q.setValueAtTime(style === 'cover' ? 0.9 : 1.35, now);
    filter1.frequency.setValueAtTime(style === 'cover' ? 950 : 1850, now);
    filter1.frequency.exponentialRampToValueAtTime(style === 'cover' ? 320 : 620, now + dur);

    const gain1 = ctx.createGain();
    gain1.gain.setValueAtTime(0.0001, now);
    gain1.gain.exponentialRampToValueAtTime(peakGain, now + dur * 0.22);
    gain1.gain.exponentialRampToValueAtTime(peakGain * 0.55, now + dur * 0.65);
    gain1.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src1.connect(filter1);
    filter1.connect(gain1);
    gain1.connect(ctx.destination);
    src1.start(now);
    src1.stop(now + dur + 0.02);

    // Layer 2: Crisp paper-edge settle rustle (highpass whisper)
    const settleStart = now + dur * 0.42;
    const settleDur = style === 'cascade' ? 0.07 : 0.11;
    const src2 = ctx.createBufferSource();
    src2.buffer = buf;

    const filter2 = ctx.createBiquadFilter();
    filter2.type = 'highpass';
    filter2.frequency.setValueAtTime(style === 'cover' ? 1200 : 2400, settleStart);

    const gain2 = ctx.createGain();
    gain2.gain.setValueAtTime(0.0001, settleStart);
    gain2.gain.exponentialRampToValueAtTime(peakGain * 0.42, settleStart + settleDur * 0.28);
    gain2.gain.exponentialRampToValueAtTime(0.0001, settleStart + settleDur);

    src2.connect(filter2);
    filter2.connect(gain2);
    gain2.connect(ctx.destination);
    src2.start(settleStart, 0.06);
    src2.stop(settleStart + settleDur + 0.02);
  } catch {
    // Audio playback can fail silently if user hasn't interacted yet
  }
}
