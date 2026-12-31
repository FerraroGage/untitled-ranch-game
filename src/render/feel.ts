/** How each weapon kicks and comes up to the eye. A new one needs one line here, and the springs do the rest. */
export interface Feel { /** Straight back, muzzle up, sideways, twist, and down into the hands, as the first shove. */ force: [number, number, number, number, number]; /** How fast the hands catch it, and how soon it stops shaking. */ stiff: number; damp: number; /** What stays for a moment after the snap: the barrel climbs and the body gives. */ climb: number; push: number; /** What the eyes feel: up, sideways, rolled, and how far the view jumps in. */ view: [number, number, number]; zoom: number; jolt: number; /** How much smoke and light, against a rifle at 1. */ big: number; /** Speed of coming up to the eye and going back down. */ up: number; down: number }
export const FEEL: Record<number, Feel> = {
  1: { force: [0.95, 7.0, 1.6, 2.4, -0.12], stiff: 270, damp: 17, climb: 0.45, push: 0.05, view: [0.72, 0.3, 0.42], zoom: 1, jolt: 0.42, big: 0.45, up: 13, down: 15 },
  2: { force: [2.3, 7.4, 2.2, 3.1, -0.42], stiff: 150, damp: 11.5, climb: 1.1, push: 0.3, view: [1.75, 0.8, 1.25], zoom: 2.5, jolt: 0.7, big: 1.1, up: 8.5, down: 11 },
  3: { force: [2.6, 6.3, 1.7, 2.2, -0.5], stiff: 135, damp: 11, climb: 0.9, push: 0.26, view: [1.6, 0.7, 1.1], zoom: 2.3, jolt: 0.66, big: 1, up: 7.5, down: 10 },
  // What people put together themselves: light, badly balanced and rough on the hands.
  4: { force: [2.3, 7.4, 3.0, 3.6, -0.5], stiff: 140, damp: 10.5, climb: 1.25, push: 0.32, view: [1.9, 1, 1.4], zoom: 2.6, jolt: 0.74, big: 1.1, up: 7.5, down: 10 },
  5: { force: [2.4, 6.6, 2.4, 2.8, -0.45], stiff: 130, damp: 10.5, climb: 1, push: 0.28, view: [1.6, 0.8, 1.2], zoom: 2.2, jolt: 0.66, big: 1, up: 7, down: 9.5 },
  8: { force: [0, 0.3, 0.2, 0.3, 0], stiff: 170, damp: 15, climb: 0, push: 0, view: [0.5, 0.15, 0.2], zoom: 0, jolt: 0.4, big: 0, up: 8, down: 11 },
};
/** Bolts and strings do not kick like powder. */
export const SOFT: Feel = { force: [0.5, 1.6, 0.5, 0.8, -0.05], stiff: 210, damp: 17, climb: 0.1, push: 0.03, view: [0.22, 0.1, 0.14], zoom: 0.4, jolt: 0.3, big: 0.1, up: 8, down: 11 };
export const feel = (g: number): Feel => FEEL[g] ?? SOFT;
