const $ = selector => document.querySelector(selector);
const emoji = EmojiManager.getInstance();
const { camera, effect, caption, recorder } = emoji;
const EFFECTS = [['original','오리지널'],['retro','레트로'],['dream','드림'],['mono','모노'],['dots','하프톤'],['ascii','아스키'],['pixel','픽셀']];
const ANIMATIONS = [['none','없음'],['pop','팝업!'],['float','둥실'],['shake','갸우뚱'],['spin','빙글']];
const COLORS = ['#d9ff57','#ffffff','#ff9ac6','#8ed9ff','#ffb45d'];
const PHRASES = [ ['아이찡입니다~','어쩌라고~','오늘도 버텼다','ㅋㅋㅋㅋㅋ','진짜요?'], ['일단 커피부터','내가 해냄 ✨','퇴근시켜줘','ㅇㅋ 접수','아무튼 귀여움'], ['잠시만요?!','대박이다','오늘 폼 미쳤다','그럴 수 있지','지금 가는 중'] ];
const FONTS = [ ['Arial, sans-serif','기본 고딕'], ['"Apple SD Gothic Neo", "Malgun Gothic", sans-serif','시스템 고딕'], ['"Arial Black", Impact, sans-serif','두꺼운 영문'], ['"Times New Roman", "Batang", serif','클래식 명조'], ['Georgia, "Nanum Myeongjo", serif','조지아 명조'], ['"Courier New", monospace','타자기'], ['"Comic Sans MS", cursive','손글씨 영문'] ];
let phrasePage = 0;
let customFontId = 0;
let loadingSticker = false;

function show(selector, visible) { $(selector).hidden = !visible; }
function option(container, value, label, action) {
  const b = document.createElement('button'); b.type = 'button'; b.dataset.value = value; b.textContent = label;
  b.onclick = () => { action(value); render(); }; $(container).append(b); return b;
}
function mark(container, value) {
  for (const b of document.querySelectorAll(`${container} button`)) {
    const selected = b.dataset.value === String(value);
    b.classList.toggle('active', selected); b.setAttribute('aria-pressed', selected);
  }
}
function refreshCanvas() { emoji.drawComposition(); render(); }
function locked() { return recorder.busy || recorder.phase === 'done'; }
function setMode(mode) {
  if (locked() || camera.busy) return;
  emoji.mode = mode; emoji.motionPreview = false;
  document.body.classList.toggle('focus-mode', mode === 'shoot');
  emoji.draw(emoji.p); render();
}
function setColor(value) { caption.color = value; effect.color = value; refreshCanvas(); }
function renderPresets() {
  $('#presets').replaceChildren();
  for (const text of PHRASES[phrasePage]) option('#presets',text,text,value=>{ caption.text=value; emoji.editor?.select(caption); refreshCanvas(); });
}
for (const seconds of [1,2,3,5]) option('#durations',seconds,`${seconds}초`,value=>{recorder.duration=Number(value);});
for (const [value,label] of EFFECTS) option('#effects',value,label,value=>{effect.type=value;emoji.draw(emoji.p);});
for (const [value,label] of ANIMATIONS) option('#animations',value,label,value=>{emoji.animation=value;});
for (const color of COLORS) { const b=option('#colors',color,'',setColor);b.style.background=color;b.title=color;b.setAttribute('aria-label',`글자 색상 ${color}`); }
for (const [value,label] of FONTS) $('#font-family').add(new Option(label,value));
renderPresets();
for (const symbol of ['😀','😂','😍','😎','🔥','❤️','✨','👍']) option('#emoji-stickers',symbol,symbol,value=>{
  const sticker=new Caption(value,true);sticker.x=sticker.y=240;emoji.stickers.push(sticker);emoji.editor?.select(sticker);refreshCanvas();
});
for (const [index,asset] of STICKER_LIBRARY.entries()) {
  const b=document.createElement('button');b.type='button';b.className='gallery-sticker';
  const img=document.createElement('img');
  if(asset.faceTracking){
    img.alt='선글라스 불러오는 중';
    getLibraryStickerImage(index).then(image=>{img.src=image.src;img.alt='';}).catch(()=>{img.alt='선글라스 · 눌러서 다시 시도';});
  }else {img.src=`data:image/svg+xml;charset=utf-8,${encodeURIComponent(asset.svg)}`;img.alt='';}
  const label=document.createElement('span');label.textContent=asset.name;b.append(img,label);
  b.onclick=()=>addLibrarySticker(index);$('#custom-stickers').append(b);
}
async function addLibrarySticker(index) {
  if (locked() || loadingSticker) return;
  loadingSticker=true;
  try { const sticker=await makeLibrarySticker(index); if (locked()) return; emoji.stickers.push(sticker);emoji.editor?.select(sticker);
    const thumbnail=$('#custom-stickers').children[index]?.querySelector('img');
    if(thumbnail){thumbnail.src=sticker.image.src;thumbnail.alt='';}
    emoji.setError('');refreshCanvas(); }
  catch(error){console.error('스티커 추가 실패:',error);emoji.setError(error.message||'스티커를 불러오지 못했어요. 다시 시도해 주세요.');}
  finally {loadingSticker=false;}
}

$('#enter-shoot').onclick=async()=>{
  if(locked()||camera.busy)return;
  if(!camera.on||camera.sourceType!=='camera')await emoji.startCamera();
  if(camera.on&&camera.sourceType==='camera')setMode('shoot');
};
$('#shoot-done').onclick=()=>setMode('edit');
$('#camera-on').onclick=()=>emoji.startCamera();
$('#switch-camera').onclick=()=>emoji.startCamera(camera.facingMode==='user'?'environment':'user');
$('#camera-off').onclick=()=>emoji.stopCamera();
$('#mirror').onclick=()=>{camera.mirror=!camera.mirror;emoji.draw(emoji.p);render();};
$('#shutter').onclick=()=>emoji.capture();
$('#cancel').onclick=()=>recorder.cancel();
$('#retake').onclick=()=>{ recorder.reset();setMode('edit'); };
$('#upload-video').onclick=()=>$('#video-file').click();
$('#video-file').onchange=async event=>{
  const file=event.target.files[0];event.target.value='';if(!file||locked())return;
  if(file.size>100*1024*1024){emoji.setError('100MB 이하의 영상을 선택해 주세요.');return;}
  emoji.setError('');
  const loading=camera.loadFile(file);render();
  try {await loading;setMode('edit');if(Number.isFinite(camera.video.duration)) recorder.duration=Math.max(1,Math.min(5,Math.round(camera.video.duration)));}
  catch(error){emoji.setError(error.message);}finally{render();}
};
$('#caption').oninput=event=>{caption.text=event.target.value.split('\n').slice(0,2).join('\n');emoji.editor?.select(caption);refreshCanvas();};
$('#recommend').onclick=()=>{phrasePage=(phrasePage+1)%PHRASES.length;renderPresets();render();};
$('#font-family').onchange=event=>{caption.fontFamily=event.target.value;refreshCanvas();};
$('#upload-font').onclick=()=>$('#font-file').click();
$('#font-file').onchange=async event=>{
  const file=event.target.files[0];event.target.value='';if(!file||locked())return;
  if(file.size>10*1024*1024){emoji.setError('10MB 이하의 폰트 파일을 선택해 주세요.');return;}
  $('#font-status').textContent='폰트 불러오는 중…';
  try {
    const name=`LocalReactionFont${++customFontId}`;
    const font=await new FontFace(name,await file.arrayBuffer()).load();
    document.fonts.add(font);$('#font-family').add(new Option(file.name,name));
    if(!locked()){caption.fontFamily=name;$('#font-family').value=name;refreshCanvas();}
    $('#font-status').textContent=`${file.name} 적용 가능 · 이 브라우저에서만 사용돼요.`;
  }catch{ $('#font-status').textContent='폰트를 열지 못했어요. TTF, OTF, WOFF 파일을 확인해 주세요.'; }
};
for(const position of ['top','bottom']) $(`#pos-${position}`).onclick=()=>{caption.position=position;caption.x=caption.y=null;emoji.editor?.select(caption);refreshCanvas();};
$('#select-caption').onclick=()=>emoji.editor?.select(caption);
$('#delete-element').onclick=()=>{emoji.editor?.remove();refreshCanvas();};
$('#send-backward').onclick=()=>emoji.editor?.reorder(-1);
$('#bring-forward').onclick=()=>emoji.editor?.reorder(1);
$('#custom-color').oninput=event=>setColor(event.target.value);
$('#gradient').onchange=event=>{caption.gradient=event.target.checked;refreshCanvas();};
$('#gradient-end').oninput=event=>{caption.gradientEnd=event.target.value;refreshCanvas();};
$('#gradient-direction').onchange=event=>{caption.gradientDirection=event.target.value;refreshCanvas();};
$('#intensity').oninput=event=>{effect.intensity=Number(event.target.value);emoji.draw(emoji.p);render();};
$('#fade').onchange=event=>{emoji.fade=event.target.value;refreshCanvas();};
$('#preview-motion').onclick=()=>{emoji.motionPreview=!emoji.motionPreview;emoji.previewStarted=performance.now();refreshCanvas();};
$('#upload-image').onclick=()=>$('#image-file').click();
$('#image-file').onchange=async event=>{
  const files=[...event.target.files];event.target.value='';
  for(const file of files){
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>10*1024*1024){emoji.setError('10MB 이하의 PNG, JPG, WebP 이미지를 선택해 주세요.');continue;}
    const url=URL.createObjectURL(file);
    try {const image=new Image();image.src=url;await image.decode();if(locked())break;const sticker=new ImageSticker(image);emoji.stickers.push(sticker);emoji.editor?.select(sticker);refreshCanvas();}
    catch {emoji.setError('이미지를 열지 못했어요. 다른 파일을 선택해 주세요.');}finally{URL.revokeObjectURL(url);}
  }
};
$('#face-follow').onchange=event=>{emoji.followFace=event.target.checked;emoji.faceTracker.reset();refreshCanvas();};
$('#face-retry').onclick=()=>{emoji.faceTracker.retry();refreshCanvas();};
$('#sticker-example').onclick=async()=>{
  if(locked())return;
  const glasses=await makeLibrarySticker(0);const sparkles=await makeLibrarySticker(3);
  if(locked())return;
  glasses.y=190;sparkles.x=370;sparkles.y=110;sparkles.scale=.65;
  emoji.stickers.push(glasses,sparkles);caption.text='오늘 폼 미쳤다';caption.position='bottom';caption.x=caption.y=null;
  emoji.editor?.select(glasses);refreshCanvas();
};
$('#export-open').onclick=()=>{if(emoji.mode==='shoot'&&!locked())setMode('edit');$('#share-status').textContent='';render();$('#export-dialog').showModal();};
$('#export-close').onclick=()=>$('#export-dialog').close();
$('#make-video').onclick=()=>{if(!camera.on)return;$('#export-dialog').close();if(emoji.mode==='shoot')setMode('edit');emoji.capture();};
$('#share-video').onclick=async()=>{
  if(!recorder.blob)return;
  const file=new File([recorder.blob],`myemoji.${recorder.extension}`,{type:recorder.blob.type});
  try {
    if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:'나의 MyEmoji'});$('#share-status').textContent='공유 창으로 전달했어요.';}
    else $('#share-status').textContent='이 브라우저는 파일 공유를 지원하지 않아요. GIF를 저장해 첨부해 주세요.';
  }catch(error){$('#share-status').textContent=error.name==='AbortError'?'공유를 취소했어요.':'공유하지 못했어요. GIF를 저장해 주세요.';}
};
$('#error-close').onclick=()=>emoji.setError('');
$('#help-open').onclick=()=>$('#help').showModal();
for(const b of document.querySelectorAll('#help [data-close]'))b.onclick=()=>$('#help').close();
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&emoji.mode==='shoot'&&!locked())setMode('edit');});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&recorder.busy){recorder.cancel();emoji.setError('화면이 가려져 촬영을 취소했어요. 화면을 켠 상태로 다시 진행해 주세요.');}});

function render() {
  const {phase,busy,duration,progress}=recorder;
  const hasGlasses=emoji.stickers.some(item=>item.isFaceGlasses);
  const tracker=emoji.faceTracker;
  $('#face-follow').checked=emoji.followFace;
  const trackingMessages={idle:'카메라를 켜거나 영상을 불러오면 눈 위치를 찾아요.',loading:'얼굴 추적을 준비하는 중… 선글라스는 우선 고정 표시해요.',searching:'얼굴을 찾는 중… 얼굴이 보이지 않으면 선글라스가 숨겨져요.',tracking:emoji.glassesRenderer?.failed?'눈 위치를 따라가는 중 · 이미지 모드':'눈 위치와 고개 방향을 따라가는 중',error:tracker.error};
  $('#face-status').textContent=!hasGlasses?'3D 오렌지 선글라스를 선택하면 눈을 따라가요.':!emoji.followFace?'직접 편집 모드 · 선글라스를 드래그해 옮기고 크기를 조절하세요.':trackingMessages[tracker.status];
  show('#face-retry',hasGlasses&&emoji.followFace&&tracker.status==='error'&&location.protocol!=='file:');
  const done=phase==='done',shoot=emoji.mode==='shoot',lock=busy||done,sourceBusy=camera.busy;
  document.body.classList.toggle('shoot-mode',shoot);
  $('#export-open').classList.toggle('active',done);
  $('#export-open').disabled=busy||sourceBusy;
  $('#enter-shoot').disabled=lock||sourceBusy;
  show('#enter-shoot',!shoot&&!done);
  $('#stage-label').textContent=done?'YOUR REACTION IS READY':phase==='countdown'?'READY, SET…':busy?(recorder.purpose==='capture'?'RECORDING YOUR FACE':'MAKING YOUR REACTION'):shoot?'CAMERA STUDIO':camera.on?'YOUR CANVAS · LIVE':'YOUR CANVAS';
  show('#error',!!emoji.error);$('#error-text').textContent=emoji.error;
  show('#invite',!camera.on&&!busy&&!done);show('#countdown',phase==='countdown');show('#encoding',phase==='encoding');show('#rec-pill',phase==='recording');show('#result-gif',done);
  $('#count').textContent=recorder.count;$('#remain').textContent=`${Math.max(0,duration-recorder.elapsed).toFixed(1)}s`;
  $('#record-label').textContent=recorder.purpose==='capture'?'REC':'EXPORT';
  $('#camera-on').disabled=sourceBusy;$('#camera-on').textContent=sourceBusy?'연결 중…':'카메라 켜기 ↗';
  for(const id of ['#upload-video','#switch-camera','#camera-off','#mirror'])$(id).disabled=lock||sourceBusy;
  show('#camera-off',camera.on);$('#mirror').classList.toggle('active',camera.mirror);
  $('#meta').textContent=done?`${recorder.extension.toUpperCase()} · ${(recorder.resultSize/1024/1024).toFixed(1)} MB`:`${duration} SEC · ${camera.sourceType==='file'?'UPLOADED CLIP':camera.on?'CAMERA':'PREVIEW'}`;
  show('#capture-progress',busy);$('#capture-progress').value=progress;
  show('#capture-idle',!done);show('#capture-done',done);show('#cancel',busy);show('#shoot-done',shoot&&!busy);
  $('#shutter').disabled=busy||sourceBusy||!camera.on;$('#shutter').textContent=shoot?'●':'↗';
  $('#shutter').setAttribute('aria-label',shoot?'촬영 시작':'편집한 GIF 만들기');
  $('#capture-hint').textContent=busy?(recorder.purpose==='capture'?'지금, 마음껏 표현해요.':'움직임을 GIF에 담는 중…'):shoot?'준비되면 눌러주세요.':'이대로 마음에 들어요?';
  $('#capture-meta').textContent=shoot?`3초 준비 + ${duration}초 촬영`:`${duration}초 GIF 만들기`;
  $('#controls').disabled=lock||shoot;$('#delete-element').disabled=!emoji.editor?.selected;
  show('#layer-tools',!shoot&&!done);
  $('#send-backward').disabled=!emoji.editor?.canReorder(-1);
  $('#bring-forward').disabled=!emoji.editor?.canReorder(1);
  $('#preview-motion').textContent=emoji.motionPreview?'Ⅱ 미리보기 정지':'▷ 미리보기';
  mark('#durations',duration);mark('#effects',effect.type);mark('#presets',caption.text);mark('#colors',caption.color);mark('#animations',emoji.animation);
  if($('#caption').value!==caption.text)$('#caption').value=caption.text;
  $('#caption-count').textContent=`${caption.text.length}/60`;
  $('#font-family').value=caption.fontFamily;$('#gradient').checked=caption.gradient;$('#gradient-end').disabled=!caption.gradient;$('#gradient-direction').disabled=!caption.gradient;
  $('#gradient-end').value=caption.gradientEnd;$('#gradient-direction').value=caption.gradientDirection;
  $('#pos-top').classList.toggle('active',caption.position==='top'&&caption.y===null);$('#pos-bottom').classList.toggle('active',caption.position==='bottom'&&caption.y===null);
  $('#color-hex').textContent=caption.color.toUpperCase();$('#custom-color').value=caption.color;$('#fade').value=emoji.fade;
  $('#intensity').disabled=!effect.usesIntensity;$('#intensity').value=effect.intensity;$('#intensity-label').textContent=effect.usesIntensity?'효과 입자 크기':'선택한 무드를 그대로 적용해요';$('#intensity-value').textContent=effect.usesIntensity?effect.intensity:'';
  $('#export-spec').textContent=`${duration}초 · ${ANIMATIONS.find(([v])=>v===emoji.animation)[1]} · ${EFFECTS.find(([v])=>v===effect.type)[1]}`;
  $('#make-video').disabled=!camera.on||busy||sourceBusy;show('#make-video',!done);show('#export-download',done);show('#share-video',done);
  if(done){
    if($('#result-gif').getAttribute('src')!==recorder.result)$('#result-gif').src=recorder.result;
    for(const id of ['#download','#export-download']){$(id).href=recorder.result;$(id).download=`myemoji.${recorder.extension}`;}
  }else if($('#result-gif').hasAttribute('src'))$('#result-gif').removeAttribute('src');
  emoji.editor?.update();
}
emoji.onChange=render;
emoji.mount($('#stage-host'));
render();
