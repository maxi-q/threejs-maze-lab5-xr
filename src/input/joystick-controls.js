// Чистое преобразование отклонения: круглая граница и мёртвая зона без скачка скорости.
export function readJoystick(dx, dy, travel, deadZone = .18) {
  if (![dx, dy, travel].every(Number.isFinite) || travel <= 0) return { x: 0, y: 0, thumbX: 0, thumbY: 0 };
  const length = Math.hypot(dx, dy);
  const magnitude = Math.min(1, length / travel);
  const strength = Math.max(0, (magnitude - deadZone) / (1 - deadZone));
  const nx = length ? dx / length : 0, ny = length ? dy / length : 0;
  return { x: nx * strength, y: ny * strength, thumbX: nx * magnitude, thumbY: ny * magnitude };
}

// Strategy: один палец задаёт непрерывное движение; представление ручки передано callback-ом.
export class JoystickControls {
  constructor({ target, readBounds, clock, canPlay, onMove, onStick, speed = 120, deadZone = .18, maxFrameMs = 50 }) {
    Object.assign(this, { target, readBounds, clock, canPlay, onMove, onStick, speed, deadZone, maxFrameMs });
    this.abort = null;
    this.pointerId = null;
    this.vector = { x: 0, y: 0 };
    this.lastAt = null;
  }
  sample(event) {
    const { left, top, width, height, travel } = this.bounds;
    const input = readJoystick(event.clientX - left - width / 2, event.clientY - top - height / 2, travel, this.deadZone);
    this.vector = { x: input.x, y: input.y };
    this.onStick({ x: input.thumbX * travel, y: input.thumbY * travel, active: true });
  }
  activate() {
    if (this.abort) return;
    this.abort = new AbortController();
    const options = { signal: this.abort.signal };
    this.target.addEventListener('pointerdown', event => {
      if (event.button !== 0 || this.pointerId !== null || !this.canPlay()) return;
      event.preventDefault();
      this.bounds = this.readBounds();
      this.pointerId = event.pointerId;
      this.lastAt = this.clock();
      this.target.setPointerCapture(event.pointerId);
      this.sample(event);
    }, options);
    this.target.addEventListener('pointermove', event => {
      if (event.pointerId !== this.pointerId || this.pointerId === null) return;
      event.preventDefault();
      if (!this.canPlay()) { this.reset(); return; }
      this.sample(event);
    }, options);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) this.target.addEventListener(type, event => {
      if (event.pointerId === this.pointerId) this.reset();
    }, options);
    this.target.addEventListener('contextmenu', event => event.preventDefault(), options);
  }
  update(now) {
    if (this.pointerId === null) return;
    if (!this.canPlay()) { this.reset(); return; }
    const seconds = Math.max(0, Math.min(this.maxFrameMs, now - this.lastAt)) / 1000;
    this.lastAt = now;
    if (seconds && (this.vector.x || this.vector.y)) this.onMove({ x: this.vector.x * this.speed * seconds, y: this.vector.y * this.speed * seconds });
  }
  reset() {
    const id = this.pointerId;
    this.pointerId = null;
    this.lastAt = null;
    this.vector = { x: 0, y: 0 };
    if (id !== null && this.target.hasPointerCapture(id)) this.target.releasePointerCapture(id);
    this.onStick({ x: 0, y: 0, active: false });
  }
  deactivate() { this.abort?.abort(); this.abort = null; this.reset(); }
}
