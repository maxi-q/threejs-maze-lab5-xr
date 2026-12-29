import { CELL } from './maze.js';

// Прикладные команды общие для всех способов ввода; DOM и Three.js здесь нет.
export class GameActions {
  constructor(session, { stepSize = CELL } = {}) {
    this.session = session;
    this.stepSize = stepSize;
  }
  get isPlaying() { return this.session.state === 'playing'; }
  start() { return this.session.start(this.session.maze.start); }
  retry() { return this.session.retry(); }
  restart() { return this.session.restart(); }
  fail(reason) { return this.session.fail(reason); }
  moveTo(point) { return this.session.move(point); }
  moveBy(offset) {
    if (!this.isPlaying || !offset || !Number.isFinite(offset.x) || !Number.isFinite(offset.y)) return;
    const position = this.session.position;
    this.moveTo({ x: position.x + offset.x, y: position.y + offset.y });
  }
  step(direction) {
    if (!this.isPlaying || !direction || !Number.isInteger(direction.x) || !Number.isInteger(direction.y)) return;
    if (Math.abs(direction.x) + Math.abs(direction.y) !== 1) return;
    const position = this.session.position;
    this.moveTo({ x: position.x + direction.x * this.stepSize, y: position.y + direction.y * this.stepSize });
  }
}
