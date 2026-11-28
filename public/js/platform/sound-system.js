export class SoundSystem {
  constructor() {
    this.context = null;
  }

  async unlock() {
    const AudioContext = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContext) return;
    this.context ??= new AudioContext();
    if (this.context.state === "suspended") await this.context.resume();
  }

  play(profile) {
    if (!this.context || !profile) return;
    const context = this.context;
    const now = context.currentTime;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.16, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    gain.connect(context.destination);

    if (profile === "hiss") {
      const buffer = context.createBuffer(1, context.sampleRate * 0.38, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let index = 0; index < data.length; index += 1) {
        data[index] = (Math.random() * 2 - 1) * (1 - index / data.length);
      }
      const noise = context.createBufferSource();
      const filter = context.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.value = 900;
      noise.buffer = buffer;
      noise.connect(filter).connect(gain);
      noise.start(now);
      noise.stop(now + 0.4);
      return;
    }

    const oscillator = context.createOscillator();
    const tones = {
      bleat: [520, 285],
      chirp: [1450, 620],
      cluck: [880, 315],
      eat: [480, 360],
      groan: [115, 68],
      moo: [92, 54],
    };
    const [startFrequency, endFrequency] = tones[profile] ?? [760, 420];
    const lowVoice = profile === "groan" || profile === "moo";
    oscillator.type = lowVoice ? "sawtooth" : "sine";
    oscillator.frequency.setValueAtTime(startFrequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(endFrequency, now + 0.36);
    if (lowVoice) {
      const filter = context.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = profile === "moo" ? 290 : 420;
      oscillator.connect(filter).connect(gain);
    } else {
      oscillator.connect(gain);
    }
    oscillator.start(now);
    oscillator.stop(now + 0.42);
  }
}
