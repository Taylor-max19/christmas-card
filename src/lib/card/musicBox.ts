import { buildTimeline, TOTAL_EIGHTHS, type NoteEvent } from "./melody";

const EIGHTH = 0.36; // seconds — slow, lullaby tempo
const LOOP_GAP = 4; // eighths of silence between loops
const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class MusicBox {
  private ctx: AudioContext | null = null;
  private bus: GainNode | null = null;
  private session: GainNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private events: NoteEvent[] = buildTimeline();
  private idx = 0;
  private loopStart = 0;
  playing = false;

  private init() {
    const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
    const AC = w.AudioContext ?? w.webkitAudioContext;
    if (!AC) throw new Error("Web Audio unsupported");
    const nav = navigator as unknown as { audioSession?: { type: string } };
    if (nav.audioSession) nav.audioSession.type = "playback"; // play even with iOS ringer silent
    const ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.connect(ctx.destination);
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 5200;
    tone.connect(comp);
    const dry = ctx.createGain(); dry.gain.value = 0.7; dry.connect(tone);
    const wet = ctx.createGain(); wet.gain.value = 0.5; wet.connect(tone);
    const verb = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 3.4);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    verb.buffer = ir;
    verb.connect(wet);
    const bus = ctx.createGain();
    bus.gain.value = 0.32;
    bus.connect(dry); bus.connect(verb);
    this.ctx = ctx; this.bus = bus;
  }

  async start() {
    if (!this.ctx) this.init();
    const ctx = this.ctx!;
    await ctx.resume();
    const silent = ctx.createBufferSource();
    silent.buffer = ctx.createBuffer(1, 1, 22050);
    silent.connect(ctx.destination); silent.start(0);
    const s = ctx.createGain();
    s.gain.setValueAtTime(0, ctx.currentTime);
    s.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.4);
    s.connect(this.bus!);
    this.session = s;
    this.idx = 0;
    this.loopStart = ctx.currentTime + 0.2;
    this.playing = true;
    this.schedule();
    this.timer = setInterval(() => this.schedule(), 60);
  }

  stop() {
    this.playing = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    const ctx = this.ctx, s = this.session;
    if (ctx && s) {
      s.gain.cancelScheduledValues(ctx.currentTime);
      s.gain.setValueAtTime(s.gain.value, ctx.currentTime);
      s.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.6);
      setTimeout(() => s.disconnect(), 900);
    }
    this.session = null;
  }

  private schedule() {
    const ctx = this.ctx; if (!ctx || !this.session) return;
    const horizon = ctx.currentTime + 0.4;
    for (;;) {
      const e = this.events[this.idx];
      if (!e) break;
      const at = this.loopStart + e.t * EIGHTH;
      if (at > horizon) break;
      if (at >= ctx.currentTime - 0.05) this.note(e, Math.max(at, ctx.currentTime));
      this.idx++;
      if (this.idx >= this.events.length) {
        this.idx = 0;
        this.loopStart += (TOTAL_EIGHTHS + LOOP_GAP) * EIGHTH;
      }
    }
  }

  private note(e: NoteEvent, at: number) {
    const ctx = this.ctx!, out = this.session!;
    const f = midiHz(e.midi);
    const lead = e.voice === "lead";
    // Music-box tine + soft piano body: partials with individual decays
    const partials = lead
      ? [[1, 1, 2.6], [2, 0.32, 1.2], [3, 0.1, 0.7], [4.16, 0.07, 0.35]]
      : [[1, 1, 3.2], [2, 0.18, 1.4]];
    const len = Math.max(e.dur * EIGHTH + 1.6, 2.6);
    for (const [mul, amp, dec] of partials) {
      const o = ctx.createOscillator();
      o.type = lead ? "sine" : "triangle";
      o.frequency.value = f * mul!;
      const g = ctx.createGain();
      const peak = e.vel * amp! * (lead ? 0.5 : 0.28);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(peak, at + (lead ? 0.006 : 0.03));
      g.gain.exponentialRampToValueAtTime(0.0001, at + Math.min(len, dec! * 2.2));
      o.connect(g); g.connect(out);
      o.start(at); o.stop(at + len);
    }
  }
}