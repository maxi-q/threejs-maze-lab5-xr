class SessionState {
  constructor(name) { this.name = name; }
  enter() {}
  exit() {}
  start() { return false; }
  move() {}
  fail() { return false; }
  retry() { return false; }
}

export class ReadyState extends SessionState {
  constructor() { super('ready'); }
  enter(session) {
    session.position = { ...session.maze.start };
    session.elapsedMs = 0;
    session.startedAt = 0;
    session.reason = '';
  }
  start(session, point) {
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return false;
    if (Math.hypot(point.x - session.position.x, point.y - session.position.y) > session.maze.radius) return false;
    session.transitionTo(new PlayingState(), 'start');
    return true;
  }
}

export class PlayingState extends SessionState {
  constructor() { super('playing'); }
  enter(session) {
    session.startedAt = session.clock();
    session.elapsedMs = 0;
  }
  exit(session) {
    session.elapsedMs = session.elapsed;
  }
  move(session, point) {
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
    const hit = session.maze.sweep(session.position, point);
    if (hit) {
      session.position = hit.position;
      this.fail(session, 'wall');
      return;
    }
    session.position = { ...point };
    if (session.maze.atFinish(point)) session.transitionTo(new WonState(), 'win');
    else session.emit('move');
  }
  fail(session, reason) {
    session.reason = reason;
    session.transitionTo(new FailedState(), 'fail');
    return true;
  }
}

class FinishedState extends SessionState {
  retry(session) {
    session.attempt++;
    session.transitionTo(new ReadyState(), 'retry');
    return true;
  }
}
export class FailedState extends FinishedState {
  constructor() { super('failed'); }
}
export class WonState extends FinishedState {
  constructor() { super('won'); }
}
