import { openDB } from 'idb';

export const initDB = async () => {
  return await openDB('CivilRegistrationDB', 1, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('records')) {
        const recordStore = db.createObjectStore('records', { keyPath: 'record_id' });
        recordStore.createIndex('sync_status', 'sync_status');
      }
      if (!db.objectStoreNames.contains('keys')) {
        db.createObjectStore('keys');
      }
    },
  });
};

export const saveRecordOffline = async (formData) => {
  const db = await initDB();
  const newRecord = {
    ...formData,
    record_id: crypto.randomUUID(),
    sync_status: 'offline-saved',
    created_at: new Date().toISOString()
  };
  await db.put('records', newRecord);
  console.log('Record saved offline:', newRecord);
  return newRecord;
};