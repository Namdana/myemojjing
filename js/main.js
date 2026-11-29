const $ = selector => document.querySelector(selector);
const emoji = EmojiManager.getInstance();
const { camera, effect, caption, recorder } = emoji;

// ── 화면에 보여줄 선택지 (Figma 'UI' 페이지 기준) ─────────────────────
const ICON = name => `assets/ui/icons/${name}.svg`;
const PHRASES = ['이거 내 이모지야~', '집에 가고 싶다', '퇴근시켜줘', '아무것도 하기 싫다', '나 왜 이 순간이 영원할 것 같지...?'];
const FONTS = [
  ['Pretendard, sans-serif', '프리텐다드'],
  ['"Black Han Sans", sans-serif', '블랙 한 산스'],
  ['Jua, sans-serif', '주아체'],
  ['OkDanDan, sans-serif', 'Ok단단체'],
  ['GmarketSans, sans-serif', 'G마켓 산스'],
  ['"Nanum Myeongjo", serif', '나눔명조'],
  ['Yeongdo, sans-serif', '영도체'],
];
// [더보기]를 누르면 함께 보이는 기기 기본 폰트
const MORE_FONTS = [
  ['"Apple SD Gothic Neo", "Malgun Gothic", sans-serif', '시스템 고딕'],
  ['"Arial Black", Impact, sans-serif', '두꺼운 영문'],
  ['Georgia, "Nanum Myeongjo", serif', '조지아 명조'],
  ['"Courier New", monospace', '타자기'],
  ['"Comic Sans MS", cursive', '손글씨 영문'],
];
const COLORS = ['#e2fb68', '#ffffff', '#ffe45c', '#f49ac2', '#9ed3f5'];
const ANIMATIONS = [['none', '없음'], ['shake', '갸우뚱'], ['spin', '빙글'], ['pop', '팝업'], ['float', '둥실']];
const FADES = [['none', '없음'], ['in', '페이드 인'], ['out', '페이드 아웃']];
const EFFECTS = [['original', '오리지널'], ['retro', '레트로'], ['dream', '드림'], ['mono', '모노'], ['dots', '하프톤'], ['ascii', '아스키'], ['pixel', '픽셀']];
const DURATIONS = [1, 2, 3, 5];
const MUDO_STICKERS = ['추억 쌓기', '멋스럽다', '뿔꼴이야', '정색 정말 재밌습니다', '아유... 하기 싫어...', '찡긋', '발랄', '...', 'X100']
  .map((name, i) => ({ kind: 'image', name, src: `assets/ui/stickers/mudo-${String(i + 1).padStart(2, '0')}.png` }));
const EMOJIS = ['😀','😃','😄','😁','😆','😅','🤣','😂','🙂','😉','😊','😇','🥰','😍','🤩','😘','😋','😛','😜','🤪','😎','🤓','🥳','😏','😒','😞','😢','😭','😤','😡','🤯','😳','🥺','😱','🤔','🤭','😴','🙄','😬','🫠']
  .map(symbol => ({ kind: 'emoji', name: symbol, symbol }));
const LIBRARY = STICKER_LIBRARY.map((asset, index) => ({ kind: 'library', name: asset.name, index }));
const CATEGORIES = [
  ['all', '전체', () => [...MUDO_STICKERS, ...LIBRARY, ...EMOJIS]],
  ['mudo', '무한도전', () => MUDO_STICKERS],
  ['emoji', '기본 이모지', () => EMOJIS],
];

// ── 화면 상태 ───────────────────────────────────────────────────────
const ui = {
  panel: 'text',
  fontsExpanded: false,
  stickerCategory: 'all',
  stickersExpanded: false,
  customFonts: [],
  customColors: [],   // { type:'solid', color } | { type:'gradient', start, end, direction }
  myStickers: [],
  lastPhase: recorder.phase,
};
let loadingSticker = false;
let previewTimer = null;
let customFontId = 0;

// 기본 선택값: Figma 화면처럼 첫 추천 문구 + 블랙 한 산스 + 라임 컬러
caption.text = PHRASES[0];
caption.fontFamily = FONTS[1][0];
caption.color = effect.color = COLORS[0];
effect.intensity = 70;

const picker = new ColorPicker($('#color-picker'));

// ── 공통 도우미 ─────────────────────────────────────────────────────
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value;
    else if (key === 'style') node.style.cssText = value;
    else if (key.startsWith('on')) node[key] = value;
    else if (key in node && key !== 'type') node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children.filter(child => child != null));
  return node;
}
const img = (src, size, alt = '') => el('img', { src, alt, width: size, height: size });
const show = (selector, visible) => { $(selector).hidden = !visible; };
// 촬영·얼굴 추적 중에는 render()가 매 프레임 불린다. 목록은 내용이 바뀔 때만 다시 만들어
// 누르는 도중에 버튼이 교체돼 클릭이 사라지는 일을 막는다.
const memo = {};
function renderOnce(name, key, build) { if (memo[name] !== key) { memo[name] = key; build(); } }
const locked = () => recorder.busy || recorder.phase === 'done';
function refreshCanvas() { emoji.drawComposition(); render(); }

// 캔버스용 웹폰트는 실제로 내려받은 뒤에 다시 그려야 반영된다.
function loadFont(family) {
  if (!document.fonts?.load) return;
  document.fonts.load(`700 40px ${family}`, '마이이모찡Aa').then(() => refreshCanvas()).catch(() => {});
}

// ── 패널 전환 ───────────────────────────────────────────────────────
function openPanel(name) {
  ui.panel = ui.panel === name ? null : name;
  if (picker.isOpen) picker.close();
  render();
}
for (const button of document.querySelectorAll('.nav-item')) button.onclick = () => openPanel(button.dataset.panel);
for (const button of document.querySelectorAll('.panel-close')) if (button.id !== 'cp-close') button.onclick = () => { ui.panel = null; if (picker.isOpen) picker.close(); render(); };

// ── 텍스트 패널 ─────────────────────────────────────────────────────
function renderPresets() {
  $('#presets').replaceChildren(...PHRASES.map(text => el('button', {
    type: 'button', class: `chip${caption.text === text ? ' active' : ''}`, 'aria-pressed': caption.text === text,
    onclick: () => { if (locked()) return; caption.text = text; emoji.editor?.select(caption); refreshCanvas(); },
  }, text)));
}

function renderFonts() {
  const fonts = ui.fontsExpanded ? [...FONTS, ...MORE_FONTS, ...ui.customFonts] : FONTS;
  const cards = fonts.map(([family, name]) => {
    const active = caption.fontFamily === family;
    return el('button', {
      type: 'button', class: `font-card${active ? ' active' : ''}`, 'aria-pressed': active, title: name,
      onclick: () => { if (locked()) return; caption.fontFamily = family; loadFont(family); refreshCanvas(); },
    }, el('span', { class: 'sample', style: `font-family:${family}` }, '마이이모찡'), el('span', { class: 'name' }, name));
  });
  const extra = ui.fontsExpanded
    ? el('button', { type: 'button', class: 'more-card vertical', onclick: () => $('#font-file').click() }, el('span', {}, '＋'), el('span', {}, '내 폰트'))
    : el('button', { type: 'button', class: 'more-card', onclick: () => { ui.fontsExpanded = true; render(); } }, img(ICON('arrow-down'), 24), '더보기');
  $('#fonts').classList.toggle('expanded', ui.fontsExpanded);
  $('#fonts').replaceChildren(...cards, extra);
}

function colorMatches(entry) {
  if (entry.type === 'solid') return !caption.gradient && caption.color.toLowerCase() === entry.color.toLowerCase();
  return caption.gradient && caption.color.toLowerCase() === entry.start && caption.gradientEnd.toLowerCase() === entry.end && caption.gradientDirection === entry.direction;
}
function applyColor(entry) {
  if (entry.type === 'solid') { caption.gradient = false; caption.color = effect.color = entry.color; }
  else Object.assign(caption, { gradient: true, color: entry.start, gradientEnd: entry.end, gradientDirection: entry.direction });
  effect.color = caption.color;
  refreshCanvas();
}
function renderColors() {
  const entries = [...COLORS.map(color => ({ type: 'solid', color })), ...ui.customColors];
  const swatches = entries.map(entry => {
    const active = colorMatches(entry);
    const background = entry.type === 'solid' ? entry.color : `linear-gradient(${{ vertical: 'to bottom', horizontal: 'to right', diagonal: 'to bottom right' }[entry.direction]}, ${entry.start}, ${entry.end})`;
    const layer = entry.type === 'solid' ? `linear-gradient(${entry.color}, ${entry.color})` : background;
    const fill = el('span', { class: 'fill has-bg', style: `background:${layer};--swatch-bg:${layer}` });
    return el('button', {
      type: 'button', class: `swatch${active ? ' active' : ''}`, 'aria-pressed': active,
      'aria-label': entry.type === 'solid' ? `글자 색 ${entry.color}` : `그라데이션 ${entry.start} → ${entry.end}`,
      onclick: () => { if (!locked()) applyColor(entry); },
    }, fill);
  });
  const custom = el('button', { type: 'button', class: 'swatch swatch-custom', 'aria-label': '직접 고르기', onclick: event => openColorPicker(event.currentTarget) },
    el('span', { class: 'fill' }, img(ICON('plus-circle'), 16)));
  // Figma: 커스텀 버튼은 기본 색 다음, 직접 추가한 색은 그 뒤(다음 줄)에 표시
  swatches.splice(COLORS.length, 0, custom);
  $('#colors').replaceChildren(...swatches);
}

function openColorPicker(anchor) {
  if (locked()) return;
  if (picker.isOpen) { picker.close(); return; }
  picker.open({
    mode: caption.gradient ? 'gradient' : 'solid',
    colors: [caption.color, caption.gradient ? caption.gradientEnd : '#ffffff'],
    direction: caption.gradientDirection,
  }, $('#colors'));
}
picker.onChange = state => {
  if (state.mode === 'solid') { caption.gradient = false; caption.color = state.colors[0]; }
  else Object.assign(caption, { gradient: true, color: state.colors[0], gradientEnd: state.colors[1], gradientDirection: state.direction });
  effect.color = caption.color;
  refreshCanvas();
};
// 닫을 때 고른 색을 스와치 목록 끝에 남기고 선택된 상태로 둔다.
picker.onClose = state => {
  const entry = state.mode === 'solid'
    ? { type: 'solid', color: state.colors[0].toLowerCase() }
    : { type: 'gradient', start: state.colors[0].toLowerCase(), end: state.colors[1].toLowerCase(), direction: state.direction };
  const known = [...COLORS.map(color => ({ type: 'solid', color })), ...ui.customColors]
    .some(item => JSON.stringify(item) === JSON.stringify(entry));
  if (!known) ui.customColors.push(entry);
  applyColor(entry);
};

$('#caption').oninput = event => { caption.text = event.target.value.split('\n').slice(0, 2).join('\n'); emoji.editor?.select(caption); refreshCanvas(); };
$('#font-file').onchange = async event => {
  const file = event.target.files[0]; event.target.value = '';
  if (!file || locked()) return;
  const status = $('#font-status'); status.hidden = false;
  if (file.size > 10 * 1024 * 1024) { status.textContent = '10MB 이하의 폰트 파일을 선택해 주세요.'; return; }
  status.textContent = '폰트 불러오는 중…';
  try {
    const name = `LocalReactionFont${++customFontId}`;
    const font = await new FontFace(name, await file.arrayBuffer()).load();
    document.fonts.add(font);
    ui.customFonts.push([name, file.name.replace(/\.[^.]+$/, '')]);
    caption.fontFamily = name;
    status.textContent = `${file.name} 적용 · 이 브라우저에서만 사용돼요.`;
    refreshCanvas();
  } catch { status.textContent = '폰트를 열지 못했어요. TTF, OTF, WOFF 파일을 확인해 주세요.'; }
};

// ── 스티커 패널 ─────────────────────────────────────────────────────
function stickerCard(item) {
  const card = el('button', { type: 'button', class: 'sticker-card', title: item.name, 'aria-label': `${item.name} 스티커 추가`, onclick: () => addSticker(item) });
  if (item.kind === 'emoji') card.textContent = item.symbol;
  else if (item.kind === 'image' || item.kind === 'upload') card.append(el('img', { src: item.src, alt: '', loading: 'lazy' }));
  else {
    const thumb = el('img', { alt: '' });
    getLibraryStickerImage(item.index).then(image => { thumb.src = image.src; }).catch(() => { thumb.replaceWith(el('span', { class: 'label' }, item.name)); });
    card.append(thumb);
  }
  return card;
}

function renderStickers() {
  $('#sticker-categories').replaceChildren(...CATEGORIES.map(([key, label]) => el('button', {
    type: 'button', role: 'tab', class: `category${ui.stickerCategory === key ? ' active' : ''}`, 'aria-selected': ui.stickerCategory === key,
    onclick: () => { ui.stickerCategory = key; ui.stickersExpanded = false; render(); },
  }, label)));
  const items = CATEGORIES.find(([key]) => key === ui.stickerCategory)[2]();
  const emojiOnly = ui.stickerCategory === 'emoji';
  // 접힌 상태에서는 7줄까지만 보여주고 마지막 칸을 [더보기]로 쓴다.
  const limit = emojiOnly ? 20 : 13;
  const grid = $('#sticker-grid');
  grid.classList.toggle('emoji', emojiOnly);
  grid.classList.toggle('expanded', ui.stickersExpanded);
  const visible = ui.stickersExpanded || items.length <= limit + 1 ? items : items.slice(0, limit);
  const cards = visible.map(stickerCard);
  if (visible.length < items.length) cards.push(el('button', { type: 'button', class: 'more-card vertical', onclick: () => { ui.stickersExpanded = true; render(); } }, img(ICON('arrow-down'), 24), '더보기'));
  grid.replaceChildren(...cards);
  $('#my-stickers').hidden = !ui.myStickers.length;
  $('#my-stickers').replaceChildren(...ui.myStickers.map(stickerCard));
}

// 캔버스에 올렸으면 true를 돌려준다.
async function addSticker(item) {
  if (locked() || loadingSticker) return false;
  loadingSticker = true;
  try {
    let sticker;
    if (item.kind === 'emoji') { sticker = new Caption(item.symbol, true); sticker.x = sticker.y = 240; }
    else if (item.kind === 'library') sticker = await makeLibrarySticker(item.index);
    else {
      const image = new Image(); image.src = item.src; await image.decode();
      sticker = new ImageSticker(image);
    }
    if (locked()) return false;
    emoji.stickers.push(sticker);
    emoji.editor?.select(sticker);
    emoji.setError('');
    refreshCanvas();
    return true;
  } catch (error) {
    console.error('스티커 추가 실패:', error);
    emoji.setError(item.kind === 'upload' ? '이미지를 열지 못했어요. 다른 파일을 선택해 주세요.' : error.message || '스티커를 불러오지 못했어요. 다시 시도해 주세요.');
    return false;
  } finally { loadingSticker = false; }
}

async function addImageFiles(files) {
  for (const file of files) {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) { emoji.setError('10MB 이하의 PNG, JPG, WebP 이미지를 선택해 주세요.'); continue; }
    const item = { kind: 'upload', name: file.name, src: URL.createObjectURL(file) };
    // 목록에서 다시 쓸 수 있도록 성공한 이미지의 주소는 남겨 둔다.
    if (await addSticker(item)) ui.myStickers.push(item);
    else URL.revokeObjectURL(item.src);
  }
  render();
}
$('#upload-image').onclick = () => $('#image-file').click();
$('#image-file').onchange = event => { const files = [...event.target.files]; event.target.value = ''; addImageFiles(files); };
$('#face-follow').onchange = event => { emoji.followFace = event.target.checked; emoji.faceTracker.reset(); refreshCanvas(); };
$('#face-retry').onclick = () => { emoji.faceTracker.retry(); refreshCanvas(); };

// ── 효과 패널 ───────────────────────────────────────────────────────
// 효과를 고르면 한 번 재생해 보여준다. 재생 중에는 캔버스 편집이 잠기므로 자동으로 멈춘다.
function playPreview() {
  clearTimeout(previewTimer);
  emoji.motionPreview = emoji.animation !== 'none' || emoji.fade !== 'none';
  emoji.previewStarted = performance.now();
  if (emoji.motionPreview) previewTimer = setTimeout(() => { emoji.motionPreview = false; refreshCanvas(); }, recorder.duration * 1000 + 150);
  refreshCanvas();
}
const fadeHas = kind => emoji.fade === 'both' || emoji.fade === kind;
function setFade(kind) {
  if (kind === 'none') emoji.fade = 'none';
  else {
    const fadeIn = kind === 'in' ? !fadeHas('in') : fadeHas('in');
    const fadeOut = kind === 'out' ? !fadeHas('out') : fadeHas('out');
    emoji.fade = fadeIn && fadeOut ? 'both' : fadeIn ? 'in' : fadeOut ? 'out' : 'none';
  }
  playPreview();
}
function effectOption(value, label, active, onclick, thumb) {
  return el('button', { type: 'button', class: `effect-option${value === 'none' ? ' none' : ''}${active ? ' active' : ''}`, 'aria-pressed': active, onclick },
    el('span', { class: 'effect-thumb' }, value === 'none' ? img(ICON('block'), 24) : el('img', { src: thumb, alt: '' })), el('span', {}, label));
}
function renderEffects() {
  $('#animations').replaceChildren(...ANIMATIONS.map(([value, label]) => effectOption(value, label, emoji.animation === value,
    () => { if (locked()) return; emoji.animation = value; playPreview(); }, `assets/ui/effects/${value}.gif`)));
  $('#fades').replaceChildren(...FADES.map(([value, label]) => effectOption(value, label, value === 'none' ? emoji.fade === 'none' : fadeHas(value),
    () => { if (!locked()) setFade(value); }, `assets/ui/effects/fade-${value}.gif`)));
}

// ── 필터 패널 ───────────────────────────────────────────────────────
function renderFilterGrid() {
  $('#effects').replaceChildren(...EFFECTS.map(([value, label]) => {
    const active = effect.type === value;
    const thumb = el('img', { src: `assets/ui/filters/${value === 'mono' ? 'original' : value}.png`, alt: '', loading: 'lazy', style: value === 'mono' ? 'filter:grayscale(1)' : '' });
    return el('button', { type: 'button', class: `filter-option${active ? ' active' : ''}`, 'aria-pressed': active,
      onclick: () => { if (locked()) return; effect.type = value; emoji.draw(emoji.p); render(); } },
    el('span', { class: 'filter-thumb' }, thumb), el('span', {}, label));
  }));
}
function renderStrength() {
  const strength = $('#strength');
  strength.classList.toggle('disabled', !effect.usesIntensity);
  strength.style.setProperty('--value', effect.usesIntensity ? effect.intensity : 100);
  $('#intensity').disabled = !effect.usesIntensity || locked();
  $('#intensity').value = effect.intensity;
  $('#intensity-value').textContent = effect.usesIntensity ? `${effect.intensity}%` : '해당 없음';
  strength.title = effect.usesIntensity ? '입자 크기를 조절해요' : '하프톤, 아스키, 픽셀 필터에서 조절할 수 있어요';
}
$('#intensity').oninput = event => { effect.intensity = Number(event.target.value); emoji.draw(emoji.p); render(); };

// ── 업로드 패널 ─────────────────────────────────────────────────────
$('#upload-video').onclick = () => $('#video-file').click();
$('#video-file').onchange = async event => {
  const file = event.target.files[0]; event.target.value = '';
  if (!file || locked()) return;
  if (file.size > 100 * 1024 * 1024) { emoji.setError('100MB 이하의 영상을 선택해 주세요.'); return; }
  emoji.setError('');
  const loading = camera.loadFile(file); render();
  try {
    await loading;
    emoji.mode = 'edit';
    if (Number.isFinite(camera.video.duration)) recorder.duration = DURATIONS.reduce((best, d) => Math.abs(d - camera.video.duration) < Math.abs(best - camera.video.duration) ? d : best, 2);
  } catch (error) { emoji.setError(error.message); }
  finally { render(); }
};

// 패널 위로 파일을 끌어다 놓아도 된다.
for (const [zone, handler] of [['#upload-image', files => addImageFiles(files)], ['#upload-video', files => { const dt = new DataTransfer(); dt.items.add(files[0]); $('#video-file').files = dt.files; $('#video-file').dispatchEvent(new Event('change')); }]]) {
  const node = $(zone);
  node.addEventListener('dragover', event => { event.preventDefault(); node.classList.add('dragging'); });
  node.addEventListener('dragleave', () => node.classList.remove('dragging'));
  node.addEventListener('drop', event => { event.preventDefault(); node.classList.remove('dragging'); const files = [...event.dataTransfer.files]; if (files.length) handler(files); });
}

// ── 촬영 패널 ───────────────────────────────────────────────────────
$('#durations').replaceChildren(...DURATIONS.map(seconds => el('button', {
  type: 'button', 'data-value': seconds, onclick: () => { if (!locked()) { recorder.duration = seconds; render(); } },
}, `${seconds}초`)));
$('#camera-on').onclick = () => emoji.startCamera();
$('#mirror').onclick = () => { camera.mirror = !camera.mirror; emoji.draw(emoji.p); render(); };
$('#switch-camera').onclick = () => emoji.startCamera(camera.on && camera.sourceType === 'camera' && camera.facingMode === 'user' ? 'environment' : camera.on && camera.sourceType === 'camera' ? 'user' : camera.facingMode);
// 셔터: 카메라 켜기 → 3초 뒤 촬영 → 촬영본을 반복 재생하며 편집. 촬영본이 있으면 다시 찍기.
$('#shutter').onclick = () => {
  if (recorder.busy) { recorder.cancel(); emoji.mode = 'edit'; render(); return; }
  if (recorder.phase === 'done' || camera.busy) return;
  if (!camera.on || camera.sourceType !== 'camera') { emoji.startCamera(); return; }
  clearTimeout(previewTimer); emoji.motionPreview = false;
  if (picker.isOpen) picker.close();
  emoji.mode = 'shoot';
  emoji.capture();
};
$('#send-backward').onclick = () => emoji.editor?.reorder(-1);
$('#bring-forward').onclick = () => emoji.editor?.reorder(1);
$('#delete-element').onclick = () => { emoji.editor?.remove(); refreshCanvas(); };

// ── 내보내기 ────────────────────────────────────────────────────────
let latestGifUrl = null;

function showLatestGif(blob) {
  if (latestGifUrl) URL.revokeObjectURL(latestGifUrl);
  latestGifUrl = URL.createObjectURL(blob);
  $('#saved-gif-image').src = latestGifUrl;
  $('#saved-gif-download').href = latestGifUrl;
  show('#saved-gif-image', true);
  show('#saved-gif-download', true);
  show('#saved-gif-empty', false);
}

async function saveLatestGif(blob) {
  showLatestGif(blob);
  const resultUrl = latestGifUrl;
  const status = $('#saved-gif-status');
  status.textContent = '브라우저에 저장 중…';
  try {
    await accessLatestGif(blob);
    if (latestGifUrl === resultUrl) status.textContent = '이 브라우저에 저장됐어요.';
  } catch {
    if (latestGifUrl === resultUrl) status.textContent = '브라우저에 저장하지 못했어요. 지금 다운로드할 수 있어요.';
  }
}

$('#export-open').onclick = () => { $('#share-status').textContent = ''; render(); $('#export-dialog').showModal(); };
$('#export-close').onclick = () => $('#export-dialog').close();
$('#make-video').onclick = () => {
  if (!camera.on) return;
  $('#export-dialog').close();
  clearTimeout(previewTimer); emoji.motionPreview = false;
  if (picker.isOpen) picker.close();
  emoji.mode = 'edit';
  emoji.capture();
};
$('#retake').onclick = () => { recorder.reset(); $('#export-dialog').close(); render(); };
$('#share-video').onclick = async () => {
  if (!recorder.blob) return;
  const file = new File([recorder.blob], `myemojjing.${recorder.extension}`, { type: recorder.blob.type });
  try {
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: '나의 MyEmojjing' }); $('#share-status').textContent = '공유 창으로 전달했어요.'; }
    else $('#share-status').textContent = '이 브라우저는 파일 공유를 지원하지 않아요. GIF를 저장해 첨부해 주세요.';
  } catch (error) { $('#share-status').textContent = error.name === 'AbortError' ? '공유를 취소했어요.' : '공유하지 못했어요. GIF를 저장해 주세요.'; }
};
$('#error-close').onclick = () => emoji.setError('');
document.addEventListener('visibilitychange', () => {
  if (document.hidden && recorder.busy) { recorder.cancel(); emoji.mode = 'edit'; emoji.setError('화면이 가려져 촬영을 취소했어요. 화면을 켠 상태로 다시 진행해 주세요.'); }
});
window.addEventListener('resize', () => { if (picker.isOpen) picker.place($('#colors')); });

// ── 화면 갱신 ───────────────────────────────────────────────────────
function shutterTip(phase, busy) {
  if (phase === 'countdown') return '곧 촬영해요 · 누르면 취소';
  if (busy) return recorder.purpose === 'capture' ? '촬영 중 · 누르면 취소' : 'GIF 만드는 중';
  if (camera.busy) return '카메라 연결 중…';
  if (phase === 'done') return null;
  if (!camera.on) return '눌러서 카메라 켜기';
  if (camera.sourceType === 'file') return '꾸민 뒤 내보내기로 GIF 만들기 · 누르면 다시 찍기';
  return null;
}

function render() {
  const { phase, busy, duration, progress } = recorder;
  const done = phase === 'done';
  const lock = busy || done;
  // 촬영이 취소되거나 실패하면 편집 모드로 돌아온다.
  if (!busy && emoji.mode === 'shoot') emoji.mode = 'edit';

  // 패널
  for (const button of document.querySelectorAll('.nav-item')) {
    const on = button.dataset.panel === ui.panel;
    button.classList.toggle('active', on); button.setAttribute('aria-pressed', on);
  }
  for (const panel of document.querySelectorAll('.panel')) panel.hidden = panel.dataset.panel !== ui.panel;
  $('.side').classList.toggle('wide', ui.panel === 'sticker');
  $('#controls').disabled = lock;
  if (ui.panel === 'text') {
    renderOnce('presets', caption.text, renderPresets);
    renderOnce('fonts', `${caption.fontFamily}|${ui.fontsExpanded}|${ui.customFonts.length}`, renderFonts);
    renderOnce('colors', `${caption.color}|${caption.gradient}|${caption.gradientEnd}|${caption.gradientDirection}|${ui.customColors.length}`, renderColors);
    if ($('#caption').value !== caption.text) $('#caption').value = caption.text;
  }
  if (ui.panel === 'sticker') {
    renderOnce('stickers', `${ui.stickerCategory}|${ui.stickersExpanded}|${ui.myStickers.length}`, renderStickers);
    const hasGlasses = emoji.stickers.some(item => item.isFaceGlasses);
    const tracker = emoji.faceTracker;
    const messages = { idle: '카메라를 켜거나 영상을 불러오면 눈 위치를 찾아요.', loading: '얼굴 추적을 준비하는 중…', searching: '얼굴을 찾는 중… 얼굴이 보이지 않으면 선글라스가 숨겨져요.', tracking: emoji.glassesRenderer?.failed ? '눈 위치를 따라가는 중 · 이미지 모드' : '눈 위치와 고개 방향을 따라가는 중', error: tracker.error };
    show('#face-tools', hasGlasses);
    $('#face-follow').checked = emoji.followFace;
    $('#face-status').textContent = !emoji.followFace ? '직접 편집 모드 · 선글라스를 드래그해 옮기세요.' : messages[tracker.status];
    show('#face-retry', emoji.followFace && tracker.status === 'error' && location.protocol !== 'file:');
  }
  if (ui.panel === 'effect') renderOnce('effects', `${emoji.animation}|${emoji.fade}`, renderEffects);
  if (ui.panel === 'filter') { renderOnce('filters', effect.type, renderFilterGrid); renderStrength(); }

  // 촬영 패널
  for (const button of $('#durations').children) {
    const on = Number(button.dataset.value) === duration;
    button.classList.toggle('active', on); button.setAttribute('aria-pressed', on); button.disabled = lock;
  }
  show('#invite', !camera.on && !busy && !done);
  $('#camera-on').disabled = camera.busy;
  $('#camera-on').textContent = camera.busy ? '연결 중…' : '카메라 켜기';
  show('#countdown', phase === 'countdown');
  $('#count').textContent = recorder.count;
  show('#encoding', phase === 'encoding');
  show('#rec-pill', phase === 'recording');
  $('#record-label').textContent = recorder.purpose === 'capture' ? 'REC' : 'GIF';
  $('#remain').textContent = `${Math.max(0, duration - recorder.elapsed).toFixed(1)}s`;
  show('#capture-progress', busy); $('#capture-progress').value = progress;
  show('#result-gif', done);
  $('#mirror').disabled = lock || camera.busy || !camera.on;
  $('#mirror').classList.toggle('active', camera.on && camera.mirror);
  $('#switch-camera').disabled = lock || camera.busy;
  const shutter = $('#shutter');
  shutter.disabled = done || (camera.busy && !busy);
  shutter.classList.toggle('recording', busy && recorder.purpose === 'capture');
  shutter.setAttribute('aria-label', busy ? '촬영 취소' : !camera.on ? '카메라 켜기' : camera.sourceType === 'file' ? '다시 찍기' : '촬영');
  const tip = shutterTip(phase, busy);
  show('#shutter-tip', !!tip); $('#shutter-tip').textContent = tip || '';
  const selected = emoji.editor?.selected;
  show('#layer-tools', !!selected && !lock && emoji.mode !== 'shoot');
  $('#send-backward').disabled = !emoji.editor?.canReorder(-1);
  $('#bring-forward').disabled = !emoji.editor?.canReorder(1);

  // 오류
  show('#error', !!emoji.error); $('#error-text').textContent = emoji.error;

  // 내보내기
  $('#export-open').disabled = busy || camera.busy;
  $('#export-open').classList.toggle('ready', done);
  // 촬영본이 준비됐으면 다음 단계인 내보내기를 강조한다.
  $('#export-open').classList.toggle('suggest', !done && !busy && camera.on && camera.sourceType === 'file');
  $('#export-spec').textContent = `${duration}초 · ${ANIMATIONS.find(([v]) => v === emoji.animation)?.[1] ?? '없음'} · ${EFFECTS.find(([v]) => v === effect.type)[1]}`;
  $('#make-video').disabled = !camera.on || busy || camera.busy;
  $('#make-video').textContent = camera.on ? 'GIF 만들기' : '먼저 카메라를 켜거나 영상을 불러오세요';
  show('#make-video', !done); show('#export-download', done); show('#share-video', done); show('#retake', done); show('#export-preview', done);
  if (done) {
    if ($('#result-gif').getAttribute('src') !== recorder.result) { $('#result-gif').src = recorder.result; $('#export-preview').src = recorder.result; }
    $('#export-download').href = recorder.result; $('#export-download').download = `myemojjing.${recorder.extension}`;
  } else if ($('#result-gif').hasAttribute('src')) { $('#result-gif').removeAttribute('src'); $('#export-preview').removeAttribute('src'); }
  // GIF가 완성되면 저장 창을 바로 띄운다.
  if (done && ui.lastPhase !== 'done') {
    saveLatestGif(recorder.blob);
    if (!$('#export-dialog').open) {
      $('#share-status').textContent = '';
      $('#export-dialog').showModal();
    }
  }
  ui.lastPhase = phase;
  emoji.editor?.update();
}

emoji.onChange = render;
emoji.mount($('#stage-host'));
for (const [family] of FONTS) loadFont(family);
render();
accessLatestGif().then(blob => {
  if (blob && !latestGifUrl) showLatestGif(blob);
}).catch(() => {
  if (!latestGifUrl) $('#saved-gif-status').textContent = '저장된 GIF를 불러오지 못했어요.';
});
