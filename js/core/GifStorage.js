// 최근 GIF 한 개를 브라우저에 보관한다.
async function accessLatestGif(blob) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('myemojjing', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('gifs');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('gifs', blob ? 'readwrite' : 'readonly');
      const store = transaction.objectStore('gifs');
      const request = blob ? store.put(blob, 'latest') : store.get('latest');
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}
