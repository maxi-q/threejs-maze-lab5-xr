import { EventBus } from './event-bus.js';
import { ReadyState } from './states.js';

export class GameSession {
  constructor(maze, { clock = () => performance.now(), events = new EventBus() } = {}) {
    this.maze = maze;
    this.clock = clock;
    this.events = events;
    this.attempt = 1;
    this.currentState = new ReadyState();
    this.currentState.enter(this);
  }
  get state() { return this.currentState.name; }
  on(type, listener) { return this.events.on(type, listener); }
  subscribe(listener) {
    return this.on('change', ({ type, session }) => listener(type, session));
  }
  emit(type) {
    this.events.emit(type, this);
    this.events.emit('change', { type, session: this });
  }
  transitionTo(nextState, event) {
    this.currentState.exit(this);
    this.currentState = nextState;
    this.currentState.enter(this);
    this.emit(event);
  }
  get elapsed() {
    return this.state === 'playing' ? Math.max(0, this.clock() - this.startedAt) : this.elapsedMs;
  }
  // Действия делегируются текущему состоянию.
  start(point) { return this.currentState.start(this, point); }
  move(point) { return this.currentState.move(this, point); }
  fail(reason) { return this.currentState.fail(this, reason); }
  retry() { return this.currentState.retry(this); }
  restart() {
    if (this.state === 'ready') return false;
    this.attempt++;
    this.transitionTo(new ReadyState(), 'retry');
    return true;
  }
}
export function formatTime(milliseconds) {
  const tenths = Math.floor(Math.max(0, milliseconds) / 100);
  return String(Math.floor(tenths / 600)).padStart(2, '0') + ':' +
    String(Math.floor(tenths / 10) % 60).padStart(2, '0') + '.' + tenths % 10;
}
