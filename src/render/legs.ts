/** Two feet that stay where they were put. Each one stands still on the ground until the body has moved on, then swings to where the body will be. */
import * as THREE from 'three';
import { groundY, buildingAt, TUNNEL_Y } from '../sim/layout';
import { angDiff, clamp, lerp, smooth } from '../core/rng';
import { ANKLE, airAlong, airRoll, airUp, ankle, gaitAt, newGait, roll } from './gait';
export const floorAt = (x: number, z: number, lvl: number, y: number) => { if (lvl) return TUNNEL_Y; const g = groundY(x, z), b = buildingAt(x, z); return Math.max(b?.y ?? -99, g, y - 0.35 > g + 0.3 ? y - 0.02 : -99); };
const O = { x: 0, y: 0 };
export interface Foot { /** Where it stands. */ x: number; y: number; z: number; yaw: number; /** 1 standing, below that how far through the air. */ u: number; /** How far through its time on the ground. */ s: number; /** The ankle now, in the world, and how the foot and its toes tip. */ at: THREE.Vector3; tip: number; toe: number; /** Tilt of the ground under it. */ slope: number; from: THREE.Vector3; tip0: number; yaw0: number; time: number }
const foot = (): Foot => ({ x: 0, y: 0, z: 0, yaw: 0, u: 1, s: 0.5, at: new THREE.Vector3(), tip: 0, toe: 0, slope: 0, from: new THREE.Vector3(), tip0: 0, yaw0: 0, time: 0.3 });
export class Legs {
  /** Right, left. */ feet = [foot(), foot()]; gait = newGait(); cyc = 0; vx = 0; vz = 0; speed = 0; /** Footfalls so far. */ steps = 0; private lx = 1e9; private ly = 0; private lz = 0; private fresh = true; private going = false; floor = floorAt; /** How far each foot is set forward while standing still. */ stagger = 0; /** 1 while walking backwards: the toes land first. */ back = 0;
  reset() { this.fresh = true; this.lx = 1e9; }
  /** x, y, z: where the body is. yaw: which way the hips point. low: 0 standing, 1 crouching. */
  update(x: number, y: number, z: number, yaw: number, lvl: number, low: number, dt: number) {
    const gone = Math.hypot(x - this.lx, y - this.ly, z - this.lz) > 3; if (gone) { this.fresh = true; this.vx = this.vz = 0; } else if (dt > 0) { const k = 1 - Math.exp(-dt * 13); this.vx += ((x - this.lx) / dt - this.vx) * k; this.vz += ((z - this.lz) / dt - this.vz) * k; } this.lx = x; this.ly = y; this.lz = z;
    const v = this.speed = Math.min(8, Math.hypot(this.vx, this.vz)), g = this.pace(v, low), c = Math.cos(yaw), s = Math.sin(yaw), dx = v > 0.05 ? this.vx / v : 0, dz = v > 0.05 ? this.vz / v : 0, moving = v > 0.28, cycle = 2 * g.step / Math.max(v, 0.1);
    const back0 = this.behind(0, x, z, c, s, dx, dz), back1 = this.behind(1, x, z, c, s, dx, dz);
    // Setting off: the foot that is further back goes first.
    if (moving && !this.going) this.cyc = (g.duty + (back1 < back0 ? 0.5 : 0)) % 1; this.going = moving; if (moving) this.cyc = (this.cyc + dt / cycle) % 1;
    for (let i = 0; i < 2; i++) {
      const f = this.feet[i], side = i ? -1 : 1, st = (i ? -1 : 1) * this.stagger, hx = x + side * g.wide * c + st * s, hz = z - side * g.wide * s + st * c;
      if (this.fresh) { f.x = hx; f.z = hz; f.y = this.floor(hx, hz, lvl, y); f.yaw = yaw - side * 0.1; f.u = 1; f.s = 0.5; }
      const ph = (this.cyc + (i ? 0.5 : 0)) % 1, far = Math.hypot(f.x - hx, f.z - hz), other = this.feet[1 - i];
      if (f.u >= 1) {
        // On the ground. Time to go when the body has passed, when the leg would have to stretch too far, or to tidy up after stopping.
        const back = i ? back1 : back0; f.s = moving ? clamp((g.front - back) / (2 * g.step * g.duty), 0, 1) : f.s + (0.5 - f.s) * Math.min(1, dt * 8); const over = ph >= g.duty && back < 0, away = far > 0.62 + g.front && other.u >= 0.5, tidy = !moving && other.u >= 1 && (far > 0.085 || Math.abs(angDiff(f.yaw, yaw - side * 0.1)) > 0.45);
        if ((moving && over) || away || tidy) { f.from.copy(f.at); f.tip0 = f.tip; f.yaw0 = f.yaw; f.u = 0; f.time = tidy ? 0.3 : 0.4; }
      }
      const fx = -Math.sin(f.yaw), fz = -Math.cos(f.yaw);
      if (f.u >= 1) { f.tip = moving ? roll(f.s, g) : f.tip * Math.exp(-dt * 10); this.stand(f, fx, fz, lvl, y); }
      else {
        // In the air. Where it will land moves along with the body, so changes of speed are met before the foot is down.
        const T = moving ? Math.max(0.12, (1 - g.duty) * cycle) : f.time; f.time = Math.min(f.time, T); f.u = Math.min(1, f.u + dt / Math.max(0.1, moving ? T : f.time)); const u = f.u, left = (1 - u) * T, k = moving ? 1 : 0, tx = hx + (this.vx * left + dx * g.front) * k, tz = hz + (this.vz * left + dz * g.front) * k, ty = this.floor(tx, tz, lvl, y), yw = yaw - side * lerp(0.1, 0.03, g.run); f.yaw = f.yaw0 + angDiff(f.yaw0, yw) * smooth(0, 0.8, u);
        const tip = moving ? airRoll(u, g) + (f.tip0 + g.off) * (1 - smooth(0, 0.3, u)) : lerp(f.tip0, 0, u) - 0.32 * Math.sin(Math.PI * Math.min(1, u * 1.3)) * (u < 0.77 ? 1 : 0); ankle(moving ? g.heel : 0, O); const e = airAlong(u), ex = tx - Math.sin(f.yaw) * O.x, ez = tz - Math.cos(f.yaw) * O.x; f.at.set(lerp(f.from.x, ex, e), lerp(f.from.y, ty + O.y, e), lerp(f.from.z, ez, e)); const lift = moving ? airUp(u, g) : Math.sin(Math.PI * u) * 0.055, here = Math.max(this.floor(f.at.x, f.at.z, lvl, y), this.floor(f.at.x + fx * 0.14, f.at.z + fz * 0.14, lvl, y)), clear = here + ANKLE + 0.02 * Math.sin(Math.PI * u) + Math.max(0, -tip) * 0.075; f.at.y = Math.max(f.at.y + lift + Math.abs(ty - f.from.y + O.y) * 0.25 * Math.sin(Math.PI * u), clear); f.tip = tip; f.toe = Math.max(0, -tip) * (1 - smooth(0.05, 0.4, u)); f.slope *= Math.exp(-dt * 8);
        if (u >= 1) { f.x = tx; f.z = tz; f.y = ty; f.s = 0; f.tip = moving ? g.heel : 0; f.slope = this.slope(f, lvl, y); this.stand(f, -Math.sin(f.yaw), -Math.cos(f.yaw), lvl, y); if (moving) this.steps++; }
      }
    }
    this.fresh = false; return v;
  }
  private pace(v: number, low: number) { const g = gaitAt(v, low, this.gait), b = this.back; if (b > 0.01) { g.heel = lerp(g.heel, -0.3, b); g.off = lerp(g.off, 0.06, b); g.step *= 1 - 0.22 * b; g.front *= 1 + 0.15 * b; } return g; }
  /** How far ahead of its hip a foot is, along the way they go. */
  private behind(i: number, x: number, z: number, c: number, s: number, dx: number, dz: number) { const f = this.feet[i], q = i ? -1 : 1, w = this.gait.wide; return (f.x - x - q * w * c) * dx + (f.z - z + q * w * s) * dz; }
  private slope(f: Foot, lvl: number, y: number) { const fx = -Math.sin(f.yaw), fz = -Math.cos(f.yaw); return clamp(Math.atan2(this.floor(f.x + fx * 0.12, f.z + fz * 0.12, lvl, y) - this.floor(f.x - fx * 0.09, f.z - fz * 0.09, lvl, y), 0.21), -0.5, 0.5); }
  private stand(f: Foot, fx: number, fz: number, lvl: number, y: number) { if (this.fresh) f.slope = this.slope(f, lvl, y); ankle(f.tip, O); const c = Math.cos(f.slope), s = Math.sin(f.slope), ax = O.x * c - O.y * s, ay = O.x * s + O.y * c; f.at.set(f.x + fx * ax, f.y + ay + Math.abs(f.slope) * 0.03, f.z + fz * ax); f.toe = Math.max(0, -f.tip); }
}
