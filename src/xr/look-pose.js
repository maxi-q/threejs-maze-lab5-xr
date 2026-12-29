import { Euler, Quaternion, Vector3 } from '../../vendor/three.module.js';

const radians = Math.PI / 180;
const cameraCorrection = new Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2);
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

// Device axes -> optical camera direction. Roll is deliberately excluded from the horizon.
export function orientationAngles({ alpha, beta, gamma }) {
  if (![alpha, beta, gamma].every(Number.isFinite)) return null;
  const q = new Quaternion().setFromEuler(new Euler(beta * radians, alpha * radians, -gamma * radians, 'YXZ'));
  const forward = new Vector3(0, 0, -1).applyQuaternion(q.multiply(cameraCorrection));
  return { heading: Math.hypot(forward.x, forward.z) > .001 ? Math.atan2(forward.x, -forward.z) : null,
    pitch: Math.asin(Math.max(-1, Math.min(1, forward.y))) };
}

// Only joystick offsets reach this function; pitch never changes ground speed.
export function relativeMovement(offset, heading) {
  const c = Math.cos(heading), s = Math.sin(heading);
  return { x: offset.x * c - offset.y * s, y: offset.x * s + offset.y * c };
}

export class LookPose {
  constructor({ heading = Math.PI, pitch = 0 } = {}) { this.heading = heading; this.pitch = pitch; this.reference = null; }
  rebase() { this.reference = null; }
  center() { this.pitch = 0; this.rebase(); }
  update(angles) {
    if (!angles || !Number.isFinite(angles.pitch)) return false;
    // At the poles heading is undefined. Wait for a useful first sample.
    if (!this.reference) {
      if (!Number.isFinite(angles.heading)) return false;
      this.reference = { ...angles, baseHeading: this.heading, basePitch: this.pitch };
    }
    if (Number.isFinite(angles.heading)) this.heading = this.reference.baseHeading + wrap(angles.heading - this.reference.heading);
    this.pitch = Math.max(-Math.PI * .42, Math.min(Math.PI * .42, this.reference.basePitch + angles.pitch - this.reference.pitch));
    return true;
  }
}
