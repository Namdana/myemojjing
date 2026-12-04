// 내가 만든 GIF 이모지를 이 브라우저(IndexedDB)에 보관한다.
//   GifStorage.list()    → [{ id, blob, small?, createdAt }] 최신순  (small: 128×128 이모지용 GIF)
//   GifStorage.add(blob, small) → 저장한 항목
//   GifStorage.setSmall(id, small) → 예전 항목에 128×128 GIF를 나중에 붙이기
//   GifStorage.remove(id) → 지우기
const GifStorage = (() => {
  const DB_NAME = 'myemojjing';
  const STORE = 'emojis';

  function open() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 2);
      request.onupgradeneeded = event => {
        const db = request.result;
        const store = db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
        // 1버전은 마지막 GIF 한 개만 'gifs' 저장소에 두었다. 목록으로 옮긴다.
        if (event.oldVersion === 1 && db.objectStoreNames.contains('gifs')) {
          const old = request.transaction.objectStore('gifs').get('latest');
          old.onsuccess = () => {
            if (old.result) store.add({ blob: old.result, createdAt: Date.now() });
            db.deleteObjectStore('gifs');
          };
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function run(mode, work) {
    const db = await open();
    try {
      return await new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE, mode);
        const request = work(transaction.objectStore(STORE));
        transaction.oncomplete = () => resolve(request.result);
        transaction.onabort = transaction.onerror = () => reject(transaction.error);
      });
    } finally {
      db.close();
    }
  }

  return {
    async list() {
      const items = await run('readonly', store => store.getAll());
      return items.sort((a, b) => b.createdAt - a.createdAt);
    },
    async add(blob, small = null) {
      const item = { blob, createdAt: Date.now() };
      if (small) item.small = small;
      item.id = await run('readwrite', store => store.add(item));
      return item;
    },
    async setSmall(id, small) {
      const db = await open();
      try {
        await new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE, 'readwrite');
          const store = transaction.objectStore(STORE);
          const request = store.get(id);
          request.onsuccess = () => { if (request.result) store.put({ ...request.result, small }); };
          transaction.oncomplete = resolve;
          transaction.onabort = transaction.onerror = () => reject(transaction.error);
        });
      } finally { db.close(); }
    },
    async remove(id) {
      await run('readwrite', store => store.delete(id));
    },
  };
})();
