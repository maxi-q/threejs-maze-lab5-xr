const CLIPS = { start: 'click', retry: 'click', fail: 'wall', win: 'win' };

// Observer: эта подписка отвечает только за звуковую реакцию на события.
// Требует лишь events.on() и sound.play(), а не DOM или всю модель игры.
export class SoundFeedback {
  constructor({ events, sound }) {
    Object.assign(this, { events, sound });
    this.unsubscribe = [];
  }
  connect() {
    if (this.unsubscribe.length) return;
    for (const [event, clip] of Object.entries(CLIPS)) {
      this.unsubscribe.push(this.events.on(event, () => this.sound.play(clip)));
    }
  }
  disconnect() {
    for (const unsubscribe of this.unsubscribe) unsubscribe();
    this.unsubscribe = [];
  }
}
