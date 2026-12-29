import { Maze } from './maze.js';
import { GameSession } from './session.js';
import { GameView } from './view.js';
import { SoundBank } from './audio.js';
import { GameUI } from './ui.js';
import { GameController } from './controller.js';
import { EventBus } from './event-bus.js';
import { GameActions } from './game-actions.js';
import { StepInput } from './step-input.js';
import { InputModes } from './input/input-modes.js';
import { MouseControls } from './input/mouse-controls.js';
import { StepControls } from './input/step-controls.js';
import { JoystickControls } from './input/joystick-controls.js';
import { ResponsiveLayout } from './responsive-layout.js';
import { SoundFeedback } from './sound-feedback.js';
import { BrowserLifecycle } from './browser-lifecycle.js';
import { LookPose, relativeMovement } from './xr/look-pose.js';
import { DeviceLook } from './xr/device-look.js';
import { XRView } from './xr/xr-view.js';
import { ViewModes } from './xr/view-modes.js';
import { PresentationController } from './xr/presentation-controller.js';

// Composition Root: конкретные зависимости выбираются в одном месте.
function boot() {
  const clock = () => performance.now();
  const maze = new Maze();
  const session = new GameSession(maze, { clock, events: new EventBus() });
  const actions = new GameActions(session);
  const ui = new GameUI();
  const topDown = new GameView(ui.viewport, maze);
  const look = new LookPose();
  const view = new ViewModes(topDown, new XRView(maze, topDown.renderer, look));
  const sounds = new SoundBank();
  const canPlay = () => actions.isPlaying;
  const controls = new InputModes({
    initialMode: matchMedia('(pointer: coarse)').matches ? 'joystick' : 'mouse',
    strategies: new Map([
      ['mouse', new MouseControls({ target: ui.board, canPlay,
        coordinates: (x, y) => view.toWorld(x, y),
        onMove: (point) => actions.moveTo(point), onLeave: () => {} })],
      ['buttons', new StepControls({ buttons: ui.directionButtons, keyTarget: window,
        repeater: new StepInput(), clock, canPlay, onStep: (direction) => actions.step(direction) })],
      ['joystick', new JoystickControls({ target: ui.joystick, clock, canPlay,
        readBounds: () => ui.joystickBounds(), onStick: (stick) => ui.renderJoystick(stick),
        onMove: (offset) => actions.moveBy(view.mode === 'xr' ? relativeMovement(offset, look.heading) : offset) })],
    ]),
  });
  const layout = new ResponsiveLayout({
    maze, view, area: ui.area, board: ui.board,
    viewport: () => ({ width: window.innerWidth, height: window.innerHeight, coarse: matchMedia('(pointer: coarse)').matches }),
    observe: (area, resize) => { const observer = new ResizeObserver(resize); observer.observe(area); return observer; },
    onResize: () => controls.reset(),
    onLayout: ({ compact, overview }) => {
      ui.overviewToggle.hidden = view.mode === 'xr' || !compact;
      ui.renderOverview(overview);
      ui.placeMarkers(maze, view);
    },
  });
  const sensors = new DeviceLook({ target: window, orientationAPI: window.DeviceOrientationEvent,
    secure: () => window.isSecureContext, schedule: (callback, delay) => window.setTimeout(callback, delay), cancel: id => window.clearTimeout(id) });
  const presentation = new PresentationController({ view, ui, controls, layout, look, sensors });
  return new GameController({ session, actions, view, ui, sounds, controls, layout, clock, presentation,
    feedback: new SoundFeedback({ events: session, sound: sounds }),
    lifecycle: new BrowserLifecycle({ windowTarget: window, documentTarget: document, canvas: view.renderer.domElement }),
    onError: showError,
  });
}
function showError(message) {
  document.getElementById('load-error-text').textContent = message;
  document.getElementById('load-error').hidden = false;
  document.getElementById('status').textContent = 'Игра не запущена.';
}
try { boot(); }
catch (error) {
  console.error(error);
  showError('Для запуска нужен браузер с поддержкой WebGL 2. Откройте игру в актуальном Chrome, Edge или Firefox и обновите страницу.');
}
