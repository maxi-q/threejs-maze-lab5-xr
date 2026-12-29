export class PresentationController {
  constructor({ view, ui, controls, layout, look, sensors }) {
    Object.assign(this, { view, ui, controls, layout, look, sensors });
    this.mode = 'normal';
    this.savedInput = controls.mode;
  }
  connect(changed) {
    this.changed = changed;
    this.abort = new AbortController();
    const options = { signal: this.abort.signal };
    this.ui.normalTab.addEventListener('click', () => this.select('normal'), options);
    this.ui.xrTab.addEventListener('click', () => this.select('xr'), options);
    for (const tab of [this.ui.normalTab, this.ui.xrTab]) tab.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const mode = event.key === 'Home' ? 'normal' : event.key === 'End' ? 'xr' : this.mode === 'xr' ? 'normal' : 'xr';
      this.select(mode);
      (mode === 'xr' ? this.ui.xrTab : this.ui.normalTab).focus();
    }, options);
    this.ui.sensorButton.addEventListener('click', () => { if (this.mode === 'xr') { this.look.center(); this.enableSensors(); } }, options);
    this.ui.renderPresentation('normal');
  }
  select(mode) {
    if (!['normal', 'xr'].includes(mode) || mode === this.mode) return;
    this.controls.reset();
    if (mode === 'xr') { this.savedInput = this.controls.mode; this.controls.select('joystick'); }
    else { this.sensors.stop(); this.controls.select(this.savedInput); }
    this.mode = mode;
    this.view.setMode(mode);
    this.ui.renderPresentation(mode);
    this.changed();
    this.layout.setMode(this.controls.mode);
    this.layout.setPresentation(mode);
    this.view.draw();
    if (mode === 'xr') return this.enableSensors();
  }
  enableSensors() {
    this.look.rebase();
    return this.sensors.start({
      onData: angles => { if (this.mode === 'xr' && this.look.update(angles)) this.view.xr.updateLook(); },
      onStatus: status => { if (this.mode === 'xr') this.ui.renderSensorStatus(status); },
    });
  }
  destroy() { this.abort?.abort(); this.sensors.stop(); }
}
