// Coada offline a aplicației de teren, în IndexedDB.
// Un raport stă aici până când ajunge la server (acum: store-ul comun al aplicației).

export interface PendingReport {
  id: string;
  description: string;
  zoneId: string;
  photoUrl: string | null;
  reportedBy: string;
  reportedAt: string;
  attempts: number;
  lastError: string | null;
}

const DB_NAME = "festival-os-field";
const STORE = "pending-reports";

// Dacă browserul nu are IndexedDB (rar), coada ține doar în memorie.
const memory = new Map<string, PendingReport>();

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        if (!db) return resolve(null);
        const transaction = db.transaction(STORE, mode);
        const request = action(transaction.objectStore(STORE));
        transaction.oncomplete = () => {
          db.close();
          resolve(request.result);
        };
        transaction.onerror = () => {
          db.close();
          reject(transaction.error);
        };
      }),
  );
}

export async function savePending(report: PendingReport) {
  memory.set(report.id, report);
  await run("readwrite", (store) => store.put(report));
}

export async function listPending(): Promise<PendingReport[]> {
  const stored = await run("readonly", (store) => store.getAll() as IDBRequest<PendingReport[]>);
  const all = stored ?? [...memory.values()];
  return all.sort((a, b) => a.reportedAt.localeCompare(b.reportedAt));
}

export async function removePending(id: string) {
  memory.delete(id);
  await run("readwrite", (store) => store.delete(id));
}
