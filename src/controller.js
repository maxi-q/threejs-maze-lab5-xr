// MVC Controller: координация команд и представлений.
// Конкретные способы ввода, браузер и раскладка передаются снаружи (DIP).
export class GameController {
  constructor({ session, actions, view, ui, sounds, controls, layout, feedback, lifecycle, clock, onError, presentation = null }) {
    Object.assign(this, { session, actions, view, ui, sounds, controls, layout, feedback, lifecycle, clock, onError, presentation });
    this.input = new AbortController();
    feedback.connect();
    this.bindModel();
    this.bindUI();
    controls.activate();
    ui.renderSound(sounds.enabled);
    this.refreshUI();
    layout.connect(controls.mode);
    presentation?.connect(() => this.refreshUI());
    lifecycle.connect({
      onPause: () => controls.reset(),
      onContextLost: () => onError('Браузер потерял графический контекст. Обновите страницу.'),
    });
    view.renderer.setAnimationLoop((now) => this.tick(now));
  }
  refreshUI(event) {
    this.ui.render(this.session, event, this.controls.mode);
    this.ui.placeMarkers(this.session.maze, this.view);
  }
  bindModel() {
    const { session, view, ui, controls } = this;
    this.unsubscribe = [
      session.on('move', () => {
        view.placePlayer(session.position);
        ui.placeMarkers(session.maze, view);
      }),
      session.subscribe((event) => {
        if (event === 'move') return;
        controls.reset();
        view.placePlayer(session.position);
        this.refreshUI(event);
        view.draw();
      }),
    ];
  }
  chooseMode(mode) {
    if (this.actions.isPlaying || !this.controls.select(mode)) return false;
    this.controls.reset();
    this.refreshUI();
    this.layout.setMode(mode);
    return true;
  }
  bindUI() {
    const { actions, ui, sounds, layout } = this;
    const options = { signal: this.input.signal };
    for (const button of [ui.startTrigger, ui.startButton]) button.addEventListener('click', () => actions.start(), options);
    ui.retryButton.addEventListener('click', () => actions.retry(), options);
    ui.restartButton?.addEventListener('click', () => actions.restart(), options);
    ui.modeMouse.addEventListener('click', () => this.chooseMode('mouse'), options);
    ui.modeButtons.addEventListener('click', () => this.chooseMode('buttons'), options);
    ui.modeJoystick.addEventListener('click', () => this.chooseMode('joystick'), options);
    ui.overviewToggle.addEventListener('click', () => layout.setOverview(!layout.overview), options);
    ui.soundToggle.addEventListener('click', () => {
      if (actions.isPlaying) return;
      const enabled = sounds.toggle();
      ui.renderSound(enabled);
      if (enabled) sounds.play('click');
    }, options);
  }
  tick(now = this.clock()) {
    if (this.actions.isPlaying) {
      this.controls.update(now);
      this.ui.renderClock(this.session.elapsed);
    }
    this.view.draw();
  }
  destroy() {
    this.view.renderer.setAnimationLoop(null);
    this.input.abort();
    this.presentation?.destroy();
    this.lifecycle.destroy();
    this.controls.destroy();
    this.layout.destroy();
    this.feedback.disconnect();
    for (const unsubscribe of this.unsubscribe) unsubscribe();
  }
}
