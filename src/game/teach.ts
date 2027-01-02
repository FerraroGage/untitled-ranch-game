/** Short prompts on the first day. Each one appears when it is useful and goes away once you have done it. */
import type { Client } from '../net/client';
import type { Input } from '../input/input';
import { BEASTS, antlered } from '../data/balance';
import { BUILDINGS } from '../sim/layout';
interface Step { id: string; when: (c: Client) => boolean; done: (c: Client, f: Flags) => boolean; text: (d: Input['device']) => string; }
export interface Flags { moved: number; looked: number; searched: number; gathered: number; built: number; lit: boolean; hid: boolean; bag: boolean; watch: boolean; crouched: number; fire: boolean; sold: boolean; marked: boolean; made: number; shot: number; worked: number; dressed: number; farmed: number; cooked: number; junked: number }
const k = (d: Input['device'], key: string, pad: string, touch: string) => d === 'touch' ? touch : `<kbd>${d === 'pad' ? pad : key}</kbd>`;
const day = (c: Client, t = 0) => c.fast!.phase === 'day' && c.fast!.night === 1 && c.fast!.pt > t, night = (c: Client, t = 0) => c.fast!.phase === 'night' && c.fast!.pt > t;
const STEPS: Step[] = [
  { id: 'move', when: () => true, done: (_, f) => f.moved > 5 && f.looked > 0.6, text: (d) => d === 'touch' ? 'Left thumb walks. Push it all the way to run. Right thumb looks around.' : d === 'pad' ? 'Left stick walks, right stick looks.' : '<kbd>W A S D</kbd> to walk, mouse to look, <kbd>Shift</kbd> to run.' },
  { id: 'house', when: (c) => day(c), done: (c) => BUILDINGS.some((b) => Math.hypot(b.x - c.eyeX, b.z - c.eyeZ) < 13), text: () => 'You have until dark. Follow the road to the farmhouse.' },
  { id: 'map', when: (c) => day(c, 25), done: (_, f) => f.bag, text: (d) => `${k(d, 'M', 'the view button', 'The map button')} opens the map. Places are filled in once you have been there.` },
  { id: 'mark', when: (c) => c.fast!.players.length > 1 && day(c, 45), done: (_, f) => f.marked, text: (d) => `${k(d, 'Z', 'up', 'The flag button')} marks what you look at, so your friends can see it.` },
  { id: 'search', when: (c) => day(c), done: (_, f) => f.searched > 1, text: (d) => `Search drawers, shelves and crates. Hold ${k(d, 'E', 'A', 'the hand button')}, then press it once more to take it all.` },
  { id: 'bag', when: (c) => (c.me?.items.length ?? 0) > 0, done: (_, f) => f.bag, text: (d) => `Loot sells at the sell box by the gate. ${k(d, 'Tab', 'Y', 'The backpack button')} shows what you carry, and a map.` },
  { id: 'junk', when: (c) => day(c, 40) && c.slow!.junk.some((j) => Math.hypot(j.x - c.eyeX, j.z - c.eyeZ) < 6), done: (_, f) => f.junked > 0, text: (d) => `Junk is worth something. Hold ${k(d, 'E', 'A', 'the hand button')} to take it apart, or tap to lift it and put it where it blocks the way.` },
  { id: 'gather', when: (c) => day(c, 60), done: (_, f) => f.gathered > 1, text: () => 'Gather wood and scrap from piles. You need it to board up doors and windows.' },
  { id: 'tools', when: (c) => day(c, 90) && (c.me?.pouch.scrap ?? 0) >= 3 && (c.me?.pouch.wood ?? 0) >= 2, done: (_, f) => f.worked > 1, text: (d) => `Trees, rusty boulders and loose soil hold more. ${k(d, 'K', 'the make button', 'The hammer button')} opens Craft. Make an axe, a shovel or a pickaxe.` },
  { id: 'build', when: (c) => (c.me?.pouch.wood ?? 0) + (c.me?.pouch.scrap ?? 0) >= 4, done: (_, f) => f.built > 0, text: (d) => `${k(d, 'B', 'LB', 'The hammer button')} to build. Look where you want it and hold and a shelter goes up piece by piece. Look at a window to board it up.` },
  { id: 'make', when: (c) => (c.me?.pouch.fabric ?? 0) >= 2 && c.fast!.pt > 90, done: (_, f) => f.made > 0, text: (d) => `Fabric makes bandages. ${d === 'keys' ? '<kbd>K</kbd> to craft.' : 'Open the backpack and pick Craft.'} The page shows what you can make right now. Pin a recipe to keep it on screen.` },
  { id: 'bench', when: (c) => c.fast!.night > 1 && c.fast!.phase === 'day' && (c.me?.pouch.wood ?? 0) >= 8 && (c.me?.pouch.metal ?? 0) >= 3, done: (c) => c.slow!.pieces.some((p) => p.k === 'workbench'), text: (d) => `Guns and rounds need a workbench of your own. ${k(d, 'B', 'LB', 'The hammer button')}, then Camp.` },
  { id: 'traps', when: (c) => c.fast!.night > 1 && c.fast!.phase === 'day' && c.fast!.pt > 60, done: (c) => c.slow!.pieces.some((p) => p.k === 'pit' || p.k === 'log' || p.k === 'beartrap' || p.k === 'tripline'), text: () => 'Traps buy time. A trip line slows it, a pit holds it, a swinging log sends it off. Put them where it has to walk.' },
  { id: 'scare', when: (c) => (c.me?.gear.banger ?? 0) + (c.me?.gear.flashpot ?? 0) + (c.me?.gear.horn ?? 0) > 0, done: () => false, text: (d) => `${k(d, 'N', 'Right on the pad', 'The throw button')} throws what you have. Noise and light scare it, but it learns. Every time works a little less.` },
  { id: 'carry', when: (c) => !!c.me?.carry, done: (c) => !c.me?.carry, text: (d) => d === 'touch' ? 'The check mark puts it down, the arrow turns it. It stacks.' : `${k(d, 'Left mouse', 'RT', '')} to put it down, ${k(d, 'R', 'LT', '')} to turn it. It stacks.` },
  { id: 'gun', when: (c) => (c.me?.held ?? 0) > 0, done: (_, f) => f.shot > 1, text: (d) => d === 'touch' ? 'Shots drive it off if they hit. If they miss, everything out there knows where you are.' : `${k(d, 'Right mouse', 'LT', '')} to aim, ${k(d, 'R', 'down', '')} to reload. A hit drives it off. A miss tells everything where you are.` },
  { id: 'dress', when: (c) => c.slow!.dead.some((d) => d.left && Math.hypot(d.x - c.eyeX, d.z - c.eyeZ) < 25), done: (_, f) => f.dressed > 0, text: (d) => `Walk up to it and hold ${k(d, 'E', 'A', 'the hand button')} to take the meat. After dark, blood can be smelled.` },
  { id: 'cook', when: (c) => (c.me?.gear.meat ?? 0) > 0 || (c.me?.gear.potato ?? 0) > 1, done: (_, f) => f.cooked > 0, text: (d) => `Look at a burning stove or campfire and hold ${k(d, 'E', 'A', 'the hand button')} to cook. A hot meal beats anything cold from a can.` },
  { id: 'farm', when: (c) => (c.me?.gear.seeds ?? 0) > 0 && c.fast!.phase === 'day', done: (_, f) => f.farmed > 1, text: () => 'There is a garden beside the farmhouse. Turn a bed with a shovel, plant a seed potato, and come back in a few minutes.' },
  { id: 'beasts', when: (c) => c.fast!.phase === 'day' && c.fast!.beasts.some((b) => b.s < 3 && BEASTS[b.kind].meat > 0 && Math.hypot(b.x - c.eyeX, b.z - c.eyeZ) < 45), done: () => false, text: (d) => `Animals nearby. ${k(d, 'Ctrl', 'B', 'The crouch button')} to creep closer. When a head comes up, stand still.` },
  { id: 'bull', when: (c) => c.fast!.beasts.some((b) => b.kind === 3 && (b.s === 2 || b.s === 4) && antlered(b.id) && Math.hypot(b.x - c.eyeX, b.z - c.eyeZ) < 14), done: () => false, text: () => 'That bull wants you gone. Back away slowly. If it comes, step aside.' },
  { id: 'coyotes', when: (c) => c.fast!.beasts.some((b) => b.kind === 2 && Math.hypot(b.x - c.eyeX, b.z - c.eyeZ) < 32), done: () => false, text: () => 'Coyotes. They run from light, noise and fire. They will take any animal you leave lying.' },
  { id: 'spooked', when: (c) => night(c) && c.fast!.beasts.some((b) => b.s === 3 && BEASTS[b.kind].meat > 0 && Math.hypot(b.x - c.eyeX, b.z - c.eyeZ) < 60), done: () => false, text: () => 'The animals are running. If it was not you that scared them, something else did.' },
  { id: 'watch', when: (c) => day(c, 300), done: (_, f) => f.watch, text: (d) => `Hold ${k(d, 'T', 'the right stick', 'the watch button')} to check the time. Dark comes at half past six.` },
  { id: 'light', when: (c) => night(c), done: (_, f) => f.lit, text: (d) => `${k(d, 'F', 'X', 'The flashlight button')} for your light. It helps you see, and helps other things see you.` },
  { id: 'quiet', when: (c) => night(c, 25), done: (_, f) => f.crouched > 3, text: (d) => `Noise carries. ${k(d, 'Ctrl', 'B', 'The crouch button')} to move quietly. Running can be heard far away.` },
  { id: 'insects', when: (c) => night(c, 60), done: () => false, text: () => 'Listen to the insects. When they stop, get inside and keep still.' },
  { id: 'wheel', when: (c) => (c.me?.hp ?? 100) < 70 && ((c.me?.gear.bandage ?? 0) > 0 || (c.me?.gear.medkit ?? 0) > 0), done: (c) => (c.me?.hp ?? 0) > 90, text: (d) => d === 'touch' ? 'The bandage button opens a wheel with everything you can use. Tap a bandage.' : `Hold ${k(d, 'Z', 'd-pad up', '')} for a wheel with everything you can use. Lean towards a bandage and let go.` },
  { id: 'warm', when: (c) => (c.me?.warm ?? 1) < 0.5, done: (_, f) => f.fire, text: () => 'You are getting cold. Light a stove or a campfire. Wood or scrap will burn.' },
  { id: 'gate', when: (c) => c.fast!.phase === 'day' && c.fast!.night === 2, done: (_, f) => f.sold, text: () => 'You made it. Sell loot at the sell box. Walk down the road past the gate to leave with your money, or stay another night for more.' },
];
/** Seconds a tip stays: long enough to read it, never longer. Every control is also listed under Pause. */
export const readFor = (text: string) => Math.max(4, Math.min(8, 2 + text.replace(/<[^>]*>/g, '').length * 0.06));
export class Teach {
  private now: Step | null = null; private t = 0; flags: Flags = { moved: 0, looked: 0, searched: 0, gathered: 0, built: 0, lit: false, hid: false, bag: false, watch: false, crouched: 0, fire: false, sold: false, marked: false, made: 0, shot: 0, worked: 0, dressed: 0, farmed: 0, cooked: 0, junked: 0 }; private gap = 2.5;
  constructor(private taught: string[], private save: () => void) {}
  update(c: Client, dt: number, d: Input['device'], busy: boolean): string | null {
    if (!c.fast || !c.me || c.me.st !== 'alive') return null; if (this.now) { const say = this.now.text(d); if (!busy) this.t += dt; const did = this.now.done(c, this.flags) && this.t > 1.2; if (did || this.t > readFor(say)) { this.taught.push(this.now.id); this.save(); this.now = null; this.gap = did ? 3 : 7; return null; } return busy ? null : say; }
    this.gap -= dt; if (this.gap > 0) return null; for (const s of STEPS) if (!this.taught.includes(s.id)) { if (s.done(c, this.flags) && s.id !== 'move') { this.taught.push(s.id); this.save(); continue; } if (s.when(c)) { this.now = s; this.t = 0; return null; } } return null;
  }
}
