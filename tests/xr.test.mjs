import test from 'node:test';
import assert from 'node:assert/strict';
import { Maze } from '../src/maze.js';
import { GameSession } from '../src/session.js';
import { GameActions } from '../src/game-actions.js';
import { GameController } from '../src/controller.js';
import { InputModes } from '../src/input/input-modes.js';
import { JoystickControls } from '../src/input/joystick-controls.js';
import { ResponsiveLayout } from '../src/responsive-layout.js';
import { DeviceLook } from '../src/xr/device-look.js';
import { LookPose, orientationAngles, relativeMovement } from '../src/xr/look-pose.js';
import { PresentationController } from '../src/xr/presentation-controller.js';
import { ViewModes } from '../src/xr/view-modes.js';
import { XRView } from '../src/xr/xr-view.js';

const near = (a,b) => assert.ok(Math.abs(a-b)<1e-7, `${a} != ${b}`);
function send(target,type,properties={}) { const e=Object.assign(new Event(type,{cancelable:true}),properties);target.dispatchEvent(e);return e; }
class Element extends EventTarget {
  constructor(){super();this.captured=new Set();}
  setPointerCapture(id){this.captured.add(id);}
  hasPointerCapture(id){return this.captured.has(id);}
  releasePointerCapture(id){this.captured.delete(id);send(this,'lostpointercapture',{pointerId:id});}
  setAttribute(){}
  focus(){}
}
function sensorFixture({api={},secure=true}={}) {
  const target=new EventTarget(), timers=new Map(), statuses=[],data=[];let serial=0;
  const sensors=new DeviceLook({target,orientationAPI:api,secure:()=>secure,schedule:(f)=>{timers.set(++serial,f);return serial;},cancel:id=>timers.delete(id)});
  return {target,sensors,statuses,data,timers,handlers:{onStatus:s=>statuses.push(s),onData:a=>data.push(a)},
    reading:(alpha=0,beta=90,gamma=0)=>send(target,'deviceorientation',{alpha,beta,gamma})};
}
function gameFixture() {
  let time=0,loop,resize;
  const maze=new Maze(), session=new GameSession(maze,{clock:()=>time}),actions=new GameActions(session),look=new LookPose();
  const ui={};for(const name of ['startButton','startTrigger','retryButton','restartButton','modeMouse','modeButtons','modeJoystick','overviewToggle','soundToggle','normalTab','xrTab','sensorButton'])ui[name]=new Element();
  Object.assign(ui,{render(){},renderClock(){},placeMarkers(){},renderSound(){},renderOverview(){},renderPresentation(mode){ui.mode=mode;},renderSensorStatus(status){ui.sensor=status;}});
  const renderer={domElement:new Element(),setAnimationLoop:fn=>loop=fn,render(){}};
  const topDown={renderer,screenWidth:1000,screenHeight:500,worldWidth:1344,placePlayer:p=>topDown.point={...p},resize(w,h){this.screenWidth=w;this.screenHeight=h;},setOverview(){},draw(){}};
  const xr=new XRView(maze,renderer,look),view=new ViewModes(topDown,xr);
  const pad=new Element(),stick=new JoystickControls({target:pad,clock:()=>time,canPlay:()=>actions.isPlaying,
    readBounds:()=>({left:0,top:0,width:100,height:100,travel:30}),onStick(){},onMove:offset=>actions.moveBy(view.mode==='xr'?relativeMovement(offset,look.heading):offset)});
  const noop=()=>({activate(){},deactivate(){},reset(){},update(){}});
  const controls=new InputModes({strategies:new Map([['mouse',noop()],['buttons',noop()],['joystick',stick]]),initialMode:'buttons'});
  const area={clientWidth:1000,clientHeight:500};
  const layout=new ResponsiveLayout({maze,view,area,board:{style:{}},viewport:()=>({width:1280,height:720,coarse:false}),
    observe:(_a,f)=>{resize=f;return{disconnect(){}};},onResize:()=>controls.reset(),onLayout(){}});
  const sf=sensorFixture(),presentation=new PresentationController({view,ui,controls,layout,look,sensors:sf.sensors});
  let pause;
  const controller=new GameController({session,actions,view,ui,controls,layout,presentation,clock:()=>time,onError(){},
    sounds:{enabled:true,toggle(){},play(){}},feedback:{connect(){},disconnect(){}},lifecycle:{connect(h){pause=h.onPause;},destroy(){}}});
  return {session,actions,look,ui,view,xr,controls,pad,stick,layout,presentation,controller,area,...sf,
    setTime:t=>time=t,tick:t=>{time=t;loop(t);},pause:()=>pause(),resize:()=>resize(),
    forward:()=>send(pad,'pointerdown',{button:0,pointerId:1,clientX:50,clientY:20}),release:()=>send(pad,'pointerup',{pointerId:1})};
}

test('orientation math: upright phone yaw and pitch map to optical camera direction',()=>{
  near(orientationAngles({alpha:0,beta:90,gamma:0}).heading,0);
  near(orientationAngles({alpha:-90,beta:90,gamma:0}).heading,Math.PI/2);
  near(orientationAngles({alpha:0,beta:120,gamma:0}).pitch,Math.PI/6);
  assert.equal(orientationAngles({alpha:null,beta:90,gamma:0}),null);
});
test('ground movement rotates forward and strafe without changing vector length',()=>{
  const north=relativeMovement({x:0,y:-6},0);near(north.x,0);near(north.y,-6);
  const east=relativeMovement({x:0,y:-6},Math.PI/2);near(east.x,6);near(east.y,0);
  const right=relativeMovement({x:6,y:0},Math.PI/2);near(right.x,0);near(right.y,6);
  for(const heading of [0,.5,2,Math.PI])near(Math.hypot(...Object.values(relativeMovement({x:3,y:-4},heading))),5);
});
test('look calibration preserves entry direction and bounds tilt; pitch never enters movement',()=>{
  const look=new LookPose({heading:1});look.update({heading:2,pitch:.6});near(look.heading,1);near(look.pitch,0);
  look.update({heading:2.5,pitch:1});near(look.heading,1.5);near(look.pitch,.4);
  const offset=relativeMovement({x:0,y:-6},look.heading);look.update({heading:2.5,pitch:8});
  assert.ok(look.pitch<=Math.PI*.42);assert.deepEqual(relativeMovement({x:0,y:-6},look.heading),offset);
  look.rebase();look.update({heading:-2,pitch:-1});near(look.heading,1.5);
});
for(const state of ['ready','playing','failed','won'])test(`normal -> XR -> normal preserves ${state} attempt, position, state object and time origin`,async()=>{
  const f=gameFixture();
  if(state!=='ready'){f.actions.start();f.actions.moveBy({x:0,y:4});}
  f.setTime(1200);
  if(state==='failed')f.actions.fail('wall');
  if(state==='won'){const {WonState}=await import('../src/states.js');f.session.transitionTo(new WonState(),'win');}
  const saved={position:{...f.session.position},state:f.session.currentState,attempt:f.session.attempt,started:f.session.startedAt,elapsed:f.session.elapsed};let changes=0;f.session.subscribe(()=>changes++);
  await f.presentation.select('xr');assert.equal(f.controls.mode,'joystick');assert.equal(f.view.mode,'xr');
  f.presentation.select('normal');assert.equal(f.controls.mode,'buttons');assert.equal(f.view.mode,'normal');
  assert.deepEqual(f.session.position,saved.position);assert.equal(f.session.currentState,saved.state);assert.equal(f.session.attempt,saved.attempt);
  assert.equal(f.session.startedAt,saved.started);assert.equal(f.session.elapsed,saved.elapsed);assert.equal(changes,0);
  f.controller.destroy();
});
test('turning and tilting a phone with released joystick changes only camera orientation',async()=>{
  const f=gameFixture();f.actions.start();await f.presentation.select('xr');f.reading();
  const position={...f.session.position},camera=f.xr.camera.position.clone(),started=f.session.startedAt;
  f.reading(-90,120,0);f.tick(100);f.reading(-180,70,0);f.tick(200);
  assert.deepEqual(f.session.position,position);assert.ok(f.xr.camera.position.equals(camera));
  assert.equal(f.session.state,'playing');assert.equal(f.session.startedAt,started);assert.equal(f.session.elapsed,200);
  assert.notEqual(f.xr.camera.rotation.y,0);assert.notEqual(f.xr.camera.rotation.x,0);f.controller.destroy();
});
test('forward joystick after a 90 degree sensor turn moves along the NEW gaze, on the ground',async()=>{
  const f=gameFixture();f.look.heading=Math.PI/2;f.actions.start();await f.presentation.select('xr');
  f.reading(0,90,0);f.reading(-90,120,0);near(f.look.heading,Math.PI);
  const before={...f.session.position};f.forward();f.tick(50);near(f.session.position.x,before.x);near(f.session.position.y,before.y+6);
  near(f.xr.camera.position.y,16);near(f.xr.camera.position.x,f.session.position.x);near(f.xr.camera.position.z,f.session.position.y);
  f.release();const stopped={...f.session.position};f.reading(20,50,0);f.tick(1000);assert.deepEqual(f.session.position,stopped);f.controller.destroy();
});
test('XR joystick hits the shared wall, emits one failure and clears held movement',async()=>{
  const f=gameFixture();f.look.heading=-Math.PI/2;let failures=0;f.session.on('fail',()=>failures++);
  f.actions.start();await f.presentation.select('xr');f.forward();for(const t of [50,100,150,200])f.tick(t);
  assert.equal(f.session.state,'failed');assert.equal(f.session.reason,'wall');assert.equal(failures,1);assert.equal(f.stick.pointerId,null);
  const stopped={...f.session.position};f.tick(3000);assert.deepEqual(f.session.position,stopped);f.controller.destroy();
});
test('XR forward movement through the real level reaches the shared finish',async()=>{
  const f=gameFixture(),maze=f.session.maze;
  const start=[Math.floor(maze.start.x/32),Math.floor(maze.start.y/32)],goal=[maze.finishZone.x/32,maze.finishZone.y/32];
  const queue=[start],parents=new Map([[start.join(','),null]]);
  for(let i=0;i<queue.length;i++)for(const [dx,dy]of [[1,0],[-1,0],[0,1],[0,-1]]){
    const [x,y]=queue[i],next=[x+dx,y+dy],key=next.join(',');if(maze.grid[next[1]]?.[next[0]]==='.'&&!parents.has(key)){parents.set(key,queue[i]);queue.push(next);}
  }
  const route=[];for(let p=goal;p;p=parents.get(p.join(',')))route.push(p);route.reverse();
  f.actions.start();await f.presentation.select('xr');let now=0;
  for(let i=1;i<route.length;i++){
    f.look.heading=Math.atan2(route[i][0]-route[i-1][0],-(route[i][1]-route[i-1][1]));
    f.forward();for(let frame=0;frame<8;frame++)f.tick(now+=1000/30);f.release();
  }
  assert.equal(f.session.state,'won');assert.ok(maze.atFinish(f.session.position));f.controller.destroy();
});
test('view tabs switch by keyboard while preserving the game session',()=>{
  const f=gameFixture();f.actions.start();send(f.ui.normalTab,'keydown',{key:'End'});assert.equal(f.view.mode,'xr');
  send(f.ui.xrTab,'keydown',{key:'Home'});assert.equal(f.view.mode,'normal');assert.equal(f.session.state,'playing');assert.equal(f.session.attempt,1);f.controller.destroy();
});
test('switching while joystick is held resets input but does not stop or restart the attempt',async()=>{
  const f=gameFixture();f.actions.start();await f.presentation.select('xr');f.forward();f.tick(50);
  const position={...f.session.position};f.presentation.select('normal');f.tick(1000);
  assert.deepEqual(f.session.position,position);assert.equal(f.session.state,'playing');assert.equal(f.session.attempt,1);assert.equal(f.session.elapsed,1000);
  await f.presentation.select('xr');f.tick(1100);assert.deepEqual(f.session.position,position);f.controller.destroy();
});
test('resize, focus loss and permission UI stop input without changing attempt state',async()=>{
  const f=gameFixture();f.actions.start();await f.presentation.select('xr');f.forward();f.tick(50);
  const position={...f.session.position};f.area.clientWidth=700;f.resize();f.pause();f.tick(1000);
  assert.deepEqual(f.session.position,position);assert.equal(f.session.state,'playing');assert.equal(f.session.attempt,1);assert.equal(f.session.elapsed,1000);f.controller.destroy();
});
test('persistent HUD restart works while playing and keeps the selected XR view',async()=>{
  const f=gameFixture();f.actions.start();await f.presentation.select('xr');f.forward();f.tick(50);send(f.ui.restartButton,'click');
  assert.equal(f.session.state,'ready');assert.equal(f.session.attempt,2);assert.equal(f.session.elapsed,0);assert.deepEqual(f.session.position,f.session.maze.start);
  assert.equal(f.view.mode,'xr');assert.equal(f.stick.pointerId,null);f.controller.destroy();
});
test('sensor adapter reports insecure origin, unsupported API, denied permission and missing data',async()=>{
  for(const [options,status]of [[{secure:false},'insecure'],[{api:null},'unsupported'],[{api:{requestPermission:()=>Promise.resolve('denied')}},'denied']]) {
    const f=sensorFixture(options);await f.sensors.start(f.handlers);assert.equal(f.statuses.at(-1),status);assert.equal(f.data.length,0);f.sensors.stop();
  }
  const f=sensorFixture();await f.sensors.start(f.handlers);f.reading(null,null,null);assert.equal(f.data.length,0);
  [...f.timers.values()].at(-1)();assert.equal(f.statuses.at(-1),'no-data');f.reading();assert.equal(f.statuses.at(-1),'ready');f.sensors.stop();
});
test('permission is requested synchronously from activation; leaving XR cancels late resolution',async()=>{
  let grant,requested=0;const f=sensorFixture({api:{requestPermission(){requested++;return new Promise(resolve=>grant=resolve);}}});
  const pending=f.sensors.start(f.handlers);assert.equal(requested,1);f.sensors.stop();grant('granted');await pending;f.reading();
  assert.equal(f.data.length,0);assert.equal(f.timers.size,0);
});
test('denied or absent sensors keep normal tab functional and preserve the attempt',async()=>{
  const f=gameFixture();f.sensors.secure=()=>false;f.actions.start();f.setTime(550);await f.presentation.select('xr');
  assert.equal(f.ui.sensor,'insecure');send(f.ui.normalTab,'click');assert.equal(f.view.mode,'normal');assert.equal(f.session.state,'playing');assert.equal(f.session.elapsed,550);f.controller.destroy();
});
