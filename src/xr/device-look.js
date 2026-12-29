import { orientationAngles } from './look-pose.js';

// Browser adapter: permission and sensor data only. It has no access to the game session.
export class DeviceLook {
  constructor({ target, orientationAPI, secure, schedule, cancel }) {
    Object.assign(this, { target, orientationAPI, secure, schedule, cancel });
    this.version = 0;
    this.abort = null;
    this.timer = null;
  }
  async start({ onData, onStatus }) {
    this.stop();
    const version = this.version;
    let status;
    const report = value => { if (version === this.version && status !== value) { status = value; onStatus(value); } };
    if (!this.secure()) { report('insecure'); return; }
    if (!this.orientationAPI) { report('unsupported'); return; }
    report('permission');
    try {
      // Invoked before the first await, within the XR tab / sensor button click.
      if (typeof this.orientationAPI.requestPermission === 'function') {
        const permission = await this.orientationAPI.requestPermission();
        if (version !== this.version) return;
        if (permission !== 'granted') { report('denied'); return; }
      }
    } catch { report('denied'); return; }
    if (version !== this.version) return;
    this.abort = new AbortController();
    const watchdog = delay => {
      if (this.timer !== null) this.cancel(this.timer);
      this.timer = this.schedule(() => report('no-data'), delay);
    };
    this.target.addEventListener('deviceorientation', event => {
      const angles = orientationAngles(event);
      if (!angles || !Number.isFinite(angles.heading)) return;
      onData(angles);
      report('ready');
      watchdog(8000);
    }, { signal: this.abort.signal });
    report('waiting');
    watchdog(2500);
  }
  stop() {
    this.version++;
    this.abort?.abort();
    this.abort = null;
    if (this.timer !== null) this.cancel(this.timer);
    this.timer = null;
  }
}
