import { parseDocument, serialise, type AppData } from "./schema";

const DB_NAME = "runway";
const STORE = "documents";
const KEY = "current";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("This browser does not offer local storage for saving."));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open local storage."));
  });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = action(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error ?? new Error("Local storage failed."));
      tx.onabort = () => reject(tx.error ?? new Error("Local storage was interrupted."));
    });
  } finally {
    db.close();
  }
}

/** The saved plan, or null on first run. A damaged record throws DocumentError. */
export async function loadData(): Promise<AppData | null> {
  const text = await run<unknown>("readonly", (store) => store.get(KEY));
  if (text === undefined) return null;
  if (typeof text !== "string") throw new Error("The saved plan is not readable.");
  return parseDocument(text);
}

export async function saveData(data: AppData): Promise<void> {
  await run("readwrite", (store) => store.put(serialise(data), KEY));
}

export async function clearData(): Promise<void> {
  await run("readwrite", (store) => store.delete(KEY));
}
