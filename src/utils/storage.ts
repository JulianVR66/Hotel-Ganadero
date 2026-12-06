import { createInitialDataState } from '../data/initialData';
import {
  AppDataState,
  DiskBackupItem,
  LocalBackupSnapshot,
  LocalStoragePaths,
} from '../types/cattle';
import { calcFleteTotal, getFletePorCabeza } from './format';

const STORAGE_DATA_KEY = 'hotel_ganadero_pro_data_v1';
const STORAGE_SNAPSHOTS_KEY = 'hotel_ganadero_pro_snapshots_v1';
const MAX_BROWSER_SNAPSHOTS = 30;
const IDB_NAME = 'HotelGanaderoDB';
const IDB_STORE = 'app_state';
const IDB_KEY = 'current';

export function hasStoredBrowserState(): boolean {
  try {
    return Boolean(localStorage.getItem(STORAGE_DATA_KEY));
  } catch {
    return false;
  }
}

function normalizeClientState(parsed: Partial<AppDataState>): AppDataState {
  const lotesPropios = Array.isArray(parsed.lotesPropios)
    ? parsed.lotesPropios.map((l) => ({
        ...l,
        raza: l.raza || 'Cebú Comercial',
        fletePorCabeza: getFletePorCabeza(l),
      }))
    : [];
  const lotesAumento = Array.isArray(parsed.lotesAumento)
    ? parsed.lotesAumento.map((l) => {
        const fletePorCab = getFletePorCabeza(l);
        const fleteTotal =
          typeof l.fleteComision === 'number' &&
          Number.isFinite(l.fleteComision) &&
          l.fleteComision >= 0
            ? l.fleteComision
            : calcFleteTotal(l.cabezas, fletePorCab);
        return {
          ...l,
          categoria: l.categoria || 'Novillos Levante',
          raza: l.raza || 'Cebú Comercial',
          fletePorCabeza: fletePorCab,
          fleteComision: fleteTotal,
        };
      })
    : [];

  return {
    version: parsed.version || 'v8-pro',
    lastSavedAt: parsed.lastSavedAt || new Date().toISOString(),
    integrantes: Array.isArray(parsed.integrantes) ? parsed.integrantes : [],
    lotesPropios,
    animalesPropios: Array.isArray(parsed.animalesPropios)
      ? parsed.animalesPropios
      : [],
    ventasPropios: Array.isArray(parsed.ventasPropios)
      ? parsed.ventasPropios
      : [],
    sociosAumento: Array.isArray(parsed.sociosAumento) ? parsed.sociosAumento : [],
    lotesAumento,
    animalesAumento: Array.isArray(parsed.animalesAumento)
      ? parsed.animalesAumento
      : [],
    ventasAumento: Array.isArray(parsed.ventasAumento)
      ? parsed.ventasAumento
      : [],
    pesajes: Array.isArray(parsed.pesajes) ? parsed.pesajes : [],
    sanidadGastos: Array.isArray(parsed.sanidadGastos)
      ? parsed.sanidadGastos.map((s) => {
          const linea =
            s.linea === 'aumento' || s.linea === 'general' ? s.linea : 'propio';
          const inferredOwner =
            s.ownerId ||
            (linea === 'propio'
              ? lotesPropios.find((l) => l.id === s.loteId)?.integranteId
              : linea === 'aumento'
              ? lotesAumento.find((l) => l.id === s.loteId)?.socioId
              : undefined);
          return {
            ...s,
            linea,
            ownerId: inferredOwner,
            loteId: s.loteId || 'SIN_LOTE',
            medioPago: s.medioPago || 'Efectivo / Caja',
          };
        })
      : [],
    tabOrders:
      parsed.tabOrders && typeof parsed.tabOrders === 'object'
        ? Object.fromEntries(
            Object.entries(parsed.tabOrders).filter(
              ([k, v]) => typeof k === 'string' && Array.isArray(v)
            )
          )
        : {},
  };
}

function writeIndexedDbState(state: AppDataState): void {
  if (typeof indexedDB === 'undefined') return;
  try {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => {
      try {
        const db = req.result;
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(state, IDB_KEY);
      } catch {
        // Silencioso
      }
    };
  } catch {
    // Silencioso
  }
}

export async function readIndexedDbState(): Promise<AppDataState | null> {
  if (typeof indexedDB === 'undefined') return null;
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => {
        try {
          const db = req.result;
          const tx = db.transaction(IDB_STORE, 'readonly');
          const getReq = tx.objectStore(IDB_STORE).get(IDB_KEY);
          getReq.onsuccess = () => {
            const val = getReq.result as Partial<AppDataState> | undefined;
            if (val && Array.isArray(val.integrantes)) {
              resolve(normalizeClientState(val));
            } else {
              resolve(null);
            }
          };
          getReq.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function loadAppState(): AppDataState {
  try {
    const raw = localStorage.getItem(STORAGE_DATA_KEY);
    if (!raw) {
      const initial = createInitialDataState();
      saveBrowserOnlyState(initial);
      return initial;
    }
    const parsed = JSON.parse(raw) as Partial<AppDataState>;
    if (
      !parsed ||
      !Array.isArray(parsed.integrantes) ||
      !Array.isArray(parsed.lotesPropios) ||
      !Array.isArray(parsed.animalesPropios)
    ) {
      const initial = createInitialDataState();
      saveBrowserOnlyState(initial);
      return initial;
    }
    return normalizeClientState(parsed);
  } catch {
    return createInitialDataState();
  }
}

export function saveBrowserOnlyState(state: AppDataState): AppDataState {
  const updated: AppDataState = {
    ...state,
    lastSavedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(STORAGE_DATA_KEY, JSON.stringify(updated));
  } catch {
    // Ignorar errores de cuota si el navegador restringe almacenamiento
  }
  writeIndexedDbState(updated);
  return updated;
}

export function saveAppState(state: AppDataState): AppDataState {
  return saveBrowserOnlyState(state);
}

export function loadSnapshots(): LocalBackupSnapshot[] {
  try {
    const raw = localStorage.getItem(STORAGE_SNAPSHOTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function createLocalSnapshot(
  state: AppDataState,
  motivo: string
): LocalBackupSnapshot[] {
  const existing = loadSnapshots();
  const snapshot: LocalBackupSnapshot = {
    id: `BKP-${Date.now()}`,
    timestamp: new Date().toISOString(),
    motivo,
    data: JSON.parse(JSON.stringify(state)) as AppDataState,
  };
  const next = [snapshot, ...existing].slice(0, MAX_BROWSER_SNAPSHOTS);
  try {
    localStorage.setItem(STORAGE_SNAPSHOTS_KEY, JSON.stringify(next));
  } catch {
    try {
      localStorage.setItem(
        STORAGE_SNAPSHOTS_KEY,
        JSON.stringify(next.slice(0, 10))
      );
    } catch {
      // Silencioso
    }
  }
  return next;
}

export function deleteLocalSnapshot(snapshotId: string): LocalBackupSnapshot[] {
  const existing = loadSnapshots();
  const next = existing.filter((s) => s.id !== snapshotId);
  try {
    localStorage.setItem(STORAGE_SNAPSHOTS_KEY, JSON.stringify(next));
  } catch {
    // Silencioso
  }
  return next;
}

export function downloadJsonBackup(state: AppDataState): void {
  const payload = {
    app: 'Hotel Ganadero — Gestión Ganadera',
    exportedAt: new Date().toISOString(),
    data: state,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
    now.getDate()
  )}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `respaldo_${stamp}_copia_local.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// --- Capa de persistencia real en archivos locales del PC (/api/local-storage/*) ---

export interface ServerInitResult {
  connected: boolean;
  existed: boolean;
  state?: AppDataState;
  startupBackup?: string | null;
  paths?: LocalStoragePaths;
}

export async function fetchServerInitialState(): Promise<ServerInitResult> {
  try {
    const res = await fetch('/api/local-storage/state', {
      cache: 'no-store',
    });
    if (!res.ok) return { connected: false, existed: false };
    const json = await res.json();
    return {
      connected: true,
      existed: Boolean(json.existed),
      state: json.state ? normalizeClientState(json.state) : undefined,
      startupBackup: json.startupBackup ?? null,
      paths: json.paths,
    };
  } catch {
    return { connected: false, existed: false };
  }
}

export async function persistStateToServer(
  state: AppDataState,
  motivo: string,
  createBackup = true
): Promise<{
  ok: boolean;
  createdBackup?: string | null;
  backups?: DiskBackupItem[];
}> {
  try {
    const res = await fetch('/api/local-storage/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ state, motivo, createBackup }),
    });
    if (!res.ok) return { ok: false };
    return await res.json();
  } catch {
    return { ok: false };
  }
}

export async function fetchDiskBackups(): Promise<{
  connected: boolean;
  backups: DiskBackupItem[];
  paths?: LocalStoragePaths;
}> {
  try {
    const res = await fetch('/api/local-storage/backups', {
      cache: 'no-store',
    });
    if (!res.ok) return { connected: false, backups: [] };
    const json = await res.json();
    return {
      connected: true,
      backups: Array.isArray(json.backups) ? json.backups : [],
      paths: json.paths,
    };
  } catch {
    return { connected: false, backups: [] };
  }
}

export async function createManualDiskBackup(
  state: AppDataState,
  motivo: string
): Promise<{
  ok: boolean;
  fileName?: string;
  backups?: DiskBackupItem[];
}> {
  try {
    const res = await fetch('/api/local-storage/backups', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ state, motivo }),
    });
    if (!res.ok) return { ok: false };
    const json = await res.json();
    return {
      ok: true,
      fileName: json.created?.fileName,
      backups: Array.isArray(json.backups) ? json.backups : undefined,
    };
  } catch {
    return { ok: false };
  }
}

export async function restoreDiskBackup(fileName: string): Promise<{
  ok: boolean;
  state?: AppDataState;
  backups?: DiskBackupItem[];
}> {
  try {
    const res = await fetch('/api/local-storage/backups/restore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName }),
    });
    if (!res.ok) return { ok: false };
    const json = await res.json();
    return {
      ok: true,
      state: json.state ? normalizeClientState(json.state) : undefined,
      backups: Array.isArray(json.backups) ? json.backups : undefined,
    };
  } catch {
    return { ok: false };
  }
}

export async function deleteDiskBackup(fileName: string): Promise<{
  ok: boolean;
  backups?: DiskBackupItem[];
}> {
  try {
    const res = await fetch(
      `/api/local-storage/backups/${encodeURIComponent(fileName)}`,
      { method: 'DELETE' }
    );
    if (!res.ok) return { ok: false };
    const json = await res.json();
    return {
      ok: true,
      backups: Array.isArray(json.backups) ? json.backups : undefined,
    };
  } catch {
    return { ok: false };
  }
}

export async function openDiskBackupsFolder(): Promise<{
  opened: boolean;
  path?: string;
  dataDir?: string;
  message?: string;
}> {
  try {
    const res = await fetch('/api/local-storage/open-folder', {
      method: 'POST',
    });
    if (!res.ok) return { opened: false };
    return await res.json();
  } catch {
    return { opened: false };
  }
}

export function downloadDiskBackupFile(fileName: string): void {
  const a = document.createElement('a');
  a.href = `/api/local-storage/backups/${encodeURIComponent(
    fileName
  )}/download`;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function sendCloseBackupBeacon(state: AppDataState): void {
  try {
    if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
      const blob = new Blob([JSON.stringify({ state })], {
        type: 'application/json',
      });
      navigator.sendBeacon('/api/local-storage/close-backup', blob);
    }
  } catch {
    // Silencioso
  }
}
