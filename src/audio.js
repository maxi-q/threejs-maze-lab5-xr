export class SoundBank {
  constructor() {
    this.enabled = true;
    this.clips = { click: document.getElementById('audio-click'), wall: document.getElementById('audio-wall'), win: document.getElementById('audio-win') };
    this.clips.click.volume = .36;
    this.clips.wall.volume = .45;
    this.clips.win.volume = .48;
  }
  toggle() {
    this.enabled = !this.enabled;
    if (!this.enabled) for (const clip of Object.values(this.clips)) { clip.pause(); clip.currentTime = 0; }
    return this.enabled;
  }
  play(name) {
    if (!this.enabled) return;
    const clip = this.clips[name];
    if (!clip || clip.error) return;
    clip.currentTime = 0;
    const playback = clip.play();
    if (playback) playback.catch(() => {});
  }
}
