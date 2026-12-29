// Strategy: абсолютное положение указателя переводится в мировые координаты.
export class MouseControls {
  constructor({ target, coordinates, canPlay, onMove, onLeave }) {
    Object.assign(this, { target, coordinates, canPlay, onMove, onLeave });
    this.abort = null;
  }
  activate() {
    if (this.abort) return;
    this.abort = new AbortController();
    const options = { signal: this.abort.signal };
    this.target.addEventListener('pointermove', (event) => {
      if (event.pointerType === 'touch' || !this.canPlay()) return;
      this.onMove(this.coordinates(event.clientX, event.clientY));
    }, options);
    this.target.addEventListener('pointerleave', (event) => {
      if (event.pointerType !== 'touch' && this.canPlay()) this.onLeave();
    }, options);
  }
  reset() {} // У непрерывного указателя нет удержанной команды.
  update() {} // Координаты приходят событиями, повтор по кадрам не нужен.
  deactivate() { this.abort?.abort(); this.abort = null; this.reset(); }
}
