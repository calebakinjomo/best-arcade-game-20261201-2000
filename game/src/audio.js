// WebAudio synth sound effects — no audio files, no network. The context is created lazily
// on the first user gesture (browsers block audio before one); every call is guarded, so the
// game plays fine with audio unavailable (headless screenshots included).

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (ctx !== null) return ctx !== null;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.22;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
      return false;
    }
    return true;
  }

  /** Call from a user gesture so the context is allowed to start. */
  function unlock() {
    if (!ensure()) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(freq, endFreq, duration, type, volume, when) {
    if (!ensure() || muted || ctx.state !== 'running') return;
    const t0 = ctx.currentTime + (when || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), t0 + duration);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  function noise(duration, volume, filterFreq, when) {
    if (!ensure() || muted || ctx.state !== 'running') return;
    const t0 = ctx.currentTime + (when || 0);
    const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t0);
  }

  return {
    unlock,
    toggleMute() {
      muted = !muted;
      return muted;
    },
    shoot() { tone(880, 420, 0.09, 'sine', 0.16); },
    kill() { tone(520, 140, 0.18, 'triangle', 0.22); tone(1040, 260, 0.12, 'sine', 0.1, 0.02); },
    hit() { noise(0.25, 0.3, 900); tone(160, 60, 0.3, 'sawtooth', 0.2); },
    dash() { noise(0.18, 0.18, 2400); },
    waveStart() { tone(392, 392, 0.12, 'sine', 0.18); tone(523, 523, 0.12, 'sine', 0.18, 0.1); tone(659, 659, 0.2, 'sine', 0.18, 0.2); },
    waveClear() { tone(523, 523, 0.1, 'sine', 0.16); tone(784, 784, 0.22, 'sine', 0.16, 0.09); },
    king() { tone(110, 55, 0.5, 'sawtooth', 0.22); tone(165, 82, 0.5, 'sawtooth', 0.14, 0.05); },
    over() { tone(330, 55, 1.1, 'sawtooth', 0.2); tone(220, 49, 1.1, 'triangle', 0.16, 0.1); },
  };
}
