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
// Figma '스티커' 섹션을 2배 크기로 내보낸 이미지 (mudo-01 ~ mudo-46)
const MUDO_STICKERS = [
  '추억 쌓기', '멋스럽다', '별꼴이야', '정색 정말 재밌습니다', '아유... 하기 싫어...', '찡긋', '발랄', '...', 'X100', '그냥 놀고 싶습니다',
  '알게 뭐야 지금 내가 신나는데', '좋아', '꿈은 없고요 그냥 놀고 싶습니다', '미친 듯이 먹자꾸나!', '사람 많아 사람 많아', '구매결정 사X3 이거 사!X4',
  '뭘 망설여 지갑 열어', '밥줘!', '신난다', '속터져', '망했다', '놀아보자', '깜찍', '뿌듯', '더덩실', '짜증', '크읍...', '억지 미소', '해골', '군침',
  '맛있당~', '아는 게 없으니', '헛웃음', '얏싸 야무지게 혼자 먹어야지~', '눈물 가득 흑흑흑', '그새 요즘 조금 나태해졌어요', '안 나가고 집에만 있을 겁니다!',
  '후회 없이 한 번 놀다갑시다', '지금 거의 거렁뱅이예요', '창피해 죽겠네 배 나와가지고', '상사를 때리면 안 되는데...', '아이 해이츠 유!', '어이쿠 뒷목이야',
  '소름 쫙...', '정신차려 이 각박한 세상속에서', '행복 찾으러 출발~'
]
  .map((name, i) => ({ kind: 'image', name, src: `assets/ui/stickers/mudo-${String(i + 1).padStart(2, '0')}.png` }));
// 같은 섹션에 있던 무도 아닌 이미지는 소품으로 (props-01 ~ props-03)
const PROP_IMAGES = ['소주', '네?', '밤티님 죄송한데 진짜 아름다우세요']
  .map((name, i) => ({ kind: 'image', name, src: `assets/ui/stickers/props-${String(i + 1).padStart(2, '0')}.png` }));
const EMOJIS = ['😀','😃','😄','😁','😆','😅','🤣','😂','🙂','😉','😊','😇','🥰','😍','🤩','😘','😋','😛','😜','🤪','😎','🤓','🥳','😏','😒','😞','😢','😭','😤','😡','🤯','😳','🥺','😱','🤔','🤭','😴','🙄','😬','🫠']
  .map(symbol => ({ kind: 'emoji', name: symbol, symbol }));
const LIBRARY_ALL = STICKER_LIBRARY.map((asset, index) => ({ kind: 'library', name: asset.name, index, ar: !!asset.faceTracking }));
// AR 스티커(얼굴 등을 따라가는 요소)는 따로 탭으로 모은다. 캔버스에는 한 번에 하나만 올린다.
const AR_STICKERS = LIBRARY_ALL.filter(item => item.ar);
const LIBRARY = LIBRARY_ALL.filter(item => !item.ar);
const INTERACTIONS = [
  { kind: 'interaction', key: 'none', name: '없음', symbol: '⊘' },
  { kind: 'interaction', key: 'spider-man', name: '스파이더맨', symbol: '🕸️' },
  { kind: 'interaction', key: 'mjolnir', name: '묠니르', symbol: '🔨' },
];
const CATEGORIES = [
  ['all', '전체', () => [...MUDO_STICKERS, ...AR_STICKERS, ...PROP_IMAGES, ...LIBRARY, ...EMOJIS]],
  ['mudo', '무한도전', () => MUDO_STICKERS],
  ['ar', 'AR 스티커', () => AR_STICKERS],
  ['interaction', '인터랙션', () => INTERACTIONS],
  ['props', '소품', () => [...PROP_IMAGES, ...LIBRARY]],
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
// 카메라를 켜거나 영상을 불러오기 전에는 스티커·이미지·효과를 넣지 않는다.
const hasSource = () => camera.on;
const hasInteractionCamera = () => camera.on && camera.sourceType === 'camera';
const isAR = sticker => !!sticker.isFaceGlasses;
// 스파이더맨 인터랙션은 얼굴에 가면을 씌우므로, 눈에 끼는 AR 스티커와 함께 쓰지 않는다.
const hasARSticker = () => emoji.stickers.some(isAR);
const AR_BLOCKED_MESSAGE = '스파이더맨 가면을 쓰는 중에는 AR 스티커를 넣을 수 없어요.';
const SPIDER_BLOCKED_MESSAGE = 'AR 스티커를 지운 뒤에 스파이더맨을 쓸 수 있어요.';
const arBlocked = item => item.ar && emoji.template === 'spider-man';
const interactionBlocked = item => item.key === 'spider-man' && hasARSticker();
function needSource(what = '스티커를 추가할') {
  if (hasSource()) return false;
  showToast('warning', `카메라를 켜거나 영상을 불러온 뒤에 ${what} 수 있어요.`);
  return true;
}
function refreshCanvas() { emoji.drawComposition(); render(); }

// 캔버스용 웹폰트는 실제로 내려받은 뒤에 다시 그려야 반영된다.
function loadFont(family) {
  if (!document.fonts?.load) return;
  document.fonts.load(`700 40px ${family}`, '마이이모찡Aa').then(() => refreshCanvas()).catch(() => {});
}

// ── 패널 전환 ───────────────────────────────────────────────────────
// 모바일(좁은 화면)에서는 패널이 바텀시트로 캔버스를 가리므로 처음엔 닫아 둔다.
const mobileQuery = window.matchMedia('(max-width:960px)');
if (mobileQuery.matches) ui.panel = null;
// 넓은 화면으로 바뀌면 모바일 전용 '내 이모지' 시트는 닫는다 (넓은 화면에선 항상 오른쪽에 보인다).
mobileQuery.addEventListener?.('change', event => { if (!event.matches && ui.panel === 'mine') ui.panel = null; render(); });

// 모바일 바텀시트는 닫을 때 아래로 미끄러져 내려간 뒤에 숨긴다.
let sheetClosing = null; // { node, timer }
function openSheetNode() {
  if (ui.panel === 'mine') return $('#my-emoji .my-emoji-card');
  return ui.panel ? document.querySelector(`.panel[data-panel="${ui.panel}"]`) : null;
}
function cancelSheetClose() {
  if (!sheetClosing) return;
  clearTimeout(sheetClosing.timer);
  sheetClosing.node.classList.remove('sheet-closing');
  sheetClosing = null;
}
function closePanel() {
  if (picker.isOpen) picker.close();
  if (sheetClosing) return;
  const node = openSheetNode();
  const animate = mobileQuery.matches && node && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!animate) { ui.panel = null; render(); return; }
  node.classList.add('sheet-closing');
  const finish = () => { cancelSheetClose(); ui.panel = null; render(); };
  sheetClosing = { node, timer: setTimeout(finish, 220) };
}
function openPanel(name) {
  cancelSheetClose();
  if (ui.panel === name) { closePanel(); return; }
  ui.panel = name;
  if (picker.isOpen) picker.close();
  for (const panel of document.querySelectorAll('.panel')) setSheetTall(panel, false);
  render();
}
for (const button of document.querySelectorAll('.nav-item')) button.onclick = () => openPanel(button.dataset.panel);
for (const button of document.querySelectorAll('.panel-close')) if (button.id !== 'cp-close') button.onclick = () => closePanel();
// 모바일: 헤더의 '내 이모지' → 갤러리 화면, ← 로 돌아온다.
$('#mine-open').onclick = () => openPanel('mine');
$('#mine-back').onclick = () => closePanel();
// 모바일 편집 시트 높이: 텍스트·스티커는 목록을 스크롤하거나 핸들을 올리면 중간 높이까지 커진다.
// 핸들을 내리면 원래 높이로, 더 내리면 닫힌다.
const canGrow = panel => panel.id === 'panel-text' || panel.id === 'panel-sticker';
function setSheetTall(panel, tall) {
  panel.style.height = panel.style.transform = '';
  panel.classList.remove('sheet-dragging');
  panel.classList.toggle('sheet-tall', tall && canGrow(panel));
  if (!tall) panel.scrollTop = 0;
}
for (const panel of document.querySelectorAll('.panel')) {
  const header = panel.querySelector('.panel-header');
  header.prepend(el('span', { class: 'sheet-handle mobile-only', 'aria-hidden': 'true' }));
  panel.addEventListener('scroll', () => {
    if (mobileQuery.matches && panel.scrollTop > 4) panel.classList.toggle('sheet-tall', canGrow(panel));
  }, { passive: true });
  // 목록 맨 위에서 더 끌어내리면 원래 높이로 줄인다.
  let pull = null;
  panel.addEventListener('touchstart', event => {
    const inList = !event.target.closest('.panel-header, input, textarea');
    pull = inList && panel.scrollTop <= 0 && panel.classList.contains('sheet-tall') ? event.touches[0] : null;
  }, { passive: true });
  panel.addEventListener('touchmove', event => {
    if (!pull) return;
    const dx = event.touches[0].clientX - pull.clientX, dy = event.touches[0].clientY - pull.clientY;
    if (dy > 40 && dy > Math.abs(dx)) { pull = null; setSheetTall(panel, false); }
  }, { passive: true });
  // 핸들(시트 위쪽)을 잡고 끌기
  let drag = null;
  header.addEventListener('pointerdown', event => {
    if (mobileQuery.matches && !sheetClosing && event.isPrimary) drag = { y: event.clientY, height: panel.offsetHeight, tall: panel.classList.contains('sheet-tall'), moved: false };
  });
  window.addEventListener('pointermove', event => {
    if (!drag || !event.isPrimary) return;
    const dy = event.clientY - drag.y;
    if (!drag.moved) {
      if (Math.abs(dy) < 8) return;
      drag.moved = true;
      header.setPointerCapture(event.pointerId);
      panel.classList.add('sheet-dragging');
    }
    if (dy < 0 && canGrow(panel)) { panel.style.height = `${drag.height - dy}px`; panel.style.transform = ''; }
    else { panel.style.height = ''; panel.style.transform = `translateY(${Math.max(0, dy)}px)`; }
  });
  const endDrag = event => {
    if (!drag || !event.isPrimary) return;
    const { moved, tall, y } = drag, dy = event.clientY - y;
    drag = null;
    if (!moved) return;
    if (event.type === 'pointercancel') setSheetTall(panel, tall);
    else if (dy < -30) setSheetTall(panel, true);
    else if (dy > (tall ? 180 : 60)) { panel.classList.remove('sheet-dragging'); closePanel(); }
    else setSheetTall(panel, tall && dy < 40);
  };
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);
}
// 모바일 편집 시트 위쪽 탭: 고른 탭의 내용만 보여준다 (넓은 화면에선 모두 보인다).
function selectTab(panel, name) {
  for (const tab of panel.querySelectorAll('.sheet-tabs button')) tab.setAttribute('aria-selected', tab.dataset.tab === name);
  for (const section of panel.querySelectorAll('[data-tab-section]')) section.classList.toggle('tab-off', section.dataset.tabSection !== name);
  panel.scrollTop = 0; // 시트 높이는 그대로 둔다.
}
for (const tab of document.querySelectorAll('.sheet-tabs button')) tab.onclick = () => {
  if (picker.isOpen) picker.close();
  selectTab(tab.closest('.panel'), tab.dataset.tab);
};
for (const tabs of document.querySelectorAll('.sheet-tabs')) selectTab(tabs.closest('.panel'), tabs.firstElementChild.dataset.tab);
// 모바일: 시트 바깥을 누르면 닫는다. 미리보기(캔버스)는 편집할 수 있게 그대로 둔다.
document.addEventListener('pointerdown', event => {
  if (!mobileQuery.matches || !ui.panel || sheetClosing) return;
  const keep = '.panel, .my-emoji-card, .nav, .stage, .color-picker, .toast, .more-menu, .download-modal, .sheet-backdrop, .viewer, .confirm-backdrop, .camera-help';
  if (!event.target.closest?.(keep)) closePanel();
});

// ── 텍스트 패널 ─────────────────────────────────────────────────────
function renderPresets() {
  $('#presets').replaceChildren(...PHRASES.map(text => el('button', {
    type: 'button', class: `chip${caption.text === text ? ' active' : ''}`, 'aria-pressed': caption.text === text,
    onclick: () => { if (locked()) return; caption.text = text; emoji.editor?.select(caption); refreshCanvas(); },
  }, text)));
}

function renderFonts() {
  const mobile = mobileQuery.matches; // 모바일은 [내 폰트]를 맨 앞에 두고 모두 보여준다.
  const expanded = ui.fontsExpanded || mobile;
  const fonts = expanded ? [...FONTS, ...MORE_FONTS, ...ui.customFonts] : FONTS;
  const cards = fonts.map(([family, name]) => {
    const active = caption.fontFamily === family;
    return el('button', {
      type: 'button', class: `font-card${active ? ' active' : ''}`, 'aria-pressed': active, title: name,
      onclick: () => { if (locked()) return; caption.fontFamily = family; loadFont(family); refreshCanvas(); },
    }, el('span', { class: 'sample', style: `font-family:${family}` }, '마이이모찡'), el('span', { class: 'name' }, name));
  });
  const extra = expanded
    ? el('button', { type: 'button', class: `more-card font-add${mobile ? '' : ' vertical'}`, onclick: () => $('#font-file').click() }, mobile ? img(ICON('plus'), 16) : el('span', {}, '＋'), el('span', {}, '내 폰트'))
    : el('button', { type: 'button', class: 'more-card', onclick: () => { ui.fontsExpanded = true; render(); } }, img(ICON('arrow-down'), 24), '더보기');
  $('#fonts').classList.toggle('expanded', expanded);
  $('#fonts').replaceChildren(...(mobile ? [extra, ...cards] : [...cards, extra]));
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

$('#hand-retry').onclick = () => {
  if (locked()) return;
  emoji.handTracker.retry();
  if (emoji.mjolnirRenderer?.failed) { emoji.mjolnirRenderer.graphics?.remove(); emoji.mjolnirRenderer = null; }
  const mask = emoji.maskRenderer;
  if (mask?.failed) { mask.graphics?.remove(); emoji.glassesRenderers.delete(emoji.mask.model.obj); }
  if (emoji.faceTracker.status === 'error') emoji.faceTracker.retry();
  emoji.draw(emoji.p);
  refreshCanvas();
};

// ── 스티커 패널 ─────────────────────────────────────────────────────
function stickerCard(item) {
  if (item.kind === 'interaction') {
    const blocked = interactionBlocked(item);
    return el('button', {
      type: 'button', class: `template-card${emoji.template === item.key ? ' active' : ''}${blocked ? ' blocked' : ''}`, 'aria-pressed': emoji.template === item.key,
      'aria-disabled': blocked, title: blocked ? SPIDER_BLOCKED_MESSAGE : item.name,
      disabled: !hasInteractionCamera(),
      onclick: () => {
        if (locked() || !hasInteractionCamera()) return;
        if (interactionBlocked(item)) { showToast('warning', SPIDER_BLOCKED_MESSAGE); return; }
        emoji.setTemplate(item.key); refreshCanvas();
      },
    }, el('span', { class: 'template-symbol', 'aria-hidden': 'true' }, item.symbol), el('span', {}, item.name));
  }
  const blocked = arBlocked(item);
  const card = el('button', { type: 'button', class: `sticker-card${blocked ? ' blocked' : ''}`, title: blocked ? AR_BLOCKED_MESSAGE : item.name, 'aria-label': `${item.name} 스티커 추가`, 'aria-disabled': blocked, onclick: () => addSticker(item) });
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
  // 모바일 시트는 안에서 스크롤하므로 처음부터 모두 보여준다.
  const visible = mobileQuery.matches || ui.stickersExpanded || items.length <= limit + 1 ? items : items.slice(0, limit);
  const cards = visible.map(stickerCard);
  if (visible.length < items.length) cards.push(el('button', { type: 'button', class: 'more-card vertical', onclick: () => { ui.stickersExpanded = true; render(); } }, img(ICON('arrow-down'), 24), '더보기'));
  grid.replaceChildren(...cards);
  $('#my-stickers').hidden = !ui.myStickers.length;
  // 모바일: 맨 앞에 [이미지 업로드], 스티커마다 ✕ (넓은 화면에선 숨긴다)
  const add = el('button', { type: 'button', class: 'more-card vertical sticker-add mobile-only', onclick: () => $('#upload-image').click() }, img(ICON('plus'), 20), '이미지 업로드');
  $('#my-stickers').replaceChildren(add, ...ui.myStickers.map(item => el('div', { class: 'my-sticker' }, stickerCard(item),
    el('button', { type: 'button', class: 'my-sticker-remove mobile-only', 'aria-label': `${item.name} 목록에서 지우기`,
      onclick: () => { ui.myStickers = ui.myStickers.filter(other => other !== item); render(); } }, img(ICON('x-circle'), 20)))));
}

// 캔버스에 올렸으면 true를 돌려준다.
async function addSticker(item) {
  if (locked() || loadingSticker || needSource()) return false;
  if (arBlocked(item)) { showToast('warning', AR_BLOCKED_MESSAGE); return false; }
  // 같은 AR 스티커가 이미 있으면 새로 만들지 않고 그걸 고른다.
  const sameAR = item.ar && emoji.stickers.find(s => isAR(s) && s.libraryIndex === item.index);
  if (sameAR) { emoji.editor?.select(sameAR); showToast('warning', 'AR 스티커는 하나만 넣을 수 있어요.'); refreshCanvas(); return false; }
  loadingSticker = true;
  try {
    let sticker;
    if (item.kind === 'emoji') { sticker = new Caption(item.symbol, true); sticker.x = sticker.y = 240; }
    else if (item.kind === 'library') { sticker = await makeLibrarySticker(item.index); sticker.libraryIndex = item.index; }
    else {
      const image = new Image(); image.src = item.src; await image.decode();
      sticker = new ImageSticker(image);
    }
    if (locked()) return false;
    // 다른 AR 스티커를 고르면 기존 것을 바꿔 끼운다.
    if (isAR(sticker)) emoji.stickers = emoji.stickers.filter(s => !isAR(s));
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
  if (needSource()) return;
  for (const file of files) {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) { emoji.setError('10MB 이하의 PNG, JPG, WebP 이미지를 선택해 주세요.'); continue; }
    const item = { kind: 'upload', name: file.name, src: URL.createObjectURL(file) };
    // 목록에서 다시 쓸 수 있도록 성공한 이미지의 주소는 남겨 둔다.
    if (await addSticker(item)) ui.myStickers.push(item);
    else URL.revokeObjectURL(item.src);
  }
  render();
}
$('#upload-image').onclick = () => { if (!needSource()) $('#image-file').click(); };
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
    () => { if (locked() || (value !== 'none' && needSource('효과를 넣을'))) return; emoji.animation = value; playPreview(); }, `assets/ui/effects/${value}.gif`)));
  $('#fades').replaceChildren(...FADES.map(([value, label]) => effectOption(value, label, value === 'none' ? emoji.fade === 'none' : fadeHas(value),
    () => { if (locked() || (value !== 'none' && needSource('효과를 넣을'))) return; setFade(value); }, `assets/ui/effects/fade-${value}.gif`)));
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
function openCameraHelp() {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const guide = ios && !/CriOS|FxiOS|EdgiOS|KAKAOTALK|Instagram|FBAN|FBAV/i.test(ua) ? 'ios' : /Android/.test(ua) && /Chrome/.test(ua) && !/SamsungBrowser|; wv|KAKAOTALK|Instagram|FBAN|FBAV/i.test(ua) ? 'android' : 'other';
  document.querySelectorAll('[data-camera-guide]').forEach(node => { node.open = node.dataset.cameraGuide === guide; });
  if (!$('#camera-help').open) $('#camera-help').showModal();
}
$('#camera-help-open').onclick = openCameraHelp;
$('#camera-help-close').onclick = () => $('#camera-help').close();
$('#camera-help-retry').onclick = () => { $('#camera-help').close(); emoji.startCamera(); };
$('#camera-help-upload').onclick = () => { $('#camera-help').close(); $('#video-file').click(); };
// Escape는 dialog의 기본 닫기 동작에 맡기고 배경의 단축키는 실행하지 않는다.
$('#camera-help').addEventListener('keydown', event => event.stopPropagation());
$('#mirror').onclick = () => { camera.mirror = !camera.mirror; emoji.draw(emoji.p); render(); };
$('#switch-camera').onclick = () => emoji.startCamera(camera.on && camera.sourceType === 'camera' && camera.facingMode === 'user' ? 'environment' : camera.on && camera.sourceType === 'camera' ? 'user' : camera.facingMode);
// 셔터: 카메라 켜기 → 3초 세고 꾸민 화면 그대로 GIF 만들기 → 미리보기.
// 불러온 영상은 처음부터 다시 재생하며 바로 GIF로 만든다.
$('#shutter').onclick = () => {
  if (recorder.busy) { recorder.cancel(); render(); return; }
  if (recorder.phase === 'done' || camera.busy) return;
  if (!camera.on) { emoji.startCamera(); return; }
  clearTimeout(previewTimer); emoji.motionPreview = false;
  if (picker.isOpen) picker.close();
  emoji.mode = 'edit';
  emoji.editor?.select(null);
  emoji.capture(camera.sourceType === 'camera');
};
$('#send-backward').onclick = () => emoji.editor?.reorder(-1);
$('#bring-forward').onclick = () => emoji.editor?.reorder(1);
$('#delete-element').onclick = () => { emoji.editor?.remove(); refreshCanvas(); };

// 얼굴을 따라가는 AR 스티커는 캔버스에서 집기 어려워서 따로 지우는 버튼을 둔다.
$('#remove-glasses').onclick = () => {
  if (locked()) return;
  if (emoji.editor?.selected?.isFaceGlasses) emoji.editor.select(null);
  emoji.stickers = emoji.stickers.filter(item => !item.isFaceGlasses);
  emoji.faceTracker.reset();
  refreshCanvas();
};

// AR 스티커(얼굴 추적 등) 목록: 캔버스에서 집을 수 없으니 여기서 골라 뒤로·앞으로·삭제를 쓴다.
const faceLayers = () => emoji.stickers.filter(isAR);
function renderFaceLayers() {
  const items = faceLayers();
  $('#face-layers').replaceChildren(el('span', { class: 'face-layers-title' }, 'AR 스티커'), ...items.map((item, i) => {
    const active = emoji.editor?.selected === item;
    return el('button', { type: 'button', role: 'option', class: `face-layer${active ? ' active' : ''}`, 'aria-selected': active,
      onclick: () => { if (!locked()) emoji.editor?.select(active ? null : item); } },
    el('img', { src: item.image.src, alt: '' }), `${STICKER_LIBRARY[item.libraryIndex]?.name || 'AR 스티커'}${items.length > 1 ? ` ${i + 1}` : ''}`);
  }));
}

// 전체 삭제: 실수로 누르지 않도록 3초 안에 한 번 더 눌러야 지운다.
let clearArmed = null;
function disarmClear() { clearTimeout(clearArmed); clearArmed = null; $('#clear-all').classList.remove('armed'); $('#clear-all').textContent = '전체 삭제'; }
const hasElements = () => emoji.stickers.length > 0 || !!caption.text.trim() || emoji.template !== 'none';
$('#clear-all').onclick = () => {
  if (locked() || !hasElements()) return;
  if (!clearArmed) {
    $('#clear-all').classList.add('armed'); $('#clear-all').textContent = '한 번 더 누르면 모두 삭제';
    clearArmed = setTimeout(disarmClear, 3000);
    return;
  }
  disarmClear();
  emoji.editor?.select(null);
  emoji.stickers = [];
  caption.text = '';
  emoji.faceTracker.reset();
  emoji.setTemplate('none');
  refreshCanvas();
  showToast('success', '캔버스의 문구와 스티커, 인터랙션을 모두 지웠어요.');
};

// ── 내 이모지 (저장한 GIF 목록) ────────────────────────────────────
const myEmojis = [];   // { id, blob, small?, url, createdAt } 최신순  (small: 128×128 GIF)
let savedResult = null; // 지금 미리보기 중인 GIF를 이미 저장했으면 그 Blob

function renderMyEmojis() {
  $('#my-emoji-count').textContent = myEmojis.length;
  show('#my-emoji-empty', !myEmojis.length);
  show('#my-emoji-list', !!myEmojis.length);
  $('#my-emoji-list').replaceChildren(...myEmojis.map((item, index) => {
    const label = `${myEmojis.length - index}번째 이모지`;
    const open = el('button', { type: 'button', class: 'thumb-open', 'aria-label': `${label} 크게 보기`,
      // 메뉴를 닫으려던 탭이면 열지 않는다.
      onclick: () => { if (dismissedByPointer) { dismissedByPointer = false; return; } openViewer(item); } },
      el('img', { src: item.url, alt: '', loading: 'lazy' }));
    const more = el('button', { type: 'button', class: 'more-button', 'aria-label': `${label} 더보기`, 'aria-haspopup': 'menu', 'aria-expanded': 'false',
      onclick: () => openMoreMenu(item, more, ['share', 'delete']) }, img(ICON('dots-white'), 20));
    const download = el('button', { type: 'button', class: 'download-button', 'aria-label': `${label} GIF 다운로드`, onclick: () => openDownload(item, download) },
      img(ICON('download-white'), 20));
    return el('li', { class: 'emoji-thumb' }, open, more, download);
  }));
}

function addMyEmoji(item) {
  myEmojis.unshift({ ...item, url: URL.createObjectURL(item.blob) });
  renderMyEmojis();
  if (viewer.item) renderViewer();
}

// 파일 이름에 만든 시각을 넣어 여러 개를 받아도 겹치지 않게 한다.
function fileName(createdAt, suffix = '') {
  const d = new Date(createdAt), pad = n => String(n).padStart(2, '0');
  return `myemojjing-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}${suffix}.gif`;
}

// ── 떠 있는 창 관리: 메뉴 · 크기 선택은 바깥을 누르거나 Esc로 닫는다 ──────
let popover = null; // { node, anchor, close }
function closePopover() {
  if (!popover) return;
  const { node, anchor } = popover;
  popover = null;
  node.hidden = true;
  $('#sheet-backdrop').hidden = true;
  anchor?.setAttribute('aria-expanded', 'false');
}
// anchor 아래(공간이 없으면 위)에, 오른쪽 끝을 맞춰 띄운다.
function placePopover(node, anchor) {
  const rect = anchor.getBoundingClientRect();
  const box = node.getBoundingClientRect();
  let left = rect.right - box.width;
  let top = rect.bottom + (mobileQuery.matches ? 4 : 8);
  if (top + box.height > innerHeight - 8) top = rect.top - box.height - 8;
  left = Math.max(8, Math.min(left, innerWidth - box.width - 8));
  top = Math.max(8, Math.min(top, innerHeight - box.height - 8));
  Object.assign(node.style, { left: `${left}px`, top: `${top}px` });
}
function openPopover(node, anchor) {
  const reopen = popover?.node === node && popover.anchor === anchor;
  closePopover();
  if (reopen) return false;   // 같은 버튼을 다시 누르면 닫기만 한다.
  node.hidden = false;
  // 모바일에서 크기 선택은 바텀시트로 띄우고 뒤를 어둡게 덮는다 (위치는 CSS가 정한다).
  $('#sheet-backdrop').hidden = !(mobileQuery.matches && node === $('#download-modal'));
  placePopover(node, anchor);
  anchor.setAttribute('aria-expanded', 'true');
  popover = { node, anchor };
  return true;
}
// 바깥을 눌러 창을 닫은 그 클릭은 창만 닫고, 뒤에 있는 크게 보기 등은 닫지 않는다.
let dismissedByPointer = false;
document.addEventListener('pointerdown', event => {
  dismissedByPointer = false;
  if (popover && !popover.node.contains(event.target) && !popover.anchor.contains(event.target)) {
    closePopover();
    dismissedByPointer = true;
  }
}, true);
window.addEventListener('resize', () => { if (popover) placePopover(popover.node, popover.anchor); });

// ⋯ 메뉴: 공유하기 · 삭제하기
let menuItem = null;
function openMoreMenu(item, anchor, actions) {
  menuItem = item;
  for (const button of $('#more-menu').querySelectorAll('[data-action]')) button.hidden = !actions.includes(button.dataset.action);
  if (openPopover($('#more-menu'), anchor)) $('#more-menu button:not([hidden])')?.focus();
}
$('#more-menu').onclick = event => {
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (!action || !menuItem) return;
  const item = menuItem;
  closePopover();
  if (action === 'share') shareEmoji(item);
  if (action === 'delete') deleteEmoji(item);
};

// ── 공유 (메시지·카톡 등으로 GIF 파일 보내기) ───────────────────────
// 시스템 공유 창 바깥을 눌러 닫으면 그 클릭이 페이지에도 전달될 수 있어,
// 공유 창이 떠 있는 동안과 닫힌 직후엔 크게 보기 배경 클릭을 무시한다.
let sharing = false;
let shareClosedAt = -Infinity;
const justShared = () => sharing || performance.now() - shareClosedAt < 500;
async function shareEmoji(item) {
  const file = new File([item.blob], fileName(item.createdAt), { type: 'image/gif' });
  if (navigator.canShare?.({ files: [file] })) {
    sharing = true;
    // title·text를 넣으면 메시지 앱이 그 글자를 본문에 함께 붙여 보낸다. GIF 파일만 보낸다.
    try { await navigator.share({ files: [file] }); }
    catch (error) { if (error.name !== 'AbortError') { console.error('공유 실패:', error); showToast('error', '공유하지 못했어요. 다시 시도해 주세요.'); } }
    finally { sharing = false; shareClosedAt = performance.now(); }
    return;
  }
  // 파일 공유를 못 하는 브라우저(대부분의 PC)는 내려받아서 직접 첨부하게 한다.
  saveFile(item.blob, fileName(item.createdAt));
  showToast('warning', '이 브라우저는 바로 공유가 안 돼서 GIF를 내려받았어요. 메신저에 첨부해 보내 주세요.');
}

function saveFile(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = el('a', { href: url, download: name });
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ── 다운로드: 크기 선택 (128×128 슬랙·디스코드 / 480×480 메시지·카톡) ──────
let downloadItem = null;
function openDownload(item, anchor) {
  downloadItem = item;
  const small = $('#download-modal input[value="128"]');
  const canSmall = !!item.small || canResizeGif();
  small.disabled = !canSmall;
  if (!canSmall) $('#download-modal input[value="480"]').checked = true;
  $('#download-note').textContent = canSmall ? '' : '예전에 저장한 이모지라 이 브라우저에서는 128×128로 바꿀 수 없어요.';
  show('#download-note', !canSmall);
  if (openPopover($('#download-modal'), anchor)) $('#download-modal input:checked')?.focus();
}
$('#download-close').onclick = closePopover;
$('#download-confirm').onclick = async () => {
  const item = downloadItem;
  if (!item) return;
  const button = $('#download-confirm');
  const size = $('#download-modal input:checked').value;
  button.disabled = true;
  try {
    let blob = item.blob;
    if (size === '128') {
      if (!item.small || item.small.size > SMALL_GIF_MAX_BYTES) {
        item.small = await resizeGifBlob(item.small || item.blob, SMALL_GIF_SIZE);
        GifStorage.setSmall(item.id, item.small).catch(error => console.warn('128 GIF 보관 실패:', error));
      }
      blob = item.small;
    }
    saveFile(blob, fileName(item.createdAt, size === '128' ? '-128' : ''));
    closePopover();
    showToast('success', 'GIF를 다운로드했어요.');
  } catch (error) {
    console.error('GIF 다운로드 실패:', error);
    showToast('error', error.message || 'GIF를 내려받지 못했어요. 다시 시도해 주세요.');
  } finally { button.disabled = false; }
};

// ── 삭제 (확인 모달) ────────────────────────────────────────────────
function confirmDelete() {
  return new Promise(resolve => {
    const done = answer => { $('#confirm').hidden = true; document.removeEventListener('keydown', onKey, true); resolve(answer); };
    const onKey = event => { if (event.key === 'Escape') { event.stopPropagation(); done(false); } };
    $('#confirm-cancel').onclick = () => done(false);
    $('#confirm-ok').onclick = () => done(true);
    $('#confirm').onclick = event => { if (event.target === $('#confirm')) done(false); };
    document.addEventListener('keydown', onKey, true);
    $('#confirm').hidden = false;
    $('#confirm-cancel').focus();
  });
}

async function deleteEmoji(item) {
  if (!(await confirmDelete())) return;
  try {
    await GifStorage.remove(item.id);
    const index = myEmojis.indexOf(item);
    myEmojis.splice(index, 1);
    URL.revokeObjectURL(item.url);
    // 지금 미리보기 중인 GIF를 지웠으면 다시 저장할 수 있게 한다.
    if (savedResult === item.blob) savedResult = null;
    if (viewer.item === item) {
      if (myEmojis.length) viewer.item = myEmojis[Math.min(index, myEmojis.length - 1)];
      else closeViewer();
    }
    renderMyEmojis();
    if (viewer.item) renderViewer();
    render();
    showToast('success', '이모지가 삭제됐어요.');
  } catch (error) {
    console.error('이모지 삭제 실패:', error);
    showToast('error', '이모지를 삭제하지 못했어요.');
  }
}

// ── 크게 보기 (뷰어) ────────────────────────────────────────────────
const viewer = { item: null, opener: null };
function openViewer(item) {
  closePopover();
  viewer.item = item;
  viewer.opener = document.activeElement;
  $('#viewer').hidden = false;
  renderViewer();
  $('#viewer-close').focus();
}
function closeViewer() {
  closePopover();
  viewer.item = null;
  $('#viewer').hidden = true;
  viewer.opener?.focus?.();
}
function moveViewer(step) {
  const index = myEmojis.indexOf(viewer.item) + step;
  if (index < 0 || index >= myEmojis.length) return;
  closePopover();
  viewer.item = myEmojis[index];
  renderViewer();
}
function renderViewer() {
  const item = viewer.item;
  if (!item) return;
  const index = myEmojis.indexOf(item);
  const image = $('#viewer-image');
  if (image.getAttribute('src') !== item.url) { image.src = item.url; image.style.animation = 'none'; void image.offsetWidth; image.style.animation = ''; }
  $('#viewer-prev').disabled = index <= 0;
  $('#viewer-next').disabled = index >= myEmojis.length - 1;
  $('#viewer-count').textContent = mobileQuery.matches ? `${index + 1}/${myEmojis.length}` : `${index + 1} / ${myEmojis.length}`;
  const strip = $('#viewer-strip');
  strip.replaceChildren(...myEmojis.map((entry, i) => el('button', {
    type: 'button', role: 'option', class: `strip-thumb${entry === item ? ' active' : ''}`, 'aria-selected': entry === item, 'aria-label': `${i + 1}번째 이모지`,
    onclick: () => { closePopover(); viewer.item = entry; renderViewer(); },
  }, el('img', { src: entry.url, alt: '' }))));
  strip.classList.toggle('overflow', strip.scrollWidth > strip.clientWidth + 1);
  strip.querySelector('.active')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
}
$('#viewer-close').onclick = closeViewer;
$('#viewer-prev').onclick = () => moveViewer(-1);
$('#viewer-next').onclick = () => moveViewer(1);
$('#viewer-share').onclick = () => viewer.item && shareEmoji(viewer.item);
$('#viewer-download').onclick = () => viewer.item && openDownload(viewer.item, $('#viewer-download'));
$('#viewer-more').onclick = () => viewer.item && openMoreMenu(viewer.item, $('#viewer-more'), ['delete']);
// 이미지 바깥 어두운 곳을 누르면 닫는다.
$('#viewer').addEventListener('click', event => {
  if (dismissedByPointer) { dismissedByPointer = false; return; }
  if (justShared()) return;
  if (event.target === $('#viewer')) closeViewer();
});
document.addEventListener('keydown', event => {
  if ($('#camera-help').open) return;
  if (event.key === 'Escape' && popover) { event.stopImmediatePropagation(); const anchor = popover.anchor; closePopover(); anchor?.focus(); return; }
  if (!viewer.item || !$('#confirm').hidden) return;
  // 뷰어가 떠 있는 동안 캔버스 단축키(Delete 등)는 막는다.
  if (['Delete', 'Backspace'].includes(event.key)) event.stopImmediatePropagation();
  if (event.key === 'Escape') { event.stopImmediatePropagation(); closeViewer(); }
  if (event.key === 'ArrowLeft') { event.preventDefault(); moveViewer(-1); }
  if (event.key === 'ArrowRight') { event.preventDefault(); moveViewer(1); }
}, true);
// 모바일: 뷰어에서 좌우로 밀어서 넘긴다.
let swipeStart = null;
$('#viewer-image').addEventListener('pointerdown', event => { swipeStart = { x: event.clientX, y: event.clientY }; });
$('#viewer-image').addEventListener('pointerup', event => {
  if (!swipeStart) return;
  const dx = event.clientX - swipeStart.x, dy = event.clientY - swipeStart.y;
  swipeStart = null;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) moveViewer(dx < 0 ? 1 : -1);
});

// ── 결과 저장 ───────────────────────────────────────────────────────
async function saveCurrentGif() {
  if (recorder.phase !== 'done' || !recorder.blob || savedResult === recorder.blob) return;
  const blob = recorder.blob, small = recorder.blobSmall;
  $('#save-gif').disabled = true;
  // 저장이 오래 걸리면 지연 안내를 먼저 띄운다.
  const slow = setTimeout(() => showToast('warning', '저장이 지연되고 있어요.'), 2000);
  try {
    addMyEmoji({ ...(await GifStorage.add(blob, small)), blob });
    savedResult = blob;
    showToast('success', '내 이모지에 저장했어요.');
  } catch (error) {
    console.error('GIF 저장 실패:', error);
    showToast('error', 'GIF 저장에 실패했습니다.');
  } finally {
    clearTimeout(slow);
    render();
  }
}

$('#save-gif').onclick = saveCurrentGif;
$('#retake').onclick = () => { recorder.reset(); savedResult = null; render(); };

// ── 토스트 (성공 · 지연 · 실패) ────────────────────────────────────
let toastTimer = null;
function showToast(type, message) {
  $('#toast-icon').src = ICON(`toast-${type}`);
  $('#toast-text').textContent = message;
  $('#toast').dataset.type = type;
  $('#toast').setAttribute('role', type === 'error' ? 'alert' : 'status');
  show('#toast', true);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => show('#toast', false), type === 'error' ? 5000 : 2600);
}
// 다른 모듈이 알린 오류(카메라 연결 실패 등)도 같은 토스트로 보여준다.
let shownError = '';
function syncError() {
  if (emoji.error && emoji.error !== shownError) {
    if (camera.permissionDenied) {
      camera.permissionDenied = false;
      openCameraHelp();
    }
    else showToast('error', emoji.error);
  }
  shownError = emoji.error;
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden && recorder.busy) { recorder.cancel(); emoji.setError('화면이 가려져 촬영을 취소했어요. 화면을 켠 상태로 다시 진행해 주세요.'); }
});
window.addEventListener('resize', () => { if (picker.isOpen) picker.place($('#colors')); });

// ── 화면 갱신 ───────────────────────────────────────────────────────
function shutterTip(phase, busy) {
  if (phase === 'countdown') return '곧 촬영해요 · 누르면 취소';
  if (phase === 'recording') return '촬영 중 · 누르면 취소';
  if (busy) return 'GIF 만드는 중 · 누르면 취소';
  if (camera.busy) return '카메라 연결 중…';
  if (camera.on && camera.sourceType === 'file') return '누르면 영상으로 GIF 만들기';
  return null;
}

function render() {
  const { phase, busy, duration, progress } = recorder;
  const done = phase === 'done';
  const lock = busy || done;

  // 패널
  for (const button of document.querySelectorAll('.nav-item')) {
    const on = button.dataset.panel === ui.panel;
    button.classList.toggle('active', on); button.setAttribute('aria-pressed', on);
  }
  for (const panel of document.querySelectorAll('.panel')) panel.hidden = panel.dataset.panel !== ui.panel;
  document.body.dataset.panel = ui.panel || '';
  document.body.classList.toggle('editing', !!ui.panel && ui.panel !== 'mine');
  $('.side').classList.toggle('wide', ui.panel === 'sticker');
  // 닫기·탭은 쓸 수 있게 내용만 잠근다.
  for (const section of document.querySelectorAll('.panel-section')) section.inert = lock;
  if (ui.panel === 'sticker') {
    show('#interaction-tools', ui.stickerCategory === 'interaction');
    const tracker = emoji.handTracker;
    const hammer = emoji.template === 'mjolnir';
    const gestures = {
      idle: ['✋', '손바닥을 펴서 망치를 불러보세요!'],
      flying: ['✊', '주먹을 쥐어 망치를 잡아보세요!'],
      ready: ['✊', '주먹을 쥐어 망치를 잡아보세요!'],
      held: ['🖐️', '주먹을 펴서 망치를 던져보세요!'],
      thrown: ['🔨', '화면을 향해 날아가요!'],
      impact: ['💥', '주먹을 쥐었다 펴서 다시 불러보세요!'],
    };
    const [symbol, instruction] = !hasInteractionCamera()
      ? ['📷', '카메라를 켜고 인터랙션을 선택하세요.']
      : emoji.template === 'none'
      ? ['✨', '인터랙션을 선택해 보세요!']
      : hammer ? gestures[emoji.mjolnir.state]
      : emoji.faceTracker.status !== 'tracking' ? ['🙂', '얼굴을 화면에 비추면 가면을 씌워줘요!']
      : ['🤟', '거미줄 발사 포즈를 취해보세요!'];
    $('#interaction-gesture').textContent = symbol;
    $('#interaction-hint').textContent = instruction;
    const modelFailed = hammer ? emoji.mjolnirRenderer?.failed : emoji.template === 'spider-man' && emoji.maskRenderer?.failed;
    const messages = { idle: '', loading: '준비 중…', searching: '손 찾는 중…', tracking: '', error: '손 추적을 다시 시도해 주세요.' };
    const status = modelFailed ? (hammer ? '망치를 불러오지 못했어요.' : '가면을 불러오지 못했어요.') : messages[tracker.status];
    const showStatus = hasInteractionCamera() && emoji.trackHands && !!status;
    $('#hand-status').textContent = showStatus ? status : '';
    $('#hand-status').style.visibility = showStatus ? 'visible' : 'hidden';
    $('#hand-retry').style.visibility = hasInteractionCamera() && emoji.trackHands && (tracker.status === 'error' || modelFailed) ? 'visible' : 'hidden';
  }
  if (ui.panel === 'text') {
    renderOnce('presets', caption.text, renderPresets);
    renderOnce('fonts', `${caption.fontFamily}|${ui.fontsExpanded}|${ui.customFonts.length}|${mobileQuery.matches}`, renderFonts);
    renderOnce('colors', `${caption.color}|${caption.gradient}|${caption.gradientEnd}|${caption.gradientDirection}|${ui.customColors.length}`, renderColors);
    if ($('#caption').value !== caption.text) $('#caption').value = caption.text;
  }
  if (ui.panel === 'sticker') {
    renderOnce('stickers', `${ui.stickerCategory}|${ui.stickersExpanded}|${ui.myStickers.length}|${mobileQuery.matches}|${emoji.template}|${hasInteractionCamera()}|${hasARSticker()}`, renderStickers);
    $('#panel-sticker').classList.toggle('no-source', !hasSource());
    show('#sticker-source-hint', !hasSource());
    const hasGlasses = emoji.stickers.some(item => item.isFaceGlasses);
    const tracker = emoji.faceTracker;
    const messages = { idle: '카메라를 켜거나 영상을 불러오면 눈 위치를 찾아요.', loading: '얼굴 추적을 준비하는 중…', searching: '얼굴을 찾는 중… 얼굴이 보이지 않으면 AR 스티커가 숨겨져요.', tracking: emoji.glassesRenderer?.failed ? '눈 위치를 따라가는 중 · 이미지 모드' : '눈 위치와 고개 방향을 따라가는 중', error: tracker.error };
    show('#face-tools', hasGlasses);
    $('#face-follow').checked = emoji.followFace;
    $('#face-status').textContent = !emoji.followFace ? '직접 편집 모드 · AR 스티커를 드래그해 옮기세요.' : messages[tracker.status];
    show('#face-retry', emoji.followFace && tracker.status === 'error' && location.protocol !== 'file:');
  }
  if (ui.panel === 'effect') {
    renderOnce('effects', `${emoji.animation}|${emoji.fade}`, renderEffects);
    $('#panel-effect').classList.toggle('no-source', !hasSource());
    show('#effect-source-hint', !hasSource());
  }
  if (ui.panel === 'filter') { renderOnce('filters', effect.type, renderFilterGrid); renderStrength(); }

  // 촬영 패널: 빈 화면 → 촬영 → 미리보기(재촬영 · GIF 저장)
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
  $('#remain').textContent = `${Math.max(0, duration - recorder.elapsed).toFixed(1)}s`;
  show('#capture-progress', busy && phase !== 'countdown'); $('#capture-progress').value = progress;
  $('#capture-controls').classList.toggle('preview', done);
  show('#capture-buttons', !done);
  show('#result-actions', done);
  $('.capture').classList.toggle('done', done);
  $('#mirror').disabled = lock || camera.busy || !camera.on;
  $('#mirror').classList.toggle('active', camera.on && camera.mirror);
  $('#switch-camera').disabled = lock || camera.busy;
  const shutter = $('#shutter');
  shutter.disabled = done || (camera.busy && !busy);
  shutter.classList.toggle('recording', busy);
  shutter.setAttribute('aria-label', busy ? '촬영 취소' : !camera.on ? '카메라 켜기' : 'GIF 촬영');
  const tip = shutterTip(phase, busy);
  show('#shutter-tip', !!tip); $('#shutter-tip').textContent = tip || '';
  const selected = emoji.editor?.selected;
  show('#layer-tools', !!selected && !lock);
  show('#canvas-tools', hasElements() && !lock);
  const faces = faceLayers();
  show('#face-layers', faces.length > 0 && !lock);
  if (faces.length && !lock) renderOnce('face-layers', `${faces.map(item => item.libraryIndex).join(',')}|${faces.indexOf(selected)}`, renderFaceLayers);
  if (clearArmed && (lock || !hasElements())) disarmClear();
  $('#send-backward').disabled = !emoji.editor?.canReorder(-1);
  $('#bring-forward').disabled = !emoji.editor?.canReorder(1);

  // 미리보기
  show('#result-gif', done);
  if (done) { if ($('#result-gif').getAttribute('src') !== recorder.result) $('#result-gif').src = recorder.result; }
  else if ($('#result-gif').hasAttribute('src')) $('#result-gif').removeAttribute('src');
  const saved = done && savedResult === recorder.blob;
  $('#save-gif').disabled = !done || saved;
  $('#save-gif-label').textContent = saved ? '저장됨' : '내 이모지에 저장';

  syncError();
  emoji.editor?.update();
}

emoji.onChange = render;
emoji.mount($('#stage-host'));
for (const [family] of FONTS) loadFont(family);
render();
GifStorage.list().then(items => { for (const item of items.reverse()) addMyEmoji(item); })
  .catch(error => { console.error('저장한 GIF 불러오기 실패:', error); showToast('error', '저장한 이모지를 불러오지 못했어요.'); });
