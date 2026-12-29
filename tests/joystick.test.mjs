import test from 'node:test';
import assert from 'node:assert/strict';
import { readJoystick, JoystickControls } from '../src/input/joystick-controls.js';
import { InputModes } from '../src/input/input-modes.js';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);
function send(target, type, properties = {}) {
  const event = Object.assign(new Event(type, { cancelable: true }), properties);
  target.dispatchEvent(event);
  return event;
}
class Pad extends EventTarget {
  constructor() { super(); this.captured = new Set(); }
  setPointerCapture(id) { this.captured.add(id); }
  hasPointerCapture(id) { return this.captured.has(id); }
  releasePointerCapture(id) { this.captured.delete(id); send(this, 'lostpointercapture', { pointerId: id }); }
}
function fixture() {
  const target = new Pad(), moves = [], sticks = [];
  let time = 0, playing = true;
  const controls = new JoystickControls({ target, readBounds: () => ({left:10,top:20,width:152,height:152,travel:36}),
    clock: () => time, canPlay: () => playing, onMove: offset => moves.push(offset), onStick: stick => sticks.push(stick) });
  const down = (id=1,x=122,y=96) => send(target,'pointerdown',{pointerId:id,button:0,pointerType:'touch',clientX:x,clientY:y});
  return { target, moves, sticks, controls, down, setTime: value => time=value, setPlaying: value => playing=value };
}

test('joystick: center and finger jitter cause no movement', () => {
  for (const [x,y] of [[0,0],[4,2],[-2,3]]) {
    const value=readJoystick(x,y,36); near(value.x,0); near(value.y,0);
  }
  assert.deepEqual(readJoystick(NaN,0,36),{x:0,y:0,thumbX:0,thumbY:0});
});
test('joystick: partial deflection gives lower speed and a circular limit prevents faster diagonal motion', () => {
  const partial=readJoystick(18,0,36), full=readJoystick(36,0,36), diagonal=readJoystick(100,100,36);
  assert.ok(partial.x>0&&partial.x<full.x); near(full.x,1);
  near(Math.hypot(diagonal.x,diagonal.y),1); near(Math.hypot(diagonal.thumbX,diagonal.thumbY),1);
  assert.ok(readJoystick(-36,-36,36).x<0&&readJoystick(-36,-36,36).y<0);
});
test('joystick: movement is frame-time based, not event-count based', () => {
  const run = times => { const f=fixture();f.controls.activate();assert.equal(f.down().defaultPrevented,true);
    assert.equal(f.moves.length,0);for(const time of times)f.controls.update(time);
    const distance=f.moves.reduce((sum,p)=>sum+p.x,0);f.controls.deactivate();return distance; };
  near(run([16,32]),run([32])); near(run([32]),120*.032);
});
test('joystick: stalled frames cannot accumulate a large jump', () => {
  const f=fixture();f.controls.activate();f.down();f.controls.update(10000);
  near(f.moves[0].x,6);f.controls.update(10016);near(f.moves[1].x,1.92);f.controls.deactivate();
});
for (const type of ['pointerup','pointercancel','lostpointercapture']) test(`joystick: ${type} stops movement and returns the thumb to center`, () => {
  const f=fixture();f.controls.activate();f.down();f.controls.update(16);
  send(f.target,type,{pointerId:1});f.controls.update(1000);
  assert.equal(f.moves.length,1);assert.equal(f.target.hasPointerCapture(1),false);
  assert.deepEqual(f.sticks.at(-1),{x:0,y:0,active:false});f.controls.deactivate();
});
test('joystick: another finger cannot change direction or release the active pointer', () => {
  const f=fixture();f.controls.activate();f.down();f.down(2,50,96);
  send(f.target,'pointermove',{pointerId:2,clientX:50,clientY:96});send(f.target,'pointerup',{pointerId:2});
  f.controls.update(16);assert.ok(f.moves[0].x>0);near(f.moves[0].y,0);assert.equal(f.target.hasPointerCapture(2),false);
  send(f.target,'pointermove',{pointerId:1,clientX:86,clientY:132});f.controls.update(32);
  near(f.moves[1].x,0);assert.ok(f.moves[1].y>0);f.controls.deactivate();
});
test('joystick: reset clears captured input before retry; inactive attempts ignore touch', () => {
  const f=fixture();f.controls.activate();f.setPlaying(false);f.down();f.controls.update(100);assert.equal(f.moves.length,0);
  f.setPlaying(true);f.down();f.controls.reset();assert.equal(f.target.hasPointerCapture(1),false);
  f.controls.update(1000);assert.equal(f.moves.length,0);
  f.setTime(2000);f.down();f.setPlaying(false);f.controls.update(2016);
  assert.equal(f.target.hasPointerCapture(1),false);assert.equal(f.moves.length,0);f.controls.deactivate();
});
test('joystick: strategy switching detaches input and repeated activation does not duplicate movement', () => {
  const f=fixture(), other={activate(){},deactivate(){},reset(){},update(){}};
  const modes=new InputModes({strategies:new Map([['joystick',f.controls],['other',other]]),initialMode:'joystick'});
  modes.activate();modes.activate();f.down();modes.update(16);assert.equal(f.moves.length,1);
  modes.select('other');f.down();modes.update(1000);assert.equal(f.moves.length,1);
  modes.select('joystick');f.setTime(1000);f.down();modes.update(1016);assert.equal(f.moves.length,2);
  modes.destroy();f.down();f.controls.update(2000);assert.equal(f.moves.length,2);
});
