// One canvas and one model position, two independent camera/scene representations.
export class ViewModes {
  constructor(topDown, xr) { Object.assign(this, { topDown, xr, renderer: topDown.renderer }); this.mode = 'normal'; }
  setMode(mode) {
    this.mode = mode;
    this.topDown.dirty = this.xr.dirty = true;
    this.renderer.domElement.setAttribute('aria-label', mode === 'xr' ? 'Лабиринт. Вид от первого лица.' : 'Лабиринт. Обычный вид сверху.');
  }
  get screenWidth() { return this.topDown.screenWidth; }
  get screenHeight() { return this.topDown.screenHeight; }
  get worldWidth() { return this.topDown.worldWidth; }
  placePlayer(point) { this.topDown.placePlayer(point); this.xr.placePlayer(point); }
  resize(width, height, compact) { this.topDown.resize(width, height, compact); this.xr.resize(width, height); }
  setOverview(enabled) { this.topDown.setOverview(enabled); }
  toWorld(x, y) { return this.topDown.toWorld(x, y); }
  toScreen(point) { return this.topDown.toScreen(point); }
  draw() { (this.mode === 'xr' ? this.xr : this.topDown).draw(); }
}
