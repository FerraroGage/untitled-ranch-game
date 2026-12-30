/** Money made this run. It is only safe once someone walks out with it. */
export class Pot {
  total = 0; atSunrise = 0;
  add(n: number) { this.total += Math.max(0, Math.round(n)); }
  /** Called at each sunrise, after night pay is added. This is what a lost host would pay out. */
  sunrise() { this.atSunrise = this.total; }
  /** One living player leaves with an even share. The last one takes everything. */
  leave(living: number): number { if (living <= 1) { const all = this.total; this.total = 0; return all; } const share = Math.floor(this.total / living); this.total -= share; return share; }
  static split(total: number, living: number) { return living < 1 ? 0 : Math.floor(total / living); }
}
