import test from 'node:test';
import assert from 'node:assert/strict';



const { Maze, CELL, sweepCircleRect } = await import('../src/maze.js');
const { GameSession } = await import('../src/session.js');
const { GameActions } = await import('../src/game-actions.js');
const { StepInput, DIRECTIONS, KEY_DIRECTIONS } = await import('../src/step-input.js');
const { GameView } = await import('../src/view.js');
const maze = new Maze();
const start=[Math.floor(maze.start.x/CELL),Math.floor(maze.start.y/CELL)];
const goal=[maze.finishZone.x/CELL,maze.finishZone.y/CELL];
const queue=[start],parents=new Map([[start.join(','),null]]);
for(let i=0;i<queue.length;i++) for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
  const [x,y]=queue[i],next=[x+dx,y+dy],key=next.join(',');
  if(maze.grid[next[1]]?.[next[0]]==='.'&&!parents.has(key)){parents.set(key,queue[i]);queue.push(next);}
}
assert.ok(parents.has(goal.join(',')),'finish must be reachable');
const cells=[];for(let p=goal;p;p=parents.get(p.join(',')))cells.push(p);cells.reverse();
const route=cells.map(([x,y])=>({x:(x+.5)*CELL,y:(y+.5)*CELL}));
const directions=cells.slice(1).map(([x,y],i)=>Object.keys(DIRECTIONS).find(d=>DIRECTIONS[d].x===x-cells[i][0]&&DIRECTIONS[d].y===y-cells[i][1]));


test('edited map normalizes lengths with walls and has free endpoints',()=>{
  assert.equal(maze.columns,42);assert.ok(maze.grid.every(r=>r.length===42));
  assert.equal(maze.sweep(maze.start,maze.start),null);
  assert.ok(maze.atFinish(route.at(-1)));
});
for(const [name,from,to] of [
  ['horizontal crossing',{x:0,y:15},{x:30,y:15}],
  ['vertical crossing',{x:15,y:0},{x:15,y:30}],
  ['fast crossing',{x:-10000,y:15},{x:10000,y:15}],
  ['rounded corner',{x:0,y:0},{x:15,y:15}],
]) test(name,()=>assert.notEqual(sweepCircleRect(from,to,2,{x:10,y:10,width:10,height:10}),null));
test('safe circle path remains free',()=>assert.equal(sweepCircleRect({x:0,y:0},{x:30,y:0},2,{x:10,y:10,width:10,height:10}),null));
test('mouse route reaches victory and retry freezes/resets time',()=>{
  let time=0;const session=new GameSession(maze,{clock:()=>time});
  session.start(maze.start);for(const point of route.slice(1)){time+=160;session.move(point);}
  assert.equal(session.state,'won');const elapsed=session.elapsed;time+=10000;
  assert.equal(session.elapsed,elapsed);session.retry();assert.equal(session.attempt,2);assert.equal(session.elapsed,0);assert.deepEqual(session.position,maze.start);
});
test('one press is one step, no native key-repeat duplication',()=>{
  const input=new StepInput();assert.deepEqual(input.press('KeyW','up',0),{x:0,y:-1});
  assert.equal(input.press('KeyW','up',10),null);assert.equal(input.update(299),null);
  assert.deepEqual(input.update(300),{x:0,y:-1});assert.equal(input.update(459),null);
  assert.deepEqual(input.update(460),{x:0,y:-1});
});
test('release, cancellation and reset prevent stuck movement',()=>{
  const input=new StepInput();input.press('pointer:7','right',0);input.release('pointer:7',200);
  assert.equal(input.update(1000),null);input.press('KeyS','down',1100);input.reset();assert.equal(input.update(5000),null);
});
test('two fingers use the latest direction and resume without a jump',()=>{
  const input=new StepInput();input.press('pointer:1','left',0);input.press('pointer:2','up',50);
  assert.deepEqual(input.update(350),DIRECTIONS.up);input.release('pointer:2',400);
  assert.equal(input.update(699),null);assert.deepEqual(input.update(700),DIRECTIONS.left);
});
test('release of an inactive finger does not postpone the active command',()=>{
  const input=new StepInput();input.press('pointer:1','left',0);input.press('pointer:2','up',10);input.release('pointer:1',100);
  assert.deepEqual(input.update(310),DIRECTIONS.up);
});
test('long frame delay emits one step instead of tunneling through the route',()=>{
  const input=new StepInput();input.press('KeyD','right',0);assert.deepEqual(input.update(30000),DIRECTIONS.right);assert.equal(input.update(30001),null);
});
test('invalid directions are ignored',()=>assert.equal(new StepInput().press('a','diagonal',0),null));
for(const source of ['keyboard','pointer']) test(source+' commands reach the same finish through GameActions',()=>{
  const session=new GameSession(maze);session.start(maze.start);
  const control=new GameActions(session);
  const input=new StepInput();let time=0;
  for(const name of directions){
    const id=source==='keyboard'?Object.keys(KEY_DIRECTIONS).find(k=>KEY_DIRECTIONS[k]===name):'pointer:1';
    control.step(input.press(id,name,time));input.release(id,time+40);time+=100;
  }
  assert.equal(session.state,'won');assert.deepEqual(session.position,route.at(-1));
});
test('step into a neighboring wall ends the attempt and emits once',()=>{
  const session=new GameSession(maze);let failures=0;session.on('fail',()=>failures++);session.start(maze.start);
  const control=new GameActions(session);
  const direction=Object.values(DIRECTIONS).find(d=>maze.sweep(maze.start,{x:maze.start.x+d.x*CELL,y:maze.start.y+d.y*CELL}));
  assert.ok(direction);control.step(direction);control.step(direction);assert.equal(session.state,'failed');assert.equal(failures,1);
});
test('step commands are ignored before start and after failure',()=>{
  const session=new GameSession(maze);const control=new GameActions(session);
  control.step(DIRECTIONS.right);assert.deepEqual(session.position,maze.start);session.start(maze.start);session.fail('blur');control.step(DIRECTIONS.right);assert.deepEqual(session.position,maze.start);
});
test('invalid step vectors cannot make a partial or diagonal move',()=>{
  const session=new GameSession(maze),actions=new GameActions(session);actions.start();
  for(const direction of [{x:.5,y:.5},{x:2,y:0},{x:0,y:0},{x:NaN,y:1},{x:Infinity,y:0}])actions.step(direction);
  assert.deepEqual(session.position,maze.start);assert.equal(session.state,'playing');
});
test('continuous joystick offsets follow the safe route through the shared model',()=>{
  const session=new GameSession(maze),actions=new GameActions(session);actions.start();
  for(let i=1;i<route.length;i++)for(let n=0;n<8;n++)actions.moveBy({x:(route[i].x-route[i-1].x)/8,y:(route[i].y-route[i-1].y)/8});
  assert.equal(session.state,'won');assert.ok(maze.atFinish(session.position));
});
test('relative movement ignores invalid or inactive input and still fails against walls',()=>{
  const session=new GameSession(maze),actions=new GameActions(session);actions.moveBy({x:1,y:0});assert.deepEqual(session.position,maze.start);
  actions.start();for(const offset of [null,{x:NaN,y:0},{x:0,y:Infinity}])actions.moveBy(offset);
  assert.deepEqual(session.position,maze.start);actions.moveBy({x:-CELL*3,y:0});assert.equal(session.state,'failed');
  const stopped={...session.position};actions.moveBy({x:1,y:0});assert.deepEqual(session.position,stopped);
});
function camera(width,height,compact,overview,position=maze.start){
  const v=Object.assign(Object.create(GameView.prototype),{maze,screenWidth:width,screenHeight:height,compact,overview,position,camera:{position:{},updateProjectionMatrix(){}}});
  v.frameCamera();v.renderer={domElement:{getBoundingClientRect:()=>({left:11,top:21,width,height})}};return v;
}
for(const [width,height,compact,overview] of [[1000,452,false,false],[366,330,true,false],[640,180,true,false],[366,330,true,true]]){
  test(`camera round-trip ${width}x${height} detail=${compact&&!overview}`,()=>{
    const v=camera(width,height,compact,overview);for(const point of [maze.start,route.at(-1)]){
      const p=v.toScreen(point),q=v.toWorld(p.x+11,p.y+21);assert.ok(Math.abs(q.x-point.x)<1e-8);assert.ok(Math.abs(q.y-point.y)<1e-8);
    }
    assert.ok(Number.isFinite(v.worldWidth)&&v.worldWidth>0);if(compact&&!overview)assert.equal(v.worldWidth,CELL*15);
  });
}
test('camera follows player and overview includes the whole board',()=>{
  const v=camera(366,330,true,false,route.at(-1));const p=v.toScreen(route.at(-1));assert.ok(p.x>0&&p.x<366&&p.y>0&&p.y<330);
  v.setOverview(true);for(const point of [{x:0,y:0},{x:maze.width,y:maze.height}]){const q=v.toScreen(point);assert.ok(q.x>=-.001&&q.y>=-.001&&q.x<=366.001&&q.y<=330.001);}
});
console.log('Route steps:',directions.length);
