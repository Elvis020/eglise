import type { ResourceAudience, RoleResource } from '$lib/resource-contract';

export type { ResourceAudience, RoleResource } from '$lib/resource-contract';

type StoredResource = RoleResource & { workspace: string; file: File };

const databaseName = 'eglise-demo-resources';
const storeName = 'resources';
const demoWorkspace = 'prototype';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);

    request.onupgradeneeded = () => request.result.createObjectStore(storeName, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transaction<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const database = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = database.transaction(storeName, mode);
    const request = action(tx.objectStore(storeName));

    tx.oncomplete = () => {
      database.close();
      resolve(request.result);
    };
    tx.onerror = () => {
      database.close();
      reject(tx.error);
    };
    tx.onabort = () => {
      database.close();
      reject(tx.error);
    };
  });
}

export async function listDemoResources(audience: ResourceAudience): Promise<RoleResource[]> {
  const records = await transaction<StoredResource[]>('readonly', (store) => store.getAll());

  return records
    .filter((record) => record.workspace === demoWorkspace && record.audience === audience)
    .map(({ id, name, audience: itemAudience }) => ({ id, name, audience: itemAudience }));
}

export async function saveDemoResource(
  audience: ResourceAudience,
  file: File
): Promise<RoleResource> {
  const record: StoredResource = {
    id: crypto.randomUUID(),
    name: file.name,
    audience,
    workspace: demoWorkspace,
    file
  };

  await transaction('readwrite', (store) => store.add(record));

  return { id: record.id, name: record.name, audience: record.audience };
}

export async function getDemoResource(audience: ResourceAudience, id: string): Promise<File> {
  const record = await transaction<StoredResource | undefined>('readonly', (store) =>
    store.get(id)
  );

  if (!record || record.workspace !== demoWorkspace || record.audience !== audience) {
    throw new Error('Resource not found.');
  }

  return record.file;
}

export type ResourceUploadProgress =
  { phase: 'uploading'; loaded: number; total: number | null } | { phase: 'saving' };

export function uploadRoleResource(
  audience: ResourceAudience,
  file: File,
  onProgress: (progress: ResourceUploadProgress) => void
): Promise<RoleResource> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    const body = new FormData();

    body.set('audience', audience);
    body.set('file', file);
    request.open('POST', '/api/role-resources');
    request.responseType = 'json';
    request.upload.onprogress = (event) => {
      onProgress({
        phase: 'uploading',
        loaded: event.loaded,
        total: event.lengthComputable && event.total > 0 ? event.total : null
      });
    };
    request.upload.onload = () => onProgress({ phase: 'saving' });
    request.onerror = () => reject(new Error('Unable to upload resource. Please try again.'));
    request.onabort = () => reject(new Error('Upload cancelled. Please try again.'));
    request.onload = () => {
      const result = request.response;

      if (request.status < 200 || request.status >= 300) {
        reject(
          new Error(typeof result?.error === 'string' ? result.error : 'Unable to upload resource.')
        );

        return;
      }

      const item = result?.item;

      if (
        !item ||
        typeof item.id !== 'string' ||
        !item.id ||
        typeof item.name !== 'string' ||
        !item.name ||
        item.audience !== audience
      ) {
        reject(new Error('Unable to confirm the upload. Please check the list before retrying.'));

        return;
      }

      resolve(item as RoleResource);
    };
    onProgress({ phase: 'uploading', loaded: 0, total: null });
    request.send(body);
  });
}
