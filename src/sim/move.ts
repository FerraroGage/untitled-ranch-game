/** Player movement. The host and each client run this same code, so prediction matches. */
import { PLAYER, SURVIVAL, UPGRADES } from '../data/balance';
import { smooth } from '../core/rng';
import { waterDepth } from './layout';
import type { World, Body } from './world';
export interface Input { s: number; mx: number; mz: number; yaw: number; pitch: number; sprint: boolean; crouch: boolean; dt: number }
export interface Mover extends Body { yaw: number; pitch: number; stance: 0 | 1; stam: number; food: number; tired: boolean; speed: number; staminaLevel: number; /** How fast breath returns, how much running costs, and whether both arms are full. */ rest?: number; ease?: number; laden?: boolean; /** How fast this one runs next to everyone else. */ pace?: number }
export function stepMover(w: World, p: Mover, i: Input) {
  p.yaw = i.yaw; p.pitch = i.pitch; const len = Math.hypot(i.mx, i.mz), k = len > 1 ? 1 / len : 1; const mx = i.mx * k, mz = i.mz * k, moving = len > 0.08;
  p.stance = i.crouch ? 1 : 0; if (p.stam <= 0) p.tired = true; if (p.stam > 0.22) p.tired = false;
  const run = i.sprint && moving && !i.crouch && !p.tired && !p.laden && mz < 0.3;
  const max = (1 + UPGRADES.stamina.per * p.staminaLevel) * (p.food < SURVIVAL.lowHunger ? SURVIVAL.hungryStamina : 1);
  p.stam = run ? Math.max(0, p.stam - PLAYER.staminaDrain * (p.ease ?? 1) * i.dt / (1 + UPGRADES.stamina.per * p.staminaLevel)) : Math.min(max, p.stam + PLAYER.staminaRegen * (p.rest ?? 1) * i.dt * (moving ? 0.7 : 1.3));
  if (p.stam > max) p.stam = Math.max(max, p.stam - i.dt * 0.2);
  // Water drags at your legs.
  const wet = p.lvl ? 0 : waterDepth(p.x, p.z), v = (run ? PLAYER.sprint * (p.pace ?? 1) : i.crouch ? PLAYER.crouch : PLAYER.walk * (p.laden ? 0.82 : 1)) * (1 - 0.48 * smooth(0.12, 0.8, wet)), s = Math.sin(i.yaw), c = Math.cos(i.yaw);
  const ox = p.x, oz = p.z; w.move(p, (mx * c + mz * s) * v * i.dt, (-mx * s + mz * c) * v * i.dt, i.dt, PLAYER.radius, i.crouch ? PLAYER.crouchHeight : PLAYER.height);
  p.speed = i.dt > 0 ? Math.hypot(p.x - ox, p.z - oz) / i.dt : 0; return run;
}
