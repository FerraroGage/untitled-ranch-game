/** Picks how sharp the picture can be right now. It drops quickly when frames run late, climbs back slowly, and remembers which step was too much. */
export const STEPS = [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.42];
/** How much sooner far things get simpler, when a smaller picture is not enough or would not help. */
export const CUTS = [1, 1.25, 1.6, 2.1, 2.7, 3.5, 4.4];
export class AutoScale {
  step = 0; cutStep = 0; /** Very long frames in a row. One is a hiccup, several mean a very slow device. */ private long = 0; private t = 0; private n = 0; private sum = 0; private late = 0; private gpu = 0; private gn = 0; private cpu = 0; private good = 0; private wait = 4; private trial = 0; private rest = 0.5; /** How long it has been slow at the lowest step. */ stuck = 0;
  /** The Auto preset may go further: it also gives up glow, haze and some shadow updates, and one more step of everything. */ eager = false; /** Milliseconds between two pictures on this screen. */ tick = 0; /** Computers: while frames are shorter than this, only a little sharpness is given up and nothing far away gets simpler. A few more frames a second are not worth seeing trees change. */ gentle = 0; private fine = false;
  /** Where sharpness stood, and how long a frame took, before it was given up. */ private from = { step: 0, avg: 0 }; /** Seconds left in which a smaller picture is known not to help. */ private vain = 0;
  /** Phones: how much of each frame the graphics chip may be busy. The rest of the time it cools down. */ ease = 1; /** The least that is always given up, so small losses save heat. */ base = 0; /** Set while the phone reports it is hot: sharpness and detail stay at or past this step. */ floor = 0;
  constructor(public fps: number) {}
  private get lastStep() { return this.fine ? 2 : STEPS.length - (this.eager ? 1 : 2); } private get lastCut() { return this.fine ? 0 : CUTS.length - (this.eager ? 1 : 2); }
  /** 0: everything. 1: no glow, shadows of the sun and moon move every third frame. 2: no contact shading or haze. 3: flashlight shadows every other frame. */
  get lean() { const g = this.gentle ? 1 : 0, n = this.step + this.cutStep; return !this.eager ? this.base : Math.max(this.base, n >= 7 + g ? 3 : n >= 4 + g ? 2 : n >= 2 + g ? 1 : 0); }
  /** Starts where it ended up last time, so the first minute is smooth too. */
  begin(step: number, cut: number) { this.step = Math.max(this.floor, Math.min(this.lastStep, step | 0)); this.cutStep = Math.max(this.floor, Math.min(this.lastCut, cut | 0)); }
  get scale() { return STEPS[this.step]; }
  get cut() { return CUTS[this.cutStep]; }
  /** ms: time since the last frame. cpu: time this thread worked on it. gpu: measured drawing time, or 0 when the device does not say. Returns true when the scale changed. */
  frame(ms: number, cpu: number, gpu = 0): boolean {
    const goal = 1000 / this.fps; if (ms > 250) { if (++this.long < 3 || ms > 3000) return false; } else this.long = 0; if (this.rest > 0) { this.rest -= ms / 1000; return false; }
    this.t += ms / 1000; this.n++; this.sum += ms; this.cpu += cpu; if (ms > Math.max(goal * 1.35, goal + this.tick * 0.8)) this.late++; if (gpu > 0) { this.gpu += gpu; this.gn++; } if (this.t < 0.5 || this.n < 8 && this.t < 1.5) return false;
    const avg = this.sum / this.n; this.fine = avg < this.gentle && this.cutStep === 0 && this.step <= 2; const busy = this.cpu / this.n, late = this.late / this.n, g = this.gn ? this.gpu / this.gn : 0, warm = this.ease < 1 && g > goal * this.ease && this.step < this.lastStep, slow = avg > goal * 1.12 || late > 0.3 || warm; this.vain = Math.max(0, this.vain - this.t); if (!slow || this.step <= this.from.step) this.from.avg = 0;
    // Some devices hide where the time goes. If giving up sharpness bought nothing, take it back and look elsewhere.
    const useless = slow && !warm && this.from.avg > 0 && this.step - this.from.step >= 2 && avg > this.from.avg * 0.92, back = this.from.step; if (useless) { this.vain = 60; this.from.avg = 0; }
    const held = this.vain > 0 || busy > goal * 0.95 && (!g || g < goal * 0.7); this.t = this.n = this.sum = this.late = this.cpu = this.gpu = this.gn = 0; const was = this.step; if (useless) this.step = back; const wasCut = this.cutStep, least = () => Math.max(0, this.step - (this.gentle ? 2 : 1));
    // A smaller picture only helps when drawing is what takes the time.
    if (slow && !held) { this.good = 0; if (!this.from.avg) this.from = { step: this.step, avg }; if (this.step < this.lastStep) { const most = goal * this.ease, need = g > most ? Math.ceil((1 - Math.sqrt(most * 0.85 / g)) * 10 * this.scale) : avg > goal * 1.7 ? 2 : 1; this.step = Math.min(this.lastStep, this.step + Math.max(1, Math.min(3, need))); this.stuck = 0; } else if (this.cutStep < this.lastCut) this.cutStep++; else this.stuck += 0.5; this.cutStep = Math.max(this.cutStep, least()); if (this.trial > 0) { this.wait = Math.min(120, this.wait * 2.5); this.trial = 0; } }
    // The processor is the slow part: fewer things to work through is what helps.
    else if (slow) { this.good = 0; if (this.cutStep < this.lastCut) this.cutStep++; else this.stuck += 0.5; if (this.trial > 0) { this.wait = Math.min(120, this.wait * 2.5); this.trial = 0; } }
    else { this.stuck = Math.max(0, this.stuck - 0.5); if (this.trial > 0) { this.trial -= 0.5; if (this.trial <= 0) this.wait = Math.max(4, this.wait * 0.7); } this.good += 0.5; if (this.cutStep > Math.max(least(), this.floor) && this.good >= this.wait) { this.cutStep--; this.trial = 4; this.good = 0; } else if (this.step > this.floor && this.good >= this.wait) { const next = STEPS[this.step - 1] / this.scale; if (!g || g * next * next < goal * 0.86 * this.ease) { this.step--; this.cutStep = Math.min(this.cutStep, least()); this.trial = 4; } this.good = 0; } }
    const moved = this.step !== was || this.cutStep !== wasCut; if (moved) this.rest = 0.25; return moved;
  }
}
/** Asks the graphics chip how long a frame took, on devices that can say. */
export class GpuClock {
  private ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null; private free: WebGLQuery[] = []; private out: WebGLQuery[] = []; private on = false; ms = 0; /** The last one again, for showing. */ seen = 0; private turn = 0;
  constructor(private gl: WebGL2RenderingContext) { this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); }
  begin() { if (!this.ext || this.turn++ % 4 || this.out.length > 3) return; const q = this.free.pop() ?? this.gl.createQuery(); if (!q) return; this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q); this.out.push(q); this.on = true; }
  end() { if (!this.ext) return; if (this.on) { this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.on = false; } const q = this.out[0]; if (q && this.gl.getQueryParameter(q, this.gl.QUERY_RESULT_AVAILABLE)) { if (!this.gl.getParameter(this.ext.GPU_DISJOINT_EXT)) this.ms = this.seen = this.gl.getQueryParameter(q, this.gl.QUERY_RESULT) / 1e6; this.out.shift(); this.free.push(q); } }
  /** The last measurement, once. */
  take() { const m = this.ms; this.ms = 0; return m; }
}
/** Phones: how many pictures a second to aim for. It tries for 120, and steps to 60 or 30 when that would cost too much of the picture or make the phone hot. */
export class RateLadder {
  rate = 60; private bad = 0; private good = 0; private wait = 3; private trial = 0;
  /** hz: what the screen can show, 0 while unknown. step, cut: what the picture has given up already. ms: time between frames. cpu, gpu: work in each, gpu 0 when unknown. heat: 0 to 3. Returns true when the rate changed. */
  frame(dt: number, hz: number, step: number, cut: number, ms: number, cpu: number, gpu: number, heat: number): boolean {
    const was = this.rate, top = heat >= 2 ? 30 : heat ? 60 : hz > 100 ? 120 : hz > 80 ? 90 : 60, up = this.rate < 60 ? 60 : top, goal = 1000 / this.rate; if (this.rate > top) { this.rate = top; this.good = 0; return true; }
    const hard = ms > goal * 1.18 || step >= 4 || cut >= 4; this.bad = hard ? this.bad + dt : Math.max(0, this.bad - dt * 0.5);
    if (this.bad > 2.5 && this.rate > 30) { this.rate = this.rate > 60 ? 60 : 30; this.bad = this.good = 0; this.wait = Math.min(240, this.wait * (this.trial > 0 ? 4 : 2) + 6); this.trial = 0; return true; }
    this.trial = Math.max(0, this.trial - dt); const next = 1000 / up, room = !hard && step <= 2 && cut <= 2 && cpu < next * 0.55 && (!gpu || gpu < next * 0.8);
    this.good = room && up > this.rate ? this.good + dt : 0; if (this.good > this.wait) { this.rate = up; this.good = this.bad = 0; this.trial = 12; } return this.rate !== was;
  }
}
