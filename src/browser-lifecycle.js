// Адаптер браузера: превращает события окна/документа/WebGL в два уведомления.
export class BrowserLifecycle {
  constructor({ windowTarget, documentTarget, canvas }) {
    Object.assign(this, { windowTarget, documentTarget, canvas });
    this.abort = null;
  }
  connect({ onPause, onContextLost }) {
    this.destroy();
    this.abort = new AbortController();
    const options = { signal: this.abort.signal };
    this.windowTarget.addEventListener('blur', onPause, options);
    this.documentTarget.addEventListener('visibilitychange', () => {
      if (this.documentTarget.hidden) onPause();
    }, options);
    this.canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      onPause();
      onContextLost();
    }, options);
  }
  destroy() { this.abort?.abort(); this.abort = null; }
}
