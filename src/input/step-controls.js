import { DIRECTIONS, KEY_DIRECTIONS } from '../step-input.js';

// Strategy: клавиатура и сенсорные кнопки дают одинаковые дискретные команды.
export class StepControls {
  constructor({ buttons, keyTarget, repeater, clock, canPlay, onStep }) {
    Object.assign(this, { buttons, keyTarget, repeater, clock, canPlay, onStep });
    this.abort = null;
    this.captures = new Map();
  }
  press(id, direction) {
    if (!this.canPlay()) return;
    const step = this.repeater.press(id, direction, this.clock());
    if (step) this.onStep(step);
  }
  activate() {
    if (this.abort) return;
    this.abort = new AbortController();
    const options = { signal: this.abort.signal };
    for (const button of this.buttons) {
      const direction = button.dataset.direction;
      button.addEventListener('pointerdown', (event) => {
        if (event.button !== 0 || !this.canPlay()) return;
        event.preventDefault();
        button.setPointerCapture(event.pointerId);
        this.captures.set(event.pointerId, button);
        this.press('pointer:' + event.pointerId, direction);
      }, options);
      const release = (event) => {
        this.captures.delete(event.pointerId);
        this.repeater.release('pointer:' + event.pointerId, this.clock());
      };
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, release, options);
      button.addEventListener('contextmenu', (event) => event.preventDefault(), options);
      button.addEventListener('click', (event) => {
        if (event.detail === 0 && this.canPlay()) this.onStep(DIRECTIONS[direction]);
      }, options);
    }
    this.keyTarget.addEventListener('keydown', (event) => {
      const direction = KEY_DIRECTIONS[event.code];
      if (!direction || !this.canPlay()) return;
      event.preventDefault();
      this.press(event.code, direction);
    }, options);
    this.keyTarget.addEventListener('keyup', (event) => this.repeater.release(event.code, this.clock()), options);
  }
  update(now) {
    if (!this.canPlay()) return;
    const step = this.repeater.update(now);
    if (step) this.onStep(step);
  }
  reset() {
    for (const [id, button] of [...this.captures]) {
      if (button.hasPointerCapture(id)) button.releasePointerCapture(id);
    }
    this.captures.clear();
    this.repeater.reset();
  }
  deactivate() { this.abort?.abort(); this.abort = null; this.reset(); }
}
