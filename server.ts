import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';

interface PersistedAppState {
  version: string;
  lastSavedAt: string;
  integrantes: unknown[];
  lotesPropios: unknown[];
  animalesPropios: unknown[];
  ventasPropios?: unknown[];
  sociosAumento: unknown[];
  lotesAumento: unknown[];
  animalesAumento?: unknown[];
  ventasAumento?: unknown[];
  pesajes: unknown[];
  sanidadGastos: unknown[];
  tabOrders?: Record<string, string[]>;
}

interface BackupFilePayload {
  app: string;
  tipo: 'automatico' | 'manual';
  motivo: string;
  createdAt: string;
  fileName: string;
  data: PersistedAppState;
}

const PORT = Number(process.env.PORT) || 3000;
const BASE_DIR = process.cwd();
const DATA_DIR = path.resolve(
  process.env.HOTEL_GANADERO_DATA_DIR || path.join(BASE_DIR, 'datos_ganaderia')
);
const BACKUPS_DIR = path.resolve(
  process.env.HOTEL_GANADERO_BACKUPS_DIR ||
    path.join(BASE_DIR, 'respaldos_ganaderia')
);
const DATA_FILE = path.join(DATA_DIR, 'hotel_ganadero_datos.json');
const MAX_AUTO_BACKUPS = 30;
const SAFE_BACKUP_FILENAME_RE = /^respaldo_[A-Za-z0-9_.-]+\.json$/;

let lastStartupBackupMs = 0;
let lastCloseBackupMs = 0;

function ensureDirectories(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
}

function buildInitialSeed(): PersistedAppState {
  const weights = [
    228, 234, 219, 241, 226, 238, 224, 245, 230, 222, 236, 229, 243, 218, 235,
    227, 239, 231, 242, 231,
  ];
  const animales = weights.map((peso, index) => ({
    id: `L01-${String(index + 1).padStart(2, '0')}`,
    loteId: 'Lote-01',
    integranteId: 'INT-01',
    fechaIngreso: '2026-11-21',
    raza: 'Cebú Comercial',
    sexo: 'Macho',
    pesoIngresoKg: peso,
    estado: 'En Hotel',
    observaciones: 'Ingreso inicial Lote-01 — Gerardo Arisa',
  }));

  return {
    version: 'v8-pro',
    lastSavedAt: new Date().toISOString(),
    integrantes: [
      {
        id: 'INT-01',
        nombre: 'Nestor Andres Velasco Rugeles',
        tipoParentesco: 'Propio',
        notas: 'Propietario principal — Línea 1 independiente sin deudas de hotel.',
        creadoEn: '2026-11-21',
      },
    ],
    lotesPropios: [
      {
        id: 'Lote-01',
        integranteId: 'INT-01',
        fechaCompra: '2026-11-21',
        proveedor: 'Gerardo Arisa',
        categoria: 'Novillos Levante',
        cabezas: 20,
        pesoTotalKg: 4638,
        precioKg: 8500,
        fleteComision: 2100000,
        costoTotalPuesto: 41523000,
        cabezasVendidas: 0,
        ingresoNetoVenta: 0,
        observaciones: 'Lote base con 20 animales inventariados individualmente.',
      },
      {
        id: 'Lote-02',
        integranteId: 'INT-01',
        fechaCompra: '2026-11-21',
        proveedor: 'Gerardo Arisa',
        categoria: 'Novillos Levante',
        cabezas: 15,
        pesoTotalKg: 2797,
        precioKg: 8500,
        fleteComision: 2100000,
        costoTotalPuesto: 25874500,
        cabezasVendidas: 0,
        ingresoNetoVenta: 0,
        observaciones: 'Lote base Finanzas_Hotel_Ganadero_Pro_v8.',
      },
      {
        id: 'Lote-03',
        integranteId: 'INT-01',
        fechaCompra: '2026-11-21',
        proveedor: 'Gerardo Arisa',
        categoria: 'Novillos Levante',
        cabezas: 40,
        pesoTotalKg: 8000,
        precioKg: 8600,
        fleteComision: 2100000,
        costoTotalPuesto: 70900000,
        cabezasVendidas: 0,
        ingresoNetoVenta: 0,
        observaciones: 'Lote base Finanzas_Hotel_Ganadero_Pro_v8.',
      },
    ],
    animalesPropios: animales,
    ventasPropios: [],
    sociosAumento: [],
    lotesAumento: [],
    animalesAumento: [],
    ventasAumento: [],
    pesajes: [],
    sanidadGastos: [],
    tabOrders: {},
  };
}

function isValidStatePayload(input: unknown): input is PersistedAppState {
  if (!input || typeof input !== 'object') return false;
  const obj = input as Record<string, unknown>;
  return (
    Array.isArray(obj.integrantes) &&
    Array.isArray(obj.lotesPropios) &&
    Array.isArray(obj.animalesPropios)
  );
}

function normalizeState(input: PersistedAppState): PersistedAppState {
  return {
    version: typeof input.version === 'string' ? input.version : 'v8-pro',
    lastSavedAt: new Date().toISOString(),
    integrantes: input.integrantes,
    lotesPropios: input.lotesPropios,
    animalesPropios: input.animalesPropios,
    ventasPropios: Array.isArray(input.ventasPropios) ? input.ventasPropios : [],
    sociosAumento: Array.isArray(input.sociosAumento) ? input.sociosAumento : [],
    lotesAumento: Array.isArray(input.lotesAumento) ? input.lotesAumento : [],
    animalesAumento: Array.isArray(input.animalesAumento)
      ? input.animalesAumento
      : [],
    ventasAumento: Array.isArray(input.ventasAumento) ? input.ventasAumento : [],
    pesajes: Array.isArray(input.pesajes) ? input.pesajes : [],
    sanidadGastos: Array.isArray(input.sanidadGastos) ? input.sanidadGastos : [],
    tabOrders:
      input.tabOrders && typeof input.tabOrders === 'object'
        ? Object.fromEntries(
            Object.entries(input.tabOrders).filter(
              ([k, v]) => typeof k === 'string' && Array.isArray(v)
            )
          )
        : {},
  };
}

function atomicWriteJson(filePath: string, payload: unknown): void {
  ensureDirectories();
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf-8');
  fs.renameSync(tmpPath, filePath);
}

function formatTimestampForFile(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const yyyy = date.getFullYear();
  const mm = pad(date.getMonth() + 1);
  const dd = pad(date.getDate());
  const hh = pad(date.getHours());
  const mi = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  return `${yyyy}-${mm}-${dd}_${hh}-${mi}-${ss}`;
}

function slugifyMotivo(motivo: string): string {
  return (
    motivo
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 36) || 'respaldo'
  );
}

function listBackupMetadata() {
  ensureDirectories();
  const files = fs
    .readdirSync(BACKUPS_DIR)
    .filter((f) => SAFE_BACKUP_FILENAME_RE.test(f));

  const items = files
    .map((fileName) => {
      const fullPath = path.join(BACKUPS_DIR, fileName);
      try {
        const stat = fs.statSync(fullPath);
        const raw = JSON.parse(
          fs.readFileSync(fullPath, 'utf-8')
        ) as Partial<BackupFilePayload>;
        const data = (raw?.data ?? raw) as Partial<PersistedAppState>;
        return {
          fileName,
          fullPath,
          sizeBytes: stat.size,
          createdAt:
            typeof raw?.createdAt === 'string'
              ? raw.createdAt
              : stat.mtime.toISOString(),
          tipo: raw?.tipo === 'manual' ? ('manual' as const) : ('automatico' as const),
          motivo:
            typeof raw?.motivo === 'string' ? raw.motivo : 'Respaldo local',
          counts: {
            integrantes: Array.isArray(data?.integrantes)
              ? data.integrantes.length
              : 0,
            lotesPropios: Array.isArray(data?.lotesPropios)
              ? data.lotesPropios.length
              : 0,
            animalesPropios: Array.isArray(data?.animalesPropios)
              ? data.animalesPropios.length
              : 0,
            lotesAumento: Array.isArray(data?.lotesAumento)
              ? data.lotesAumento.length
              : 0,
            animalesAumento: Array.isArray(data?.animalesAumento)
              ? data.animalesAumento.length
              : 0,
            ventasAumento: Array.isArray(data?.ventasAumento)
              ? data.ventasAumento.length
              : 0,
            pesajes: Array.isArray(data?.pesajes) ? data.pesajes.length : 0,
            sanidadGastos: Array.isArray(data?.sanidadGastos)
              ? data.sanidadGastos.length
              : 0,
          },
        };
      } catch {
        return null;
      }
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return items;
}

function pruneAutoBackups(): void {
  const items = listBackupMetadata();
  const autoItems = items.filter((item) => item.tipo === 'automatico');
  if (autoItems.length <= MAX_AUTO_BACKUPS) return;

  const toDelete = autoItems.slice(MAX_AUTO_BACKUPS);
  for (const item of toDelete) {
    try {
      fs.unlinkSync(item.fullPath);
    } catch {
      // Ignorar si ya fue removido
    }
  }
}

function createDiskBackup(
  state: PersistedAppState,
  motivo: string,
  tipo: 'automatico' | 'manual',
  tag?: string
): { fileName: string; fullPath: string; createdAt: string } {
  ensureDirectories();
  const now = new Date();
  const ts = formatTimestampForFile(now);
  const suffix = slugifyMotivo(tag || motivo);
  let fileName = `respaldo_${ts}_${suffix}.json`;
  let fullPath = path.join(BACKUPS_DIR, fileName);

  // Evitar colisión si ocurren dos respaldos en el mismo segundo
  let counter = 1;
  while (fs.existsSync(fullPath)) {
    fileName = `respaldo_${ts}_${counter}_${suffix}.json`;
    fullPath = path.join(BACKUPS_DIR, fileName);
    counter++;
  }

  const payload: BackupFilePayload = {
    app: 'Hotel Ganadero — Gestión Ganadera',
    tipo,
    motivo,
    createdAt: now.toISOString(),
    fileName,
    data: state,
  };

  atomicWriteJson(fullPath, payload);
  if (tipo === 'automatico') {
    pruneAutoBackups();
  }

  return { fileName, fullPath, createdAt: payload.createdAt };
}

function readPersistedState(): { state: PersistedAppState; existed: boolean } {
  ensureDirectories();
  if (fs.existsSync(DATA_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
      if (isValidStatePayload(parsed)) {
        return { state: normalizeState(parsed), existed: true };
      }
    } catch {
      // Si el archivo principal estuviera dañado, intentar recuperar del último respaldo
      const backups = listBackupMetadata();
      for (const b of backups) {
        try {
          const raw = JSON.parse(fs.readFileSync(b.fullPath, 'utf-8'));
          const candidate = raw?.data ?? raw;
          if (isValidStatePayload(candidate)) {
            const recovered = normalizeState(candidate);
            atomicWriteJson(DATA_FILE, recovered);
            return { state: recovered, existed: true };
          }
        } catch {
          // Intentar siguiente respaldo
        }
      }
    }
  }
  const initial = buildInitialSeed();
  atomicWriteJson(DATA_FILE, initial);
  return { state: initial, existed: false };
}

async function startServer() {
  ensureDirectories();
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // Obtener estado actual desde archivo local del PC (+ respaldo de inicio)
  app.get('/api/local-storage/state', (_req: Request, res: Response) => {
    const { state, existed } = readPersistedState();
    const nowMs = Date.now();
    let startupBackup: string | null = null;
    if (nowMs - lastStartupBackupMs > 10000) {
      lastStartupBackupMs = nowMs;
      const created = createDiskBackup(
        state,
        'Respaldo automático al iniciar la aplicación',
        'automatico',
        'inicio'
      );
      startupBackup = created.fileName;
    }

    res.json({
      state,
      existed,
      startupBackup,
      paths: {
        dataFile: DATA_FILE,
        dataDir: DATA_DIR,
        backupsDir: BACKUPS_DIR,
        maxAutoBackups: MAX_AUTO_BACKUPS,
      },
    });
  });

  // Guardar estado persistente en el PC (y respaldo automático si aplica)
  app.post('/api/local-storage/state', (req: Request, res: Response) => {
    const { state: rawState, motivo, createBackup } = req.body ?? {};
    if (!isValidStatePayload(rawState)) {
      res.status(400).json({ error: 'Estructura de datos inválida.' });
      return;
    }

    const normalized = normalizeState(rawState);
    atomicWriteJson(DATA_FILE, normalized);

    let createdBackup: string | null = null;
    if (createBackup !== false) {
      const reasonText =
        typeof motivo === 'string' && motivo.trim()
          ? motivo.trim()
          : 'Guardado automático de cambios';
      const created = createDiskBackup(normalized, reasonText, 'automatico');
      createdBackup = created.fileName;
    }

    res.json({
      ok: true,
      lastSavedAt: normalized.lastSavedAt,
      createdBackup,
      backups: listBackupMetadata(),
    });
  });

  // Respaldo automático al cerrar ventana o salir
  app.post('/api/local-storage/close-backup', (req: Request, res: Response) => {
    const nowMs = Date.now();
    if (nowMs - lastCloseBackupMs < 4000) {
      res.json({ ok: true, skipped: true });
      return;
    }
    lastCloseBackupMs = nowMs;

    const rawState = req.body?.state ?? req.body;
    const stateToSave = isValidStatePayload(rawState)
      ? normalizeState(rawState)
      : readPersistedState().state;

    atomicWriteJson(DATA_FILE, stateToSave);
    const created = createDiskBackup(
      stateToSave,
      'Respaldo automático al cerrar la aplicación',
      'automatico',
      'cierre'
    );
    res.json({ ok: true, fileName: created.fileName });
  });

  // Listar respaldos en la carpeta local del PC
  app.get('/api/local-storage/backups', (_req: Request, res: Response) => {
    res.json({
      backups: listBackupMetadata(),
      paths: {
        dataFile: DATA_FILE,
        dataDir: DATA_DIR,
        backupsDir: BACKUPS_DIR,
        maxAutoBackups: MAX_AUTO_BACKUPS,
      },
    });
  });

  // Crear respaldo manual inmediato ("Respaldar ahora")
  app.post('/api/local-storage/backups', (req: Request, res: Response) => {
    const { state: rawState, motivo } = req.body ?? {};
    const stateToSave = isValidStatePayload(rawState)
      ? normalizeState(rawState)
      : readPersistedState().state;

    atomicWriteJson(DATA_FILE, stateToSave);
    const reasonText =
      typeof motivo === 'string' && motivo.trim()
        ? motivo.trim()
        : 'Respaldo manual del usuario';
    const created = createDiskBackup(stateToSave, reasonText, 'manual', 'manual');

    res.json({
      ok: true,
      created,
      backups: listBackupMetadata(),
    });
  });

  // Restaurar desde un archivo de respaldo en el PC (creando respaldo previo automático)
  app.post(
    '/api/local-storage/backups/restore',
    (req: Request, res: Response) => {
      const fileName = path.basename(String(req.body?.fileName ?? ''));
      if (!SAFE_BACKUP_FILENAME_RE.test(fileName)) {
        res.status(400).json({ error: 'Nombre de archivo de respaldo inválido.' });
        return;
      }

      const targetPath = path.join(BACKUPS_DIR, fileName);
      if (!fs.existsSync(targetPath)) {
        res.status(404).json({ error: 'No se encontró el archivo de respaldo.' });
        return;
      }

      try {
        const current = readPersistedState().state;
        createDiskBackup(
          current,
          `Respaldo automático previo a restaurar ${fileName}`,
          'automatico',
          'previo_restauracion'
        );

        const raw = JSON.parse(fs.readFileSync(targetPath, 'utf-8'));
        const candidate = raw?.data ?? raw;
        if (!isValidStatePayload(candidate)) {
          res.status(400).json({ error: 'El respaldo no contiene datos válidos.' });
          return;
        }

        const restored = normalizeState(candidate);
        atomicWriteJson(DATA_FILE, restored);

        res.json({
          ok: true,
          state: restored,
          backups: listBackupMetadata(),
        });
      } catch {
        res.status(500).json({ error: 'No se pudo restaurar el respaldo.' });
      }
    }
  );

  // Descargar un archivo de respaldo puntual al equipo
  app.get(
    '/api/local-storage/backups/:fileName/download',
    (req: Request, res: Response) => {
      const fileName = path.basename(String(req.params.fileName ?? ''));
      if (!SAFE_BACKUP_FILENAME_RE.test(fileName)) {
        res.status(400).json({ error: 'Nombre de archivo inválido.' });
        return;
      }
      const targetPath = path.join(BACKUPS_DIR, fileName);
      if (!fs.existsSync(targetPath)) {
        res.status(404).json({ error: 'Archivo no encontrado.' });
        return;
      }
      res.download(targetPath, fileName);
    }
  );

  // Eliminar un archivo de respaldo específico
  app.delete(
    '/api/local-storage/backups/:fileName',
    (req: Request, res: Response) => {
      const fileName = path.basename(String(req.params.fileName ?? ''));
      if (!SAFE_BACKUP_FILENAME_RE.test(fileName)) {
        res.status(400).json({ error: 'Nombre de archivo inválido.' });
        return;
      }
      const targetPath = path.join(BACKUPS_DIR, fileName);
      if (fs.existsSync(targetPath)) {
        fs.unlinkSync(targetPath);
      }
      res.json({ ok: true, backups: listBackupMetadata() });
    }
  );

  // Intentar abrir la carpeta de respaldos en el explorador de archivos del PC
  app.post('/api/local-storage/open-folder', (_req: Request, res: Response) => {
    ensureDirectories();
    const platform = process.platform;

    const respondFallback = () => {
      res.json({
        opened: false,
        path: BACKUPS_DIR,
        dataDir: DATA_DIR,
        message:
          'Entorno sin escritorio local directo; puedes copiar la ruta exacta o descargar cualquier copia desde la lista.',
      });
    };

    try {
      if (platform === 'win32') {
        execFile('explorer.exe', [BACKUPS_DIR], (err) => {
          if (err) {
            respondFallback();
            return;
          }
          res.json({ opened: true, path: BACKUPS_DIR, dataDir: DATA_DIR });
        });
      } else if (platform === 'darwin') {
        execFile('open', [BACKUPS_DIR], (err) => {
          if (err) {
            respondFallback();
            return;
          }
          res.json({ opened: true, path: BACKUPS_DIR, dataDir: DATA_DIR });
        });
      } else {
        // En Linux desktop intenta xdg-open; en contenedores headless responde con la ruta
        if (!process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) {
          respondFallback();
          return;
        }
        execFile('xdg-open', [BACKUPS_DIR], (err) => {
          if (err) {
            respondFallback();
            return;
          }
          res.json({ opened: true, path: BACKUPS_DIR, dataDir: DATA_DIR });
        });
      }
    } catch {
      respondFallback();
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(BASE_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const listenHost =
    process.env.LOCAL_HOST_ONLY === 'true' ? '127.0.0.1' : '0.0.0.0';
  const allowPortFallback = process.env.ALLOW_PORT_FALLBACK === 'true';

  const startListening = (candidatePort: number, attempt: number): void => {
    const srv = app.listen(candidatePort, listenHost, () => {
      const addr = srv.address();
      const activePort =
        addr && typeof addr === 'object' ? addr.port : candidatePort;
      const localUrl = `http://127.0.0.1:${activePort}`;
      if (process.env.LOCAL_HOST_ONLY === 'true') {
        try {
          ensureDirectories();
          fs.writeFileSync(path.join(DATA_DIR, '.server_url'), localUrl, 'utf-8');
        } catch {
          // Ignore non-fatal URL file write error
        }
      }
      console.log(`Hotel Ganadero listo en ${localUrl}`);
      console.log(`Datos locales: ${DATA_FILE}`);
      console.log(`Respaldos locales: ${BACKUPS_DIR}`);
    });

    srv.on('error', (err: NodeJS.ErrnoException) => {
      if (
        allowPortFallback &&
        (err.code === 'EADDRINUSE' || err.code === 'EACCES') &&
        attempt < 40
      ) {
        const nextPort = attempt === 39 ? 0 : candidatePort + 1;
        startListening(nextPort, attempt + 1);
        return;
      }
      console.error(
        `No se pudo iniciar el servidor en ${listenHost}:${candidatePort} (${err.code || err.message})`
      );
      process.exit(1);
    });
  };

  startListening(PORT, 0);
}

startServer();
