import { NO_GEAR, NO_UPGRADES, TIME } from '../src/data/balance';
import { Sim, type Player } from '../src/sim/run';
import { containers, generators, hatches, hides, openings, piles, START, noteSpots, buildingAt, trees, boxes } from '../src/sim/layout';
import { World } from '../src/sim/world';
import { Rng } from '../src/core/rng';

const DT = 1 / 20;
type Bot = 'camp' | 'wander' | 'hide';
export const cache = 0;
export function playNight(seed: number, night: number, bot: Bot, light = false) {
  const s = new Sim(seed); s.night = night; const p = s.addPlayer(1, { name: 'bot', color: 0, gear: { ...NO_GEAR, batteries: 9 }, up: { ...NO_UPGRADES } }); const r = new Rng(seed * 7 + night);
  const spot = bot === 'camp' ? { x: -33, z: 44 } : bot === 'hide' ? { x: hides[0].ex, z: hides[0].ez } : { x: 6, z: 60 }; const f = s.world.nearestFree(spot.x, spot.z, 0)!; p.x = f[0]; p.z = f[1]; p.y = s.world.floorAt(p.x, p.z, 50, 0); if (buildingAt(p.x, p.z)) p.y = s.world.floorAt(p.x, p.z, buildingAt(p.x, p.z)!.y + 0.1, 0);
  if (bot !== 'wander') for (const o of openings) if (o.b === 0 && !o.inner) { s.doors[o.id].open = false; s.syncDoor(o.id); }
  s.phaseT = TIME.day - 0.01; let seq = 1, first = -1, hits = 0, closest = 99, minSpawn = 0, unfair = 0, lastAttack = -9, worst = 0; const time: Record<string, number> = {}; let path: { x: number; z: number }[] = [], quietMax = 0, quiet = 0, hp = 100, heard = -1, sawAt = -1;
  for (let t = 0; t < TIME.night - 2 && s.phase !== 'day' || t < 1; t += DT) {
    s.events.length = 0; const a = performance.now(); s.update(DT); worst = Math.max(worst, performance.now() - a);
    if (t < DT * 1.5) minSpawn = Math.hypot(s.rake.x - p.x, s.rake.z - p.z);
    for (const e of s.events) { if (e.e === 'rake_attack') lastAttack = t; if (/^rake|twig/.test(e.e) && heard < 0) heard = t; if (e.e === 'clawed') { hits++; if (t - lastAttack < 0.5 || t - lastAttack > 3) unfair++; if (first < 0) first = t; } }
    if (sawAt < 0 && s.rake.seenBy(s, p, 1)) sawAt = t;
    time[s.rake.state] = (time[s.rake.state] ?? 0) + DT; const d = Math.hypot(s.rake.x - p.x, s.rake.z - p.z); if (s.rake.lvl === p.lvl) closest = Math.min(closest, d); if (d > 30) { quiet += DT; quietMax = Math.max(quietMax, quiet); } else quiet = 0;
    if (p.state !== 'alive') break; hp = p.hp;
    if (bot === 'wander') { if (!path.length) { const q = s.world.nearestFree(p.x + r.range(-30, 30), p.z + r.range(-30, 30), 0); if (q && Math.abs(q[0]) < 90 && Math.abs(q[1]) < 90) path = s.world.path(p.x, p.z, q[0], q[1], 0, () => Infinity) ?? []; } const n = path[0], run = s.rake.state === 'hunt' && d < 25; let mx = 0, mz = 0; if (run) { mx = (p.x - s.rake.x) / d; mz = (p.z - s.rake.z) / d; } else if (n) { const l = Math.hypot(n.x - p.x, n.z - p.z); if (l < 0.6) path.shift(); mx = (n.x - p.x) / (l || 1); mz = (n.z - p.z) / (l || 1); } const yaw = Math.atan2(-mx, -mz); p.light = light; s.input(1, { s: seq++, mx: 0, mz: mx || mz ? -1 : 0, yaw, pitch: 0, sprint: run, crouch: false, dt: DT }); }
    else if (bot === 'hide' && p.hide < 0 && t > 20 && s.rake.state === 'hunt') s.command(1, { c: 'hide', id: 0 });
  }
  return { s, p, first, hits, closest, minSpawn, unfair, time, quietMax, hp, worst, heard, sawAt, dead: p.state === 'dead' };
}


export const seeds = [1, 2, 3, 4, 5, 6];
export const run = (n: number, b: Bot, l = false, of = seeds) => of.map((s) => playNight(s * 31, n, b, l));
export const avg = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
export const report = (name: string, rs: ReturnType<typeof run>) => { const t: Record<string, number> = {}; rs.forEach((r) => Object.entries(r.time).forEach(([k, v]) => { t[k] = Math.round((t[k] ?? 0) + v / rs.length); })); console.log(name, 'died', rs.filter((r) => r.dead).length + '/' + rs.length, 'hits', avg(rs.map((r) => r.hits)).toFixed(1), 'firstHit', rs.map((r) => Math.round(r.first)).join(','), 'closest', avg(rs.map((r) => r.closest)).toFixed(1), 'heard', rs.map((r) => Math.round(r.heard)).join(','), 'saw', rs.map((r) => Math.round(r.sawAt)).join(','), 'quiet', Math.round(avg(rs.map((r) => r.quietMax))), 'worst ms', Math.max(...rs.map((r) => r.worst)).toFixed(0), JSON.stringify(t)); };
