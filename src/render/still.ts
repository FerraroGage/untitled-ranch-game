/** Saves the processor work it does not need to do every frame. Hidden things are left alone until they show again, and things marked `still` are placed once. */
import * as THREE from 'three';
type O = THREE.Object3D & { still?: number; asleep?: boolean };
const usual = THREE.Object3D.prototype.updateMatrixWorld;
THREE.Object3D.prototype.updateMatrixWorld = function (this: O, force?: boolean) {
  if (!this.visible && this.parent) { this.asleep = this.asleep || !!force || this.matrixWorldNeedsUpdate; if (this.asleep === undefined) this.asleep = false; return; }
  if (this.asleep) { this.asleep = false; force = true; }
  if (this.still) { if (this.still > 1 && !force) return; this.still = 2; }
  usual.call(this, force);
};
export const still = <T extends THREE.Object3D>(o: T): T => { (o as O).still = 1; return o; };
