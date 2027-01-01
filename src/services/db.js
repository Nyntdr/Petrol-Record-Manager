/**
 * Lightweight, reliable IndexedDB wrapper for FuelTrack.
 * Schema v1:
 *   - 'records' object store (keyPath: 'id') — canonical metric fuel fill-ups
 *   - 'meta' object store (keyPath: 'key')   — preferences, view mode, migration flags
 */

export const DB_NAME = 'fueltrack_db'
export const DB_VERSION = 1
export const STORE_RECORDS = 'records'
export const STORE_META = 'meta'

let dbPromise = null

function ensureSupported() {
  if (typeof indexedDB === 'undefined') {
    throw new Error('IndexedDB is not available in this browser environment.')
  }
}

export function openDatabase() {
  ensureSupported()
  if (dbPromise) return dbPromise

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)

    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_RECORDS)) {
        const recordsStore = db.createObjectStore(STORE_RECORDS, { keyPath: 'id' })
        recordsStore.createIndex('date', 'date', { unique: false })
        recordsStore.createIndex('odometer', 'odometer', { unique: false })
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' })
      }
    }

    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => {
        db.close()
        dbPromise = null
      }
      resolve(db)
    }

    request.onerror = () => {
      dbPromise = null
      reject(request.error || new Error('Failed to open FuelTrack database.'))
    }

    request.onblocked = () => {
      dbPromise = null
      reject(new Error('Database upgrade is blocked by another open FuelTrack tab.'))
    }
  })

  return dbPromise
}

function runTx(storeNames, mode, executor) {
  return openDatabase().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeNames, mode)
        let result

        tx.oncomplete = () => resolve(result)
        tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed.'))
        tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction was aborted.'))

        try {
          const maybePromise = executor(tx)
          if (maybePromise && typeof maybePromise.then === 'function') {
            maybePromise.then((val) => {
              result = val
            }).catch((err) => {
              try { tx.abort() } catch {}
              reject(err)
            })
          } else {
            result = maybePromise
          }
        } catch (err) {
          try { tx.abort() } catch {}
          reject(err)
        }
      })
  )
}

function reqToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error || new Error('IndexedDB request failed.'))
  })
}

export async function getAllRecords() {
  return runTx([STORE_RECORDS], 'readonly', (tx) => {
    return reqToPromise(tx.objectStore(STORE_RECORDS).getAll())
  })
}

export async function putRecord(record) {
  const clean = JSON.parse(JSON.stringify(record))
  return runTx([STORE_RECORDS], 'readwrite', (tx) => {
    return reqToPromise(tx.objectStore(STORE_RECORDS).put(clean))
  })
}

export async function deleteRecordById(id) {
  return runTx([STORE_RECORDS], 'readwrite', (tx) => {
    return reqToPromise(tx.objectStore(STORE_RECORDS).delete(id))
  })
}

export async function replaceAllRecords(records) {
  const cleanList = JSON.parse(JSON.stringify(records))
  return runTx([STORE_RECORDS], 'readwrite', (tx) => {
    const store = tx.objectStore(STORE_RECORDS)
    store.clear()
    for (const item of cleanList) {
      store.put(item)
    }
    return cleanList.length
  })
}

export async function getMeta(key) {
  const row = await runTx([STORE_META], 'readonly', (tx) => {
    return reqToPromise(tx.objectStore(STORE_META).get(key))
  })
  return row ? row.value : undefined
}

export async function setMeta(key, value) {
  const clean = value === undefined ? null : JSON.parse(JSON.stringify(value))
  return runTx([STORE_META], 'readwrite', (tx) => {
    return reqToPromise(tx.objectStore(STORE_META).put({ key, value: clean }))
  })
}

export async function clearAllData() {
  return runTx([STORE_RECORDS, STORE_META], 'readwrite', (tx) => {
    tx.objectStore(STORE_RECORDS).clear()
    tx.objectStore(STORE_META).clear()
    return true
  })
}

export async function getRecordCount() {
  return runTx([STORE_RECORDS], 'readonly', (tx) => {
    return reqToPromise(tx.objectStore(STORE_RECORDS).count())
  })
}
