export const DIRECTIONS = {
  up: { x: 0, y: -1 }, down: { x: 0, y: 1 },
  left: { x: -1, y: 0 }, right: { x: 1, y: 0 },
};
export const KEY_DIRECTIONS = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
};

// Одинаковые команды для клавиатуры, мыши и пальца на кнопках направлений.
// Состояние удержания сбрасывается при отмене касания и завершении попытки.
export class StepInput {
  constructor({ delay = 300, interval = 160 } = {}) {
    this.delay = delay;
    this.interval = interval;
    this.held = new Map();
    this.nextAt = Infinity;
  }
  press(id, direction, now) {
    if (!DIRECTIONS[direction] || this.held.has(id)) return null;
    this.held.set(id, direction);
    this.nextAt = now + this.delay;
    return DIRECTIONS[direction];
  }
  release(id, now) {
    const active = [...this.held.keys()].at(-1);
    this.held.delete(id);
    if (active === id) this.nextAt = this.held.size ? now + this.delay : Infinity;
  }
  update(now) {
    if (!this.held.size || now < this.nextAt) return null;
    // После зависания кадра делаем один шаг, без накопленного рывка.
    this.nextAt = now + this.interval;
    return DIRECTIONS[[...this.held.values()].at(-1)];
  }
  reset() { this.held.clear(); this.nextAt = Infinity; }
}
