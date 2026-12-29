// Чистый расчёт раскладки можно проверить без окна и графического контекста.
export function calculateLayout({ areaWidth, areaHeight, mazeWidth, mazeHeight, mode, viewport, presentation = 'normal' }) {
  const compact = presentation === 'xr' || mode !== 'mouse' && (viewport.width < 760 || viewport.height < 520 || viewport.coarse);
  const scale = Math.min(areaWidth / mazeWidth, areaHeight / mazeHeight);
  return { compact, width: Math.max(1, compact ? areaWidth : Math.floor(mazeWidth * scale)),
    height: Math.max(1, compact ? areaHeight : Math.floor(mazeHeight * scale)) };
}

// Одна ответственность: размеры поля и конфигурация камеры.
export class ResponsiveLayout {
  constructor({ maze, view, area, board, viewport, observe, onResize, onLayout }) {
    Object.assign(this, { maze, view, area, board, viewport, observe, onResize, onLayout });
    this.previousSize = '';
    this.overview = false;
    this.mode = 'mouse';
    this.presentation = 'normal';
    this.observer = null;
  }
  connect(mode) {
    this.mode = mode;
    this.resize();
    if (!this.observer) this.observer = this.observe(this.area, () => this.resize());
  }
  setMode(mode) { this.mode = mode; this.resize(); }
  setPresentation(mode) { this.presentation = mode; this.resize(); }
  setOverview(enabled) {
    this.overview = enabled;
    this.view.setOverview(enabled);
    this.onLayout({ compact: this.compact, overview: enabled });
    this.view.draw();
  }
  resize() {
    const { width, height, compact } = calculateLayout({
      areaWidth: this.area.clientWidth, areaHeight: this.area.clientHeight,
      mazeWidth: this.maze.width, mazeHeight: this.maze.height, mode: this.mode, viewport: this.viewport(), presentation: this.presentation,
    });
    const size = width + 'x' + height + ':' + compact;
    if (size === this.previousSize) return;
    if (this.previousSize) this.onResize();
    this.previousSize = size;
    this.compact = compact;
    this.board.style.width = width + 'px';
    this.board.style.height = height + 'px';
    this.view.resize(width, height, compact);
    this.view.setOverview(this.overview);
    this.onLayout({ compact, overview: this.overview });
    this.view.draw();
  }
  destroy() { this.observer?.disconnect(); this.observer = null; }
}
