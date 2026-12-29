/**
 * Узкий контракт Strategy (структурный интерфейс JavaScript).
 * activate(): подключить ввод один раз; deactivate(): отключить и сбросить его;
 * reset(): очистить удержанные команды; update(now): обработать очередной кадр.
 * Методы не меняют DOM-раскладку, звук и правила столкновения.
 * @typedef {{activate:()=>void, deactivate:()=>void, reset:()=>void, update:(now:number)=>void}} InputStrategy
 */
export class InputModes {
  /** @param {{strategies: Map<string, InputStrategy>, initialMode: string}} options */
  constructor({ strategies, initialMode }) {
    for (const strategy of strategies.values()) {
      for (const method of ['activate', 'deactivate', 'reset', 'update']) {
        if (typeof strategy[method] !== 'function') throw new TypeError('Input strategy requires ' + method + '()');
      }
    }
    if (!strategies.has(initialMode)) throw new Error('Unknown input mode: ' + initialMode);
    this.strategies = new Map(strategies);
    this.mode = initialMode;
    this.active = false;
  }
  get current() { return this.strategies.get(this.mode); }
  activate() {
    if (this.active) return;
    this.current.activate();
    this.active = true;
  }
  select(mode) {
    if (!this.strategies.has(mode)) return false;
    if (mode === this.mode) return true;
    if (this.active) this.current.deactivate();
    this.mode = mode;
    if (this.active) this.current.activate();
    return true;
  }
  reset() { this.current.reset(); }
  update(now) { if (this.active) this.current.update(now); }
  destroy() {
    if (this.active) this.current.deactivate();
    this.active = false;
  }
}
