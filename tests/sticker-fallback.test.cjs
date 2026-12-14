const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
function setup(){
  const context=vm.createContext({console,window:{location:{protocol:'file:'}},performance});
  vm.runInContext(`class ImageSticker {constructor(image){this.image=image;this.width=140;this.height=40;}draw(){this.fixedDraws=(this.fixedDraws||0)+1;}getBounds(){return {x:240,y:190,width:140,height:40};}}`,context);
  vm.runInContext(fs.readFileSync('js/core/FaceTracker.js','utf8')+'\nglobalThis.FaceTracker=FaceTracker;',context);
  vm.runInContext(fs.readFileSync('js/core/ModelSticker.js','utf8')+'\nglobalThis.FaceGlassesSticker=FaceGlassesSticker;globalThis.GlassesRenderer=GlassesRenderer;',context);
  return context;
}
test('file execution reports the actionable local app address without loading ml5',async()=>{
  const {FaceTracker}=setup();const tracker=new FaceTracker();
  assert.equal(await tracker.load(),null);assert.equal(tracker.status,'error');
  assert.match(tracker.error,/ファイル|파일/);assert.match(tracker.error,/tools\/run_local\.py/);
});
test('selected sunglasses remain visible while tracking starts or fails',()=>{
  const {FaceGlassesSticker}=setup();
  for(const status of ['idle','loading','error']){
    const manager={followFace:true,faceTracker:{status,pose:null}};
    const sticker=new FaceGlassesSticker({},manager);sticker.draw({});assert.equal(sticker.fixedDraws,1,status);
  }
});
test('normal loss of a tracked face hides the glasses instead of drawing a floating pair',()=>{
  const {FaceGlassesSticker}=setup();const sticker=new FaceGlassesSticker({},{followFace:true,faceTracker:{status:'searching',pose:null}});
  sticker.draw({});assert.equal(sticker.fixedDraws,undefined);
});
test('file execution skips the unsupported 3D fetch path',async()=>{
  const {GlassesRenderer}=setup();const renderer=new GlassesRenderer({},()=>{});
  await renderer.load();assert.equal(renderer.ready,false);assert.equal(renderer.failed,true);
});
test('every face-tracking AR sticker ships its model, texture and thumbnail',()=>{
  const context=vm.createContext({});
  vm.runInContext(fs.readFileSync('js/core/StickerLibrary.js','utf8')+'\nglobalThis.LIB=STICKER_LIBRARY;',context);
  const ar=context.LIB.filter(item=>item.faceTracking);
  assert.ok(ar.length>=2);
  for(const item of ar){
    assert.ok(fs.existsSync(item.image),item.image);
    if(!item.model) continue;
    for(const file of [item.model.obj,item.model.texture]) assert.ok(fs.existsSync(file),file);
    assert.doesNotMatch(fs.readFileSync(item.model.obj,'utf8'),/^mtllib/m,'p5 should not fetch a missing .mtl');
  }
});
test('each AR model gets its own renderer size and paths',()=>{
  const {GlassesRenderer}=setup();
  const mask=new GlassesRenderer({},()=>{},{obj:'a.obj',texture:'a.jpg',size:720});
  assert.equal(mask.size,720);assert.equal(mask.model.obj,'a.obj');
  assert.equal(new GlassesRenderer({},()=>{}).size,480);
});
test('AR 스티커는 찾은 얼굴마다 하나씩 그린다',()=>{
  const {FaceGlassesSticker}=setup();
  const pose=x=>({x,y:200,width:100,right:[1,0,0],down:[0,1,0],front:[0,0,1]});
  const poses=[pose(100),pose(240),pose(380)];
  const manager={followFace:true,faceTracker:{status:'tracking',pose:poses[0],poses}};
  const sticker=new FaceGlassesSticker({},manager);const drawn=[];
  sticker.drawOn=(p,item)=>drawn.push(item.x);sticker.draw({});
  assert.deepEqual(drawn,[100,240,380]);
});
