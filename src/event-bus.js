// Observer: издатель события не знает, какие объекты на него подписаны.
export class EventBus {
  constructor() { this.listeners = new Map(); }

  on(event, listener) {
    if (typeof listener !== 'function') throw new TypeError('Listener must be a function');
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    const subscribers = this.listeners.get(event);
    subscribers.add(listener);
    return () => {
      subscribers.delete(listener);
      if (!subscribers.size && this.listeners.get(event) === subscribers) this.listeners.delete(event);
    };
  }

  emit(event, payload) {
    // Снимок списка позволяет отписаться прямо во время уведомления.
    for (const listener of [...(this.listeners.get(event) || [])]) listener(payload);
  }
}
