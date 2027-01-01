"use client";

export type SoundKind =
  | "tap"
  | "nav"
  | "pop"
  | "copy"
  | "undo"
  | "boop"
  | "resist"
  | "cheer"
  | "quest"
  | "levelup"
  | "inhale"
  | "hold"
  | "exhale"
  | "smoke"
  | "toggle";

interface AudioEngine {
  ctx: AudioContext;
  dry: GainNode;
  wet: GainNode;
  noiseBuffer: AudioBuffer;
}

let engine: AudioEngine | null = null;
let boopCounter = 0;

/** Soft 1.35s velvet room impulse response generated in memory (zero external files) */
function createImpulseResponse(ctx: AudioContext): AudioBuffer {
  const duration = 1.35;
  const length = Math.floor(ctx.sampleRate * duration);
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const channel = impulse.getChannelData(ch);
    let smooth = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, 3.1) * Math.min(1, i / (ctx.sampleRate * 0.015));
      const white = Math.random() * 2 - 1;
      smooth = smooth * 0.72 + white * 0.28;
      channel[i] = smooth * env * 0.75;
    }
  }
  return impulse;
}

/** Smooth stereo pink-ish noise buffer for organic airy breath swells */
function createBreathNoise(ctx: AudioContext): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * 2.4);
  const buf = ctx.createBuffer(2, length, ctx.sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.015) * 1.45;
    }
  }
  return buf;
}

function getEngine(): AudioEngine | null {
  if (typeof window === "undefined") return null;
  const AudioContextClass =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return null;

  if (!engine) {
    const ctx = new AudioContextClass();

    const masterFilter = ctx.createBiquadFilter();
    masterFilter.type = "lowpass";
    masterFilter.frequency.setValueAtTime(3800, ctx.currentTime);
    masterFilter.Q.setValueAtTime(0.5, ctx.currentTime);

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-20, ctx.currentTime);
    compressor.knee.setValueAtTime(24, ctx.currentTime);
    compressor.ratio.setValueAtTime(3.5, ctx.currentTime);
    compressor.attack.setValueAtTime(0.01, ctx.currentTime);
    compressor.release.setValueAtTime(0.26, ctx.currentTime);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.52, ctx.currentTime);

    const dry = ctx.createGain();
    dry.gain.setValueAtTime(0.84, ctx.currentTime);

    const wet = ctx.createGain();
    wet.gain.setValueAtTime(0.38, ctx.currentTime);

    const convolver = ctx.createConvolver();
    convolver.buffer = createImpulseResponse(ctx);

    dry.connect(masterFilter);
    wet.connect(convolver);
    convolver.connect(masterFilter);
    masterFilter.connect(compressor);
    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    engine = {
      ctx,
      dry,
      wet,
      noiseBuffer: createBreathNoise(ctx),
    };
  }

  if (engine.ctx.state === "suspended") {
    void engine.ctx.resume().catch(() => {});
  }

  return engine;
}

function routeVoice(e: AudioEngine, node: AudioNode, sendAmount: number = 0.65) {
  node.connect(e.dry);
  if (sendAmount > 0) {
    const send = e.ctx.createGain();
    send.gain.setValueAtTime(sendAmount, e.ctx.currentTime);
    node.connect(send);
    send.connect(e.wet);
  }
}

/** Cute warm felt-piano / kalimba voice with soft octave overtone */
function playFeltKey(
  e: AudioEngine,
  freq: number,
  startOffset: number,
  duration: number,
  volume: number,
  reverbSend: number = 0.58
) {
  const { ctx } = e;
  const start = ctx.currentTime + startOffset;

  const voiceGain = ctx.createGain();
  voiceGain.gain.setValueAtTime(0.0001, start);
  voiceGain.gain.linearRampToValueAtTime(volume, start + 0.01);
  voiceGain.gain.exponentialRampToValueAtTime(volume * 0.42, start + duration * 0.3);
  voiceGain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  const osc1 = ctx.createOscillator();
  osc1.type = "triangle";
  osc1.frequency.setValueAtTime(freq, start);

  const osc2 = ctx.createOscillator();
  osc2.type = "sine";
  osc2.frequency.setValueAtTime(freq * 1.0018, start);

  const overtone = ctx.createOscillator();
  const overtoneGain = ctx.createGain();
  overtone.type = "sine";
  overtone.frequency.setValueAtTime(freq * 2, start);
  overtoneGain.gain.setValueAtTime(0.22, start);
  overtoneGain.gain.exponentialRampToValueAtTime(0.001, start + duration * 0.42);

  const lpf = ctx.createBiquadFilter();
  lpf.type = "lowpass";
  lpf.frequency.setValueAtTime(Math.min(3900, freq * 4.4), start);
  lpf.frequency.exponentialRampToValueAtTime(Math.max(460, freq * 1.7), start + duration * 0.7);

  osc1.connect(lpf);
  osc2.connect(lpf);
  overtone.connect(overtoneGain);
  overtoneGain.connect(lpf);
  lpf.connect(voiceGain);

  routeVoice(e, voiceGain, reverbSend);

  const stopAt = start + duration + 0.05;
  osc1.start(start);
  osc2.start(start);
  overtone.start(start);
  osc1.stop(stopAt);
  osc2.stop(stopAt);
  overtone.stop(stopAt);
}

/** Tiny sweet music-box / singing-bowl chime with shimmer partials */
function playBell(
  e: AudioEngine,
  freq: number,
  startOffset: number,
  duration: number,
  volume: number,
  reverbSend: number = 0.88
) {
  const { ctx } = e;
  const start = ctx.currentTime + startOffset;

  const voiceGain = ctx.createGain();
  voiceGain.gain.setValueAtTime(0.0001, start);
  voiceGain.gain.linearRampToValueAtTime(volume, start + 0.016);
  voiceGain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  const oscFund = ctx.createOscillator();
  oscFund.type = "sine";
  oscFund.frequency.setValueAtTime(freq, start);

  const oscShimmer = ctx.createOscillator();
  const shimGain = ctx.createGain();
  oscShimmer.type = "sine";
  oscShimmer.frequency.setValueAtTime(freq * 2.0028, start);
  shimGain.gain.setValueAtTime(0.2, start);
  shimGain.gain.exponentialRampToValueAtTime(0.001, start + duration * 0.6);

  const oscSpark = ctx.createOscillator();
  const sparkGain = ctx.createGain();
  oscSpark.type = "sine";
  oscSpark.frequency.setValueAtTime(freq * 3.0, start);
  sparkGain.gain.setValueAtTime(0.07, start);
  sparkGain.gain.exponentialRampToValueAtTime(0.001, start + duration * 0.3);

  oscFund.connect(voiceGain);
  oscShimmer.connect(shimGain);
  shimGain.connect(voiceGain);
  oscSpark.connect(sparkGain);
  sparkGain.connect(voiceGain);

  routeVoice(e, voiceGain, reverbSend);

  const stopAt = start + duration + 0.06;
  oscFund.start(start);
  oscShimmer.start(start);
  oscSpark.start(start);
  oscFund.stop(stopAt);
  oscShimmer.stop(stopAt);
  oscSpark.stop(stopAt);
}

/** Tiny damped pebble / droplet tick for subtle tactile clicks */
function playWoodTick(e: AudioEngine, freq: number, volume: number, endFreq: number) {
  const { ctx } = e;
  const start = ctx.currentTime;
  const duration = 0.05;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, start);
  osc.frequency.exponentialRampToValueAtTime(endFreq, start + duration);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(gain);
  routeVoice(e, gain, 0.16);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

/** Silky airy breath swell spanning the FULL duration of each inhale / exhale step */
function playBreathAir(
  e: AudioEngine,
  duration: number,
  startFreq: number,
  endFreq: number,
  peakVolume: number,
  isExhale: boolean
) {
  const { ctx } = e;
  const start = ctx.currentTime;
  const safeDur = Math.max(0.8, duration);

  const src = ctx.createBufferSource();
  src.buffer = e.noiseBuffer;
  src.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.setValueAtTime(isExhale ? 0.92 : 1.12, start);
  filter.frequency.setValueAtTime(startFreq, start);
  filter.frequency.exponentialRampToValueAtTime(endFreq, start + safeDur * 0.97);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  if (isExhale) {
    // Gentle soft opening sigh that flows all the way out to the very last second
    gain.gain.exponentialRampToValueAtTime(peakVolume, start + Math.min(0.65, safeDur * 0.16));
    gain.gain.exponentialRampToValueAtTime(peakVolume * 0.58, start + safeDur * 0.55);
    gain.gain.exponentialRampToValueAtTime(peakVolume * 0.18, start + safeDur * 0.85);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + safeDur);
  } else {
    // Smooth rising swell filling the entire inhale up to hold
    gain.gain.exponentialRampToValueAtTime(peakVolume * 0.5, start + safeDur * 0.35);
    gain.gain.exponentialRampToValueAtTime(peakVolume, start + safeDur * 0.82);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + safeDur);
  }

  src.connect(filter);
  filter.connect(gain);
  routeVoice(e, gain, 0.78);

  src.start(start);
  src.stop(start + safeDur + 0.08);
}

export function playSoftChime(
  kind: SoundKind,
  enabled: boolean,
  durationSec?: number
) {
  if (!enabled) return;
  try {
    const e = getEngine();
    if (!e) return;

    switch (kind) {
      case "tap":
        playWoodTick(e, 620, 0.032, 420);
        break;

      case "nav":
        playFeltKey(e, 587.33, 0, 0.1, 0.032, 0.5);
        playBell(e, 880.0, 0.03, 0.18, 0.018, 0.7);
        break;

      case "pop":
        // Cute tiny plush water-drop bloop
        playWoodTick(e, 420, 0.048, 860);
        playBell(e, 1046.5, 0.025, 0.2, 0.018, 0.7);
        break;

      case "toggle":
        playFeltKey(e, 659.25, 0, 0.16, 0.038, 0.6);
        playBell(e, 987.77, 0.055, 0.32, 0.028, 0.85);
        break;

      case "copy":
        playBell(e, 1046.5, 0, 0.22, 0.024, 0.8);
        playBell(e, 1567.98, 0.05, 0.38, 0.02, 0.92);
        break;

      case "undo":
        playWoodTick(e, 520, 0.038, 280);
        playFeltKey(e, 392.0, 0.025, 0.15, 0.026, 0.45);
        break;

      case "boop": {
        // Sweet tiny music-box / kalimba boops
        const phrases = [
          [659.25, 880.0],   // E5 A5
          [783.99, 1046.5],  // G5 C6
          [659.25, 1046.5],  // E5 C6
          [587.33, 880.0],   // D5 A5
          [783.99, 1174.66], // G5 D6
        ];
        const [a, b] = phrases[boopCounter % phrases.length];
        boopCounter++;
        playFeltKey(e, a, 0, 0.22, 0.045, 0.7);
        playBell(e, b, 0.05, 0.36, 0.032, 0.88);
        break;
      }

      case "resist":
        playFeltKey(e, 523.25, 0, 0.45, 0.042, 0.72);
        playBell(e, 659.25, 0.06, 0.52, 0.032, 0.85);
        playBell(e, 1046.5, 0.12, 0.75, 0.028, 0.95);
        break;

      case "cheer":
        // Cute tiny twinkling heart bells
        playFeltKey(e, 783.99, 0, 0.3, 0.04, 0.75);
        playBell(e, 1046.5, 0.06, 0.46, 0.032, 0.9);
        playBell(e, 1318.5, 0.12, 0.65, 0.026, 1.0);
        break;

      case "quest":
        // Soft sweet music-box bloom
        playFeltKey(e, 523.25, 0, 0.55, 0.04, 0.75);
        playFeltKey(e, 659.25, 0.055, 0.6, 0.036, 0.8);
        playBell(e, 783.99, 0.11, 0.72, 0.03, 0.92);
        playBell(e, 1046.5, 0.175, 0.95, 0.026, 1.0);
        break;

      case "levelup":
        playFeltKey(e, 523.25, 0, 0.45, 0.04, 0.75);
        playFeltKey(e, 659.25, 0.06, 0.5, 0.036, 0.8);
        playBell(e, 783.99, 0.12, 0.62, 0.032, 0.9);
        playBell(e, 1046.5, 0.185, 0.88, 0.028, 0.98);
        playBell(e, 1567.98, 0.255, 1.1, 0.022, 1.0);
        break;

      case "inhale": {
        const dur = Math.max(1.5, durationSec ?? 4);
        playBreathAir(e, dur, 320, 1050, 0.048, false);
        playBell(e, 392.0, 0.04, dur * 0.85, 0.019, 0.95);
        playBell(e, 523.25, dur * 0.28, dur * 0.72, 0.015, 1.0);
        break;
      }

      case "hold": {
        const dur = Math.max(1, durationSec ?? 2);
        playBell(e, 659.25, 0, Math.min(dur, 2.4), 0.014, 1.0);
        break;
      }

      case "exhale": {
        // Gentle full-duration exhale gliding all the way to the very end
        const dur = Math.max(2, durationSec ?? 6);
        playBreathAir(e, dur, 980, 180, 0.048, true);
        playFeltKey(e, 523.25, 0.04, dur * 0.72, 0.02, 0.92);
        playBell(e, 392.0, dur * 0.3, dur * 0.72, 0.018, 1.0);
        playBell(e, 261.63, dur * 0.58, dur * 0.48, 0.016, 1.0);
        break;
      }

      case "smoke":
        playFeltKey(e, 329.63, 0, 0.42, 0.036, 0.72);
        playFeltKey(e, 261.63, 0.12, 0.58, 0.03, 0.78);
        break;
    }
  } catch {
    // Browser autoplay policies can block audio silently until first user gesture
  }
}
