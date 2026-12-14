const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const context = vm.createContext({ console, performance, document: { hidden: false }, window: {} });
vm.runInContext(fs.readFileSync('js/core/FaceTracker.js', 'utf8') + '\nglobalThis.FaceTracker = FaceTracker;', context);
const { FaceTracker } = context;
function landmarks() {
  const points = Array.from({length:468}, () => ({x:320,y:240,z:0}));
  points[33] = {x:240,y:200,z:0}; points[133] = {x:280,y:200,z:0};
  points[263] = {x:400,y:200,z:0}; points[362] = {x:360,y:200,z:0};
  points[10] = {x:320,y:100,z:0}; points[152] = {x:320,y:400,z:0};
  return points;
}
const close = (actual,expected,tolerance=1e-6) => assert.ok(Math.abs(actual-expected)<tolerance, `${actual} != ${expected}`);
test('eye alignment uses the same square crop and mirror as Camera.draw', () => {
  const points=landmarks();points.forEach(p=>p.x+=30);
  const pose=FaceTracker.poseFromLandmarks(points,640,480,false);
  close(pose.x,270);close(pose.y,200);close(pose.width,276);
  const mirrored=FaceTracker.poseFromLandmarks(points,640,480,true);
  close(mirrored.x,480-pose.x);close(mirrored.width,pose.width);
  assert.equal(FaceTracker.poseFromLandmarks([],640,480,false),null);
});
test('head yaw, pitch and roll produce an orthonormal orientation, mirrored correctly',()=>{
  const points=landmarks();
  const yaw=.5,pitch=.2,roll=.3;
  for(const point of points){
    let [x,y,z]=[point.x-320,point.y-240,point.z];
    [x,z]=[x*Math.cos(yaw)+z*Math.sin(yaw),-x*Math.sin(yaw)+z*Math.cos(yaw)];
    [y,z]=[y*Math.cos(pitch)-z*Math.sin(pitch),y*Math.sin(pitch)+z*Math.cos(pitch)];
    [x,y]=[x*Math.cos(roll)-y*Math.sin(roll),x*Math.sin(roll)+y*Math.cos(roll)];
    Object.assign(point,{x:x+320,y:y+240,z});
  }
  const pose=FaceTracker.poseFromLandmarks(points,640,480,false);
  assert.ok(pose);assert.ok(Math.abs(pose.right[2])>.3);assert.ok(Math.abs(pose.down[2])>.1);assert.ok(Math.abs(pose.right[1])>.1);
  close(Math.hypot(...pose.right),1);close(Math.hypot(...pose.down),1);close(Math.hypot(...pose.front),1);
  close(pose.right.reduce((sum,n,i)=>sum+n*pose.down[i],0),0);
  const mirror=FaceTracker.poseFromLandmarks(points,640,480,true);
  close(mirror.right[2],-pose.right[2]);close(mirror.right[1],-pose.right[1]);
});
test('an in-flight result from a disconnected or switched camera is ignored',async()=>{
  const tracker=new FaceTracker();let complete;
  tracker.model={detect:()=>new Promise(resolve=>{complete=resolve;})};
  const video={videoWidth:640,videoHeight:480};
  tracker.tick({on:true,video,mirror:false},true);
  assert.equal(video.width,640);assert.equal(video.height,480);
  tracker.reset();complete([{keypoints:landmarks()}]);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(tracker.pose,null);assert.equal(tracker.inFlight,false);
});
test('face loss clears the pose and disabling tracking clears the video source',async()=>{
  const tracker=new FaceTracker();const video={videoWidth:640,videoHeight:480};
  tracker.model={detect:async()=>[]};tracker.reset(video,false);
  tracker.pose=FaceTracker.poseFromLandmarks(landmarks(),640,480,false);
  tracker.tick({on:true,video,mirror:false},true);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(tracker.pose,null);assert.equal(tracker.status,'searching');
  tracker.tick({on:true,video,mirror:false},false);
  assert.equal(tracker.video,null);assert.equal(tracker.status,'idle');
});

test('export preparation waits for a fresh face result before the first GIF frame',async()=>{
  const tracker=new FaceTracker();const video={videoWidth:640,videoHeight:480};
  tracker.model={detect:async()=>[{keypoints:landmarks()}]};
  await tracker.prepare({on:true,video,mirror:true});
  assert.equal(tracker.status,'tracking');assert.ok(tracker.pose);assert.equal(tracker.inFlight,false);
  close(tracker.pose.x,240);close(tracker.pose.y,200);
});

test('starts another inference immediately and applies the latest pose without smoothing',async()=>{
  const tracker=new FaceTracker();const video={videoWidth:640,videoHeight:480};let calls=0;
  tracker.model={detect:async()=>{calls++;const points=landmarks();if(calls===2)points.forEach(p=>p.x+=40);return [{keypoints:points}];}};
  tracker.tick({on:true,video,mirror:false},true);
  await new Promise(resolve=>setImmediate(resolve));
  close(tracker.pose.x,240);
  tracker.tick({on:true,video,mirror:false},true);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls,2);close(tracker.pose.x,280);
});
test('pose에 이마·턱·양 볼로 잰 얼굴 윤곽이 담긴다',()=>{
  const points=Array.from({length:468},()=>({x:320,y:240,z:0}));
  const set=(i,x,y)=>{points[i]={x,y,z:0};};
  set(33,260,220);set(133,300,220);set(263,380,220);set(362,340,220);
  set(10,320,120);set(152,320,400);set(234,220,240);set(454,420,240);
  const pose=FaceTracker.poseFromLandmarks(points,640,480,false);
  assert.ok(pose.face);
  assert.ok(pose.face.top<0&&pose.face.bottom>0,'이마는 눈 위, 턱은 눈 아래');
  assert.ok(pose.face.left<0&&pose.face.right>0);
  assert.ok(Math.abs((pose.face.bottom-pose.face.top)/(pose.face.right-pose.face.left)-280/200)<.01);
});

test('여러 명이면 최대 4명까지 왼쪽부터 찾고, pose는 가장 왼쪽 사람이다',async()=>{
  const shifted=dx=>landmarks().map(p=>({...p,x:p.x+dx}));
  const tracker=new FaceTracker();const video={videoWidth:640,videoHeight:480};
  // 일부러 오른쪽 사람부터, 5명을 넘긴다.
  tracker.model={detect:async()=>[150,-150,0,100,-100].map(dx=>({keypoints:shifted(dx*.4)}))};
  tracker.tick({on:true,video,mirror:false},true);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(tracker.poses.length,4);
  const xs=tracker.poses.map(p=>p.x);
  assert.deepEqual([...xs].sort((a,b)=>a-b),xs);
  assert.equal(tracker.pose,tracker.poses[0]);
});
test('pose를 직접 넣거나 얼굴을 놓치면 poses도 따라간다',()=>{
  const tracker=new FaceTracker();
  assert.deepEqual([...tracker.poses],[]);
  tracker.pose=FaceTracker.poseFromLandmarks(landmarks(),640,480,false);
  assert.equal(tracker.poses.length,1);assert.equal(tracker.poses[0],tracker.pose);
  tracker.reset();assert.equal(tracker.poses.length,0);
});
