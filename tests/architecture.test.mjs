import test from 'node:test';
import assert from 'node:assert/strict';
import { setMaxListeners } from 'node:events';
import { InputModes } from '../src/input/input-modes.js';
import { MouseControls } from '../src/input/mouse-controls.js';
import { StepControls } from '../src/input/step-controls.js';
import { JoystickControls } from '../src/input/joystick-controls.js';
import { StepInput } from '../src/step-input.js';
import { EventBus } from '../src/event-bus.js';
import { SoundFeedback } from '../src/sound-feedback.js';
import { calculateLayout, ResponsiveLayout } from '../src/responsive-layout.js';
import { BrowserLifecycle } from '../src/browser-lifecycle.js';
import { GameController } from '../src/controller.js';
import { GameSession } from '../src/session.js';
import { Maze } from '../src/maze.js';
import { GameActions } from '../src/game-actions.js';

// В Node один AbortSignal подписан на набор DOM-событий четырёх кнопок.
setMaxListeners(0);
function send(target, type, properties = {}) {
  const event = Object.assign(new Event(type, { cancelable: true }), properties);
  target.dispatchEvent(event);
  return event;
}
class Button extends EventTarget {
  constructor(direction) { super(); this.dataset = { direction }; this.captured = new Set(); }
  setPointerCapture(id) { this.captured.add(id); }
  hasPointerCapture(id) { return this.captured.has(id); }
  releasePointerCapture(id) { this.captured.delete(id); send(this, 'lostpointercapture', { pointerId: id }); }
  dispatchEvent(event) {
    const result = super.dispatchEvent(event);
    if (['pointerup', 'pointercancel'].includes(event.type) && this.captured.has(event.pointerId)) this.releasePointerCapture(event.pointerId);
    return result;
  }
}
function inputFixture() {
  const target = new EventTarget(), keys = new EventTarget(), button = new Button('right');
  const moves = [], leaves = [], steps = [];
  let playing = true, time = 0;
  const mouse = new MouseControls({ target, coordinates: (x, y) => ({ x: x * 2, y: y * 2 }),
    canPlay: () => playing, onMove: p => moves.push(p), onLeave: () => leaves.push('leave') });
  const repeater = new StepInput();
  const buttons = new StepControls({ buttons: [button], keyTarget: keys, repeater,
    clock: () => time, canPlay: () => playing, onStep: p => steps.push(p) });
  const joystick = new JoystickControls({ target: button, readBounds: () => ({left:0,top:0,width:100,height:100,travel:40}),
    clock: () => time, canPlay: () => playing, onMove: p => moves.push(p), onStick: () => {} });
  return { target, keys, button, mouse, buttons, joystick, repeater, moves, steps, leaves,
    setTime: value => time = value, setPlaying: value => playing = value };
}

test('Strategy: only the selected input handles events; repeated switching does not duplicate listeners', () => {
  const f = inputFixture();
  const modes = new InputModes({ strategies: new Map([['mouse', f.mouse], ['buttons', f.buttons]]), initialMode: 'mouse' });
  modes.activate(); modes.activate();
  send(f.keys, 'keydown', { code: 'ArrowRight' }); assert.equal(f.steps.length, 0);
  send(f.target, 'pointermove', { pointerType: 'mouse', clientX: 4, clientY: 6 }); assert.deepEqual(f.moves, [{ x: 8, y: 12 }]);
  for (let i = 0; i < 10; i++) { modes.select('buttons'); modes.select('mouse'); }
  modes.select('buttons');
  send(f.target, 'pointermove', { pointerType: 'mouse', clientX: 7, clientY: 7 }); assert.equal(f.moves.length, 1);
  send(f.keys, 'keydown', { code: 'KeyD' }); send(f.keys, 'keydown', { code: 'KeyD', repeat: true }); assert.equal(f.steps.length, 1);
  modes.select('mouse'); assert.equal(f.repeater.held.size, 0);
  modes.destroy(); send(f.target, 'pointermove', { pointerType: 'mouse', clientX: 2, clientY: 2 }); assert.equal(f.moves.length, 1);
});

for (const name of ['mouse', 'buttons', 'joystick']) test('LSP: common lifecycle contract for ' + name, () => {
  const f = inputFixture(), input = f[name];
  for (const method of ['activate', 'deactivate', 'reset', 'update']) assert.equal(typeof input[method], 'function');
  input.activate(); input.activate(); input.reset(); input.reset(); input.update(1000); input.deactivate(); input.deactivate(); input.update(2000);
  send(f.target, 'pointermove', { pointerType: 'mouse', clientX: 1, clientY: 1 });
  send(f.keys, 'keydown', { code: 'ArrowRight' });
  assert.equal(f.moves.length + f.steps.length, 0);
});

test('OCP: a third strategy can be injected without editing the dispatcher', () => {
  const calls = [];
  const extra = Object.fromEntries(['activate','deactivate','reset','update'].map(name => [name, () => calls.push(name)]));
  const f = inputFixture();
  const modes = new InputModes({ strategies: new Map([['mouse', f.mouse], ['external', extra]]), initialMode: 'mouse' });
  modes.activate(); assert.equal(modes.select('unknown'), false); assert.equal(modes.mode, 'mouse');
  modes.select('external'); modes.reset(); modes.update(1); modes.destroy();
  assert.deepEqual(calls, ['activate','reset','update','deactivate']);
});

test('invalid input contracts fail at composition time', () => {
  assert.throws(() => new InputModes({ strategies: new Map([['bad', {}]]), initialMode: 'bad' }), /requires activate/);
  assert.throws(() => new InputModes({ strategies: new Map(), initialMode: 'missing' }), /Unknown input mode/);
});

test('mouse strategy ignores touch and inactive attempts', () => {
  const f = inputFixture(); f.mouse.activate();
  send(f.target, 'pointermove', { pointerType: 'touch', clientX: 1, clientY: 1 });
  send(f.target, 'pointerleave', { pointerType: 'touch' });
  f.setPlaying(false); send(f.target, 'pointermove', { pointerType: 'mouse', clientX: 1, clientY: 1 });
  assert.equal(f.moves.length + f.leaves.length, 0);
  f.setPlaying(true); send(f.target, 'pointerleave', { pointerType: 'mouse' }); assert.equal(f.leaves.length, 1);
  f.mouse.deactivate();
});

for (const cancellation of ['pointerup', 'pointercancel', 'lostpointercapture']) test(cancellation + ' stops held touch movement', () => {
  const f = inputFixture(); f.buttons.activate();
  const down = send(f.button, 'pointerdown', { pointerId: 7, pointerType: 'touch', button: 0 });
  assert.equal(down.defaultPrevented, true); assert.equal(f.steps.length, 1);
  f.setTime(300); f.buttons.update(300); assert.equal(f.steps.length, 2);
  send(f.button, cancellation, { pointerId: 7 }); f.buttons.update(1000); assert.equal(f.steps.length, 2);
  f.buttons.deactivate();
});

test('reset releases pointer capture and prevents movement in the next attempt', () => {
  const f = inputFixture(); f.buttons.activate(); send(f.button, 'pointerdown', { pointerId: 9, button: 0 });
  assert.equal(f.button.hasPointerCapture(9), true); f.buttons.reset();
  assert.equal(f.button.hasPointerCapture(9), false); assert.equal(f.repeater.held.size, 0);
  f.buttons.update(5000); assert.equal(f.steps.length, 1); f.buttons.deactivate();
});

test('screen-button accessibility click and pointer click do not double a step', () => {
  const f = inputFixture(); f.buttons.activate();
  send(f.button, 'pointerdown', { pointerId: 1, button: 0 }); send(f.button, 'pointerup', { pointerId: 1 }); send(f.button, 'click', { detail: 1 });
  assert.equal(f.steps.length, 1); send(f.button, 'click', { detail: 0 }); assert.equal(f.steps.length, 2);
  f.setPlaying(false); send(f.button, 'click', { detail: 0 }); assert.equal(f.steps.length, 2); f.buttons.deactivate();
});

test('Observer and ISP: audio requires only on and play; connect/disconnect are idempotent', () => {
  const events = new EventBus(), clips = [];
  const feedback = new SoundFeedback({ events: { on: (type, f) => events.on(type, f) }, sound: { play: clip => clips.push(clip) } });
  feedback.connect(); feedback.connect(); events.emit('start'); events.emit('move'); events.emit('fail');
  assert.deepEqual(clips, ['click','wall']); feedback.disconnect(); feedback.disconnect(); events.emit('win');
  assert.deepEqual(clips, ['click','wall']); feedback.connect(); events.emit('win'); assert.deepEqual(clips, ['click','wall','win']); feedback.disconnect();
});

test('layout calculation is independent of browser globals and preserves desktop aspect ratio', () => {
  const base = { areaWidth: 1000, areaHeight: 500, mazeWidth: 1344, mazeHeight: 608 };
  const desktop = calculateLayout({ ...base, mode: 'mouse', viewport: { width:1280,height:720,coarse:false } });
  assert.deepEqual(desktop,{compact:false,width:1000,height:452});
  const phone = calculateLayout({ ...base, areaWidth:366,areaHeight:400,mode:'buttons',viewport:{width:390,height:844,coarse:true} });
  assert.deepEqual(phone,{compact:true,width:366,height:400});
  const landscape = calculateLayout({ ...base,mode:'buttons',viewport:{width:844,height:390,coarse:false} }); assert.equal(landscape.compact,true);
  const stick = calculateLayout({ ...base,mode:'joystick',viewport:{width:390,height:844,coarse:true} }); assert.equal(stick.compact,true);
});

test('layout refresh does not fail unchanged geometry and disconnects its observer', () => {
  const calls = [], area = {clientWidth:1000,clientHeight:500}; let resize, disconnected = 0;
  const layout = new ResponsiveLayout({ maze:{width:1344,height:608},area,board:{style:{}},viewport:()=>({width:1280,height:720,coarse:false}),
    view:{resize:(...a)=>calls.push(a),setOverview:()=>{},draw:()=>{}},onResize:()=>calls.push('resize'),onLayout:()=>{},
    observe:(_area,fn)=>{resize=fn;return{disconnect:()=>disconnected++};} });
  layout.connect('mouse'); resize(); assert.equal(calls.length,1);
  area.clientWidth=900;resize();assert.equal(calls[1],'resize');assert.equal(calls.length,3);
  layout.setOverview(true);assert.equal(calls.length,3);layout.destroy();layout.destroy();assert.equal(disconnected,1);
});

test('browser lifecycle signals focus/visibility/context loss once and removes handlers', () => {
  const windowTarget=new EventTarget(),documentTarget=Object.assign(new EventTarget(),{hidden:false}),canvas=new EventTarget();let pauses=0,errors=0;
  const lifecycle=new BrowserLifecycle({windowTarget,documentTarget,canvas});
  const handlers={onPause:()=>pauses++,onContextLost:()=>errors++};lifecycle.connect(handlers);lifecycle.connect(handlers);
  send(documentTarget,'visibilitychange');assert.equal(pauses,0);documentTarget.hidden=true;send(documentTarget,'visibilitychange');send(windowTarget,'blur');
  const lost=send(canvas,'webglcontextlost');assert.equal(lost.defaultPrevented,true);assert.equal(pauses,3);assert.equal(errors,1);
  lifecycle.destroy();send(windowTarget,'blur');assert.equal(pauses,3);
});

test('DIP: controller works with injected ports and completely detaches on destroy', () => {
  const session=new GameSession(new Maze()), actions=new GameActions(session), f=inputFixture();
  const controls=new InputModes({strategies:new Map([['mouse',f.mouse],['buttons',f.buttons]]),initialMode:'buttons'});
  const renders=[], clips=[];let loop;
  const ui={};for(const name of ['startButton','startTrigger','retryButton','modeMouse','modeButtons','modeJoystick','overviewToggle','soundToggle'])ui[name]=new EventTarget();
  Object.assign(ui,{render:(_s,e,mode)=>renders.push([e,mode]),placeMarkers:()=>{},renderSound:()=>{},renderClock:()=>{}});
  const sounds={enabled:true,play:c=>clips.push(c),toggle(){this.enabled=!this.enabled;return this.enabled;}};
  const view={placePlayer:()=>{},draw:()=>{},renderer:{setAnimationLoop:fn=>loop=fn}};
  const layout={overview:false,connect:()=>{},setMode:()=>{},setOverview:()=>{},destroy:()=>{}};
  const lifecycle={connect:()=>{},destroy:()=>{}};
  const controller=new GameController({session,actions,ui,view,sounds,controls,layout,lifecycle,
    feedback:new SoundFeedback({events:session,sound:sounds}),clock:()=>0,onError:()=>{}});
  send(ui.startButton,'click');assert.equal(session.state,'playing');assert.deepEqual(clips,['click']);
  assert.equal(controller.chooseMode('mouse'),false);assert.equal(controls.mode,'buttons');
  actions.fail('wall');assert.deepEqual(clips,['click','wall']);
  assert.equal(controller.chooseMode('mouse'),true);assert.equal(controller.chooseMode('unknown'),false);
  controller.destroy();controller.destroy();assert.equal(loop,null);
  const count=renders.length;actions.retry();send(ui.startButton,'click');send(f.keys,'keydown',{code:'KeyD'});
  assert.equal(session.state,'ready');assert.equal(renders.length,count);assert.deepEqual(clips,['click','wall']);assert.equal(f.steps.length,0);
});
