// Keeps the noises in this browser, so that they survive a reload. They go nowhere else.
import type { Role } from './ear'

export interface Stored { id: number; role: Role; midi: number | null; wav: ArrayBuffer }

const STORE = 'noises'
const ALL = 'now'
let opened: Promise<IDBDatabase> | undefined

const open = () =>
  (opened ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('strudelwerk', 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  }))

/** Always the whole band at once: it is three short sounds at most. */
export async function store(all: Stored[]) {
  const db = await open()
  await new Promise<void>((resolve, reject) => {
    const change = db.transaction(STORE, 'readwrite')
    change.objectStore(STORE).put(all, ALL)
    change.oncomplete = () => resolve()
    change.onerror = change.onabort = () => reject(change.error)
  })
}

export async function stored(): Promise<Stored[]> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE).objectStore(STORE).get(ALL)
    request.onsuccess = () => resolve(request.result ?? [])
    request.onerror = () => reject(request.error)
  })
}
