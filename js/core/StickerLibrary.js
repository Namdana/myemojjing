// 얼굴을 따라가는 3D 소품(AR)과 직접 만든 SVG 스티커.
// model 좌표와 크기 기준은 tools/convert_face_models.py 참고.
const STICKER_LIBRARY = [
  { name: '3D 오렌지 선글라스', image: 'assets/low_poly_orange_sunglasses.png', faceTracking: true },
  { name: '8비트 선글라스', image: 'assets/sunglasses_8bit.png', faceTracking: true, model: { obj: 'assets/sunglasses_8bit.obj', texture: 'assets/sunglasses-8bit-texture.png' } },
  { name: '스파이더맨 마스크', image: 'assets/spiderman_mask.png', faceTracking: true, model: { obj: 'assets/spiderman_mask.obj', texture: 'assets/spiderman-mask-texture.jpg', size: 720 } },
  { name: '입체 선글라스', glassesSize: true, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="280" height="130" viewBox="0 0 280 130"><defs><linearGradient id="a" x2="0.4" y2="1"><stop stop-color="#98a9d2"/><stop offset=".35" stop-color="#293456"/><stop offset="1" stop-color="#070b17"/></linearGradient><linearGradient id="b" x2="1" y2="1"><stop stop-color="#b5a2ff"/><stop offset=".45" stop-color="#463b73"/><stop offset="1" stop-color="#18243e"/></linearGradient></defs><path d="m16 35 15 7 10 58 66 8 23-45 20 0 23 45 65-8 26-65-13-7-95 12-13-4-110-8z" fill="#121626"/><path d="m22 30 105 10-17 55-65-6zM153 40 258 30l-23 59-65 6z" fill="url(#a)" stroke="#424e71" stroke-width="7" stroke-linejoin="round"/><path d="m34 42 77 7-13 32-46-5zM169 49l72-7-17 34-44 5z" fill="url(#b)"/><path d="m44 46 48 5M178 52l47-5" stroke="#ffffff99" stroke-width="5" stroke-linecap="round"/><path d="M121 47q19-14 39 0" fill="none" stroke="#404b69" stroke-width="12"/><path d="m20 31-12-9m249 9 15-9" stroke="#242c49" stroke-width="9" stroke-linecap="round"/></svg>` },
  { name: '입체 하트', svg: `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160"><defs><radialGradient id="a" cx=".3" cy=".2" r=".9"><stop stop-color="#ffc9eb"/><stop offset=".35" stop-color="#ff70b7"/><stop offset=".7" stop-color="#e52b72"/><stop offset="1" stop-color="#9f1745"/></radialGradient></defs><path d="M80 143C55 126 9 91 12 57 15 16 59 11 80 44c21-33 65-28 68 13 3 34-43 69-68 86" fill="#88123f"/><path d="M80 135C55 118 9 83 12 49 15 8 59 3 80 36c21-33 65-28 68 13 3 34-43 69-68 86" fill="url(#a)"/><path d="M31 48q9-22 28-14" fill="none" stroke="#ffe7f5" stroke-width="9" stroke-linecap="round"/></svg>` },
  { name: '반짝반짝', svg: `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160"><defs><linearGradient id="a" x2="1" y2="1"><stop stop-color="#fff9c1"/><stop offset=".5" stop-color="#f9ec69"/><stop offset="1" stop-color="#ffa63d"/></linearGradient></defs><path d="m80 5 20 50 52 25-52 20-20 55-20-55L7 80l53-25z" fill="url(#a)" stroke="#fff9d0" stroke-width="4"/><path d="m129 7 6 15 17 6-17 6-6 16-6-16-16-6 16-6zM25 111l5 12 14 6-14 5-5 14-5-14-14-5 14-6z" fill="#fff8b4"/></svg>` },
  { name: '말풍선 WOW', svg: `<svg xmlns="http://www.w3.org/2000/svg" width="230" height="160" viewBox="0 0 230 160"><path d="M19 23h191v97H91l-35 27 6-27H19z" fill="#242321" stroke="#242321" stroke-width="13" stroke-linejoin="round"/><path d="M13 15h191v97H85l-35 27 6-27H13z" fill="#d9ff57" stroke="#242321" stroke-width="7" stroke-linejoin="round"/><text x="108" y="80" text-anchor="middle" font-family="Arial,sans-serif" font-size="47" font-weight="900" fill="#242321">WOW!</text></svg>` },
];

// 같은 이미지를 목록과 캔버스에서 공유한다. PNG는 WebGL 없이도 열 수 있다.
const libraryStickerImages = new Map();

function getLibraryStickerImage(index) {
  if (!libraryStickerImages.has(index)) {
    const pending = loadLibraryStickerImage(STICKER_LIBRARY[index]).catch(error => {
      libraryStickerImages.delete(index);
      throw error;
    });
    libraryStickerImages.set(index, pending);
  }
  return libraryStickerImages.get(index);
}

async function loadLibraryStickerImage(asset) {
  const image = new Image();
  image.src = asset.image || `data:image/svg+xml;charset=utf-8,${encodeURIComponent(asset.svg)}`;
  await image.decode();
  return image;
}

async function makeLibrarySticker(index) {
  const asset = STICKER_LIBRARY[index];
  const image = await getLibraryStickerImage(index);
  const sticker = asset.faceTracking ? new FaceGlassesSticker(image, EmojiManager.getInstance(), asset.model) : new ImageSticker(image);
  if (asset.glassesSize) { sticker.scale = 1.65; sticker.y = 190; }
  return sticker;
}
