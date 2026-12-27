const CACHE_NAME = 'civil-reg-pwa-v1';
const APP_SHELL = ['/', '/index.html'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  if (request.url.includes('/api/')) {
    event.respondWith(
      fetch(request).catch(
        () =>
          new Response(JSON.stringify({ queued: true }), {
            status: 202,
            headers: { 'Content-Type': 'application/json' },
          })
      )
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => cached || fetch(request))
  );
});

self.addEventListener('sync', (event) => {
  if (event.tag === 'sync-civil-records') {
    event.waitUntil(syncPendingRecords());
  }
});

async function syncPendingRecords() {
  let db;
  try {
    db = await openDB('CivilRegistrationDB', 1);
    const allRecords = await getAllRecords(db);

    for (const record of allRecords) {
      // Skip already synced or already flagged tampered records
      if (record.sync_status === 'synced' || record.sync_status === 'tampered') {
        continue;
      }

      try {
        const res = await fetch('http://localhost:5000/api/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(record),
        });

        const data = await res.json().catch(() => ({}));

        if (res.ok && data.verified === true) {
          // Only mark synced AFTER server cryptographic verification passes
          await updateRecordStatus(db, record, 'synced');
          console.log('✅ Verified & marked synced:', record.record_id);
        } else if (res.status === 400 || data.status === 'tampered') {
          // Server rejected record as tampered -> mark tampered (stop retrying)
          await updateRecordStatus(db, record, 'tampered');
          console.warn(
            '🚨 Tampered record flagged:',
            record.record_id,
            data.reason || ''
          );
        } else {
          // Server/network error -> keep offline-saved for retry
          console.warn('Sync not confirmed, will retry:', res.status);
        }
      } catch (err) {
        console.warn('Sync failed, will retry:', err);
      }
    }
  } catch (err) {
    console.warn('Failed to sync pending records:', err);
  } finally {
    if (db) db.close();
  }
}

function openDB(name, version) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, version);
    req.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains('records')) {
        const recordStore = db.createObjectStore('records', {
          keyPath: 'record_id',
        });
        recordStore.createIndex('sync_status', 'sync_status');
      }
      if (!db.objectStoreNames.contains('keys')) {
        db.createObjectStore('keys');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function getAllRecords(db) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('records', 'readonly');
    const store = tx.objectStore('records');
    const req = store.getAll();
    req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
    req.onerror = () => reject(req.error);
  });
}

function updateRecordStatus(db, record, status) {
  return new Promise((resolve, reject) => {
    const updatedRecord = { ...record, sync_status: status };
    const tx = db.transaction('records', 'readwrite');
    const store = tx.objectStore('records');
    const req = store.put(updatedRecord);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || req.error);
    tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
    req.onerror = () => reject(req.error);
  });
}