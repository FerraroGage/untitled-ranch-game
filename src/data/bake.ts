/** Where each building sits in the picture of light worked out by tools/bake.mjs. One picture holds all five, floor by floor. */
import { BUILDINGS } from '../sim/layout';
/** Meters between points, across and up. */
export const STEP = 0.3, RISE = 0.45;
export interface Spot { x: number; y: number; z: number; w: number; d: number; h: number; /** First layer. */ o: number }
let top = 0; export const SPOTS: Spot[] = BUILDINGS.map((b) => { const w = Math.ceil(b.w / STEP), d = Math.ceil(b.d / STEP), h = Math.ceil((b.h + 0.2) / RISE), s = { x: b.x - (w * STEP) / 2, y: b.y - 0.05, z: b.z - (d * STEP) / 2, w, d, h, o: top }; top += h; return s; });
export const SIZE: [number, number, number] = [Math.max(...SPOTS.map((s) => s.w)), Math.max(...SPOTS.map((s) => s.d)), top];
