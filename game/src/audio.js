// Tiny synthesised sounds: no audio files, everything is generated with
// WebAudio. Nothing plays until the first user gesture (the browser's rule),
// and the mute toggle survives the session.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (ctx !== null) return true;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return false;
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.25;
      master.connect(ctx.destination);
    } catch {
      return false;
    }
    return true;
  }

  function unlock() {
    if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (muted || !ensure()) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, vol, lowFreq) {
    if (muted || !ensure()) return;
    const t = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t);
  }

  return {
    unlock,
    toggleMute() {
      muted = !muted;
      return muted;
    },
    place() {
      tone(180, 0.08, 'triangle', 0.5, 90);
      noise(0.05, 0.2, 1200);
    },
    erase() {
      tone(320, 0.06, 'sine', 0.3, 180);
    },
    boom() {
      noise(0.6, 0.9, 900);
      tone(70, 0.5, 'sine', 0.8, 35);
    },
    quake() {
      noise(1.4, 0.5, 300);
      tone(55, 1.2, 'sine', 0.4, 40);
    },
    click() {
      tone(660, 0.05, 'sine', 0.25);
    },
    result(good) {
      if (good) {
        tone(523, 0.12, 'triangle', 0.4);
        setTimeout(() => tone(659, 0.12, 'triangle', 0.4), 110);
        setTimeout(() => tone(784, 0.2, 'triangle', 0.4), 220);
      } else {
        tone(220, 0.25, 'sawtooth', 0.25, 110);
      }
    },
  };
}
