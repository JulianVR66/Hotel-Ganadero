import * as XLSX from 'xlsx';
import {
  AnimalPropio,
  AppDataState,
  EstadoAnimal,
  Integrante,
  LineaGasto,
  LineaNegocio,
  LoteAumento,
  LotePropio,
  PesajeRecord,
  SIN_LOTE_ID,
  SanidadGastoRecord,
  SexoAnimal,
  SocioAumento,
  VentaParcialPropio,
} from '../types/cattle';
import {
  calcCostoPuesto,
  calcMetricasAumento,
  calcResumenPorIntegrante,
  calcUtilidadLotePropio,
  getLineaGastoLabel,
  resolveSanidadOwnerId,
} from './format';

export type CsvSection =
  | 'propio'
  | 'animales'
  | 'ventas'
  | 'aumento'
  | 'resumen'
  | 'pesajes'
  | 'sanidad';

export interface ImportPreviewResult {
  valid: boolean;
  fileName: string;
  fileType: 'xlsx' | 'csv' | 'json';
  integrantesCount: number;
  lotesPropiosCount: number;
  animalesPropiosCount: number;
  ventasPropiosCount: number;
  sociosAumentoCount: number;
  lotesAumentoCount: number;
  pesajesCount: number;
  sanidadGastosCount: number;
  warnings: string[];
  errors: string[];
  parsedState?: AppDataState;
}

export interface ExportFileResult {
  saved: boolean;
  cancelled?: boolean;
  fileName: string;
  usedPicker?: boolean;
}

interface SavePickerWindow extends Window {
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: Array<{
      description?: string;
      accept: Record<string, string[]>;
    }>;
  }) => Promise<{
    name: string;
    createWritable: () => Promise<{
      write: (data: Blob | BufferSource | string) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
}

async function saveBlobWithPicker(
  blob: Blob,
  suggestedName: string,
  description: string,
  mimeType: string,
  extension: string
): Promise<ExportFileResult | null> {
  const win = window as SavePickerWindow;
  if (typeof win.showSaveFilePicker !== 'function') {
    return null;
  }
  try {
    const handle = await win.showSaveFilePicker({
      suggestedName,
      types: [
        {
          description,
          accept: { [mimeType]: [extension] },
        },
      ],
    });
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
    return {
      saved: true,
      fileName: handle.name || suggestedName,
      usedPicker: true,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return {
        saved: false,
        cancelled: true,
        fileName: suggestedName,
        usedPicker: true,
      };
    }
    return null;
  }
}

function normalizeHeader(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function parseLocalizedNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : fallback;
  }
  const raw = String(value ?? '').trim();
  if (!raw) return fallback;
  const cleaned = raw.replace(/[$%\s]/g, '').replace(/kg/gi, '');
  if (!cleaned) return fallback;

  if (cleaned.includes('.') && cleaned.includes(',')) {
    const normalized = cleaned.replace(/\./g, '').replace(',', '.');
    const num = Number(normalized);
    return Number.isFinite(num) ? num : fallback;
  }

  if (/^-?\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    const normalized = cleaned.replace(/\./g, '');
    const num = Number(normalized);
    return Number.isFinite(num) ? num : fallback;
  }

  if (cleaned.includes(',') && !cleaned.includes('.')) {
    const normalized = cleaned.replace(',', '.');
    const num = Number(normalized);
    return Number.isFinite(num) ? num : fallback;
  }

  const num = Number(cleaned);
  return Number.isFinite(num) ? num : fallback;
}

function parseExcelDate(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'number' && value > 20000 && value < 70000) {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed) {
      const m = String(parsed.m).padStart(2, '0');
      const d = String(parsed.d).padStart(2, '0');
      return `${parsed.y}-${m}-${d}`;
    }
  }
  const str = String(value ?? '').trim();
  if (!str) return new Date().toISOString().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    return str.slice(0, 10);
  }
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(str)) {
    const [d, m, y] = str.split('/');
    return `${y}-${m}-${d}`;
  }
  return str;
}

function getField(row: Record<string, unknown>, candidates: string[]): unknown {
  const entries = Object.entries(row);
  for (const cand of candidates) {
    const normCand = normalizeHeader(cand);
    for (const [k, v] of entries) {
      if (normalizeHeader(k) === normCand) {
        return v;
      }
    }
  }
  return undefined;
}

function getPesoBasePesaje(
  p: PesajeRecord,
  lotePropioMap: Map<string, LotePropio>,
  animalMap: Map<string, AnimalPropio>,
  loteAumentoMap: Map<string, LoteAumento>
): number {
  if (p.linea === 'propio') {
    if (p.animalId && animalMap.has(p.animalId)) {
      return animalMap.get(p.animalId)!.pesoIngresoKg;
    }
    return lotePropioMap.get(p.loteId)?.pesoTotalKg ?? 0;
  }
  return loteAumentoMap.get(p.loteId)?.pesoInicialKg ?? 0;
}

export function buildInstructionRows(): Array<Record<string, string>> {
  return [
    {
      Seccion: 'Línea 1 — Ganado Propio y de Familia',
      Regla:
        'Cada integrante recibe un ID automático (INT-01, INT-02, ...). Su contabilidad es 100% independiente. NUNCA genera deuda al dueño, abonos de hotel ni reparto de kilos.',
      Formula:
        'Costo Puesto = (Peso Total kg × Precio/kg) + Flete/Comisión | Utilidad Neta (con venta) = Ingreso Neto Venta - Costo Puesto',
    },
    {
      Seccion: 'Inventario Individual (Animales Propios)',
      Regla:
        'Cada animal registra ID/Arete, Lote, Integrante, Fecha de ingreso, Raza, Sexo (Macho, Hembra, Mixto), Peso de ingreso (kg), Estado (En Hotel, Vendido, Baja) y Observaciones.',
      Formula: 'Seguimiento individual conciliado con cada lote propio.',
    },
    {
      Seccion: 'Línea 2 — Ganado al Aumento (Sociedad)',
      Regla:
        'Cada socio tiene su ID automático (SOC-01, SOC-02, ...). Reparto por defecto del 50% sobre los kilos ganados cuando Peso Venta > 0.',
      Formula:
        'Kilos Ganados = Peso Venta - Peso Inicial | Kilos Socio = Kilos Ganados × % Socio | Kilos Finca = Kilos Ganados - Kilos Socio | Valor Bruto = Kilos Socio × Precio Venta/kg | Neto Pagar = Valor Bruto - Deducciones | Saldo = Neto Pagar - Pagos Realizados',
    },
    {
      Seccion: 'Línea 3 — Resumen Independiente',
      Regla:
        'Consolida por integrante de Ganado Propio / Familia: ID, Nombre, Tipo/Parentesco, Lotes, Cabezas Activas, Cabezas Vendidas, Kilos Ingreso, Costo Puesto, Gastos / Sanidad, Ingreso Venta y Utilidad Neta.',
      Formula: 'Sin mezclar cifras de Ganado al Aumento ni deudas de hotel.',
    },
    {
      Seccion: 'Control de Pesajes y Gastos_Sanidad',
      Regla:
        'Registra pesajes periódicos (por lote o arete) y gastos operativos/sanitarios vinculados a Ganado Propio / Familia, Ganado al Aumento (50%) o General / Finca.',
      Formula:
        'Kilos Ganados Acumulados = Peso Registrado - Peso Base de Ingreso',
    },
    {
      Seccion: 'Ventas_Detalle (Ventas Parciales por Arete)',
      Regla:
        'Registra el historial detallado de cada venta por persona, lote y arete(s). Al vender un arete pasa automáticamente a estado Vendido en Inventario Individual.',
      Formula: 'Ingreso Neto = Peso Salida (kg) × Precio Venta / kg',
    },
    {
      Seccion: 'Respaldos y Compatibilidad Excel',
      Regla:
        'Al importar un archivo .xlsx o .csv, la aplicación crea automáticamente un respaldo local previo con fecha y hora para evitar cualquier pérdida de datos.',
      Formula:
        'Hojas compatibles: Ganado Propio Familia, Animales Propios, Ganado al Aumento 50%, Resumen Independiente, Pesajes, Gastos_Sanidad, Ventas_Detalle, Instrucciones.',
    },
  ];
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function computeCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function getDosDateTime(date = new Date()): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear());
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);
  const dosTime = (hours << 11) | (minutes << 5) | seconds;
  const dosDate = ((year - 1980) << 9) | (month << 5) | day;
  return { dosTime, dosDate };
}

function createZipBlob(
  entries: Array<{ name: string; bytes: Uint8Array }>
): Blob {
  const encoder = new TextEncoder();
  const { dosTime, dosDate } = getDosDateTime();
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = entry.bytes;
    const crc = computeCrc32(data);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // store (no compression)
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localChunks.push(localHeader, data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true); // version made by
    cv.setUint16(6, 20, true); // version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 filename flag
    cv.setUint16(10, 0, true); // store
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralChunks.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  const centralSize = centralChunks.reduce((acc, c) => acc + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const blobParts: BlobPart[] = [
    ...localChunks.map((c) => new Uint8Array(c)),
    ...centralChunks.map((c) => new Uint8Array(c)),
    new Uint8Array(eocd),
  ];

  return new Blob(blobParts, { type: 'application/zip' });
}

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function buildFullWorkbook(state: AppDataState): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();

  const integranteMap = new Map(state.integrantes.map((i) => [i.id, i]));
  const socioMap = new Map(state.sociosAumento.map((s) => [s.id, s]));
  const lotePropioMap = new Map(state.lotesPropios.map((l) => [l.id, l]));
  const animalMap = new Map(state.animalesPropios.map((a) => [a.id, a]));
  const loteAumentoMap = new Map(state.lotesAumento.map((l) => [l.id, l]));

  // 1. Hoja Ganado Propio Familia
  const lotesRows: Array<Record<string, unknown>> = [];
  const integrantesConLotes = new Set<string>();

  for (const lote of state.lotesPropios) {
    const integ = integranteMap.get(lote.integranteId);
    integrantesConLotes.add(lote.integranteId);
    lotesRows.push({
      'ID Integrante': lote.integranteId,
      'Nombre Integrante': integ?.nombre ?? '',
      'Tipo / Parentesco': integ?.tipoParentesco ?? 'Propio',
      'ID Lote': lote.id,
      'Fecha Compra': lote.fechaCompra,
      Proveedor: lote.proveedor,
      Categoria: lote.categoria,
      Cabezas: lote.cabezas,
      'Peso Total (kg)': lote.pesoTotalKg,
      'Precio / kg': lote.precioKg,
      'Flete / Comision': lote.fleteComision,
      'Costo Total Puesto': lote.costoTotalPuesto,
      'Cabezas Vendidas': lote.cabezasVendidas,
      'Ingreso Neto Venta': lote.ingresoNetoVenta,
      'Utilidad Neta': calcUtilidadLotePropio(lote),
      'Fecha Venta': lote.fechaVenta ?? '',
      Comprador: lote.comprador ?? '',
      Observaciones: lote.observaciones ?? '',
    });
  }

  for (const integ of state.integrantes) {
    if (!integrantesConLotes.has(integ.id)) {
      lotesRows.push({
        'ID Integrante': integ.id,
        'Nombre Integrante': integ.nombre,
        'Tipo / Parentesco': integ.tipoParentesco,
        'ID Lote': '',
        'Fecha Compra': integ.creadoEn,
        Proveedor: '',
        Categoria: '',
        Cabezas: 0,
        'Peso Total (kg)': 0,
        'Precio / kg': 0,
        'Flete / Comision': 0,
        'Costo Total Puesto': 0,
        'Cabezas Vendidas': 0,
        'Ingreso Neto Venta': 0,
        'Utilidad Neta': 0,
        'Fecha Venta': '',
        Comprador: '',
        Observaciones: integ.notas ?? '',
      });
    }
  }

  const wsPropio = XLSX.utils.json_to_sheet(
    lotesRows.length > 0
      ? lotesRows
      : [
          {
            'ID Integrante': '',
            'Nombre Integrante': '',
            'Tipo / Parentesco': '',
            'ID Lote': '',
            'Fecha Compra': '',
            Proveedor: '',
            Categoria: '',
            Cabezas: 0,
            'Peso Total (kg)': 0,
            'Precio / kg': 0,
            'Flete / Comision': 0,
            'Costo Total Puesto': 0,
            'Cabezas Vendidas': 0,
            'Ingreso Neto Venta': 0,
            'Utilidad Neta': 0,
            'Fecha Venta': '',
            Comprador: '',
            Observaciones: '',
          },
        ]
  );
  wsPropio['!cols'] = [
    { wch: 13 },
    { wch: 30 },
    { wch: 18 },
    { wch: 11 },
    { wch: 13 },
    { wch: 18 },
    { wch: 24 },
    { wch: 10 },
    { wch: 15 },
    { wch: 14 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 13 },
    { wch: 18 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, wsPropio, 'Ganado Propio Familia');

  // 2. Hoja Animales Propios
  const animalesRows = state.animalesPropios.map((a) => ({
    'ID / Arete': a.id,
    Lote: a.loteId,
    'ID Integrante': a.integranteId,
    Integrante: integranteMap.get(a.integranteId)?.nombre ?? '',
    'Fecha Ingreso': a.fechaIngreso,
    Raza: a.raza,
    Sexo: a.sexo,
    'Peso Ingreso (kg)': a.pesoIngresoKg,
    Estado: a.estado,
    Observaciones: a.observaciones ?? '',
  }));
  const wsAnimales = XLSX.utils.json_to_sheet(
    animalesRows.length > 0
      ? animalesRows
      : [
          {
            'ID / Arete': '',
            Lote: '',
            'ID Integrante': '',
            Integrante: '',
            'Fecha Ingreso': '',
            Raza: '',
            Sexo: '',
            'Peso Ingreso (kg)': 0,
            Estado: 'En Hotel',
            Observaciones: '',
          },
        ]
  );
  wsAnimales['!cols'] = [
    { wch: 13 },
    { wch: 11 },
    { wch: 13 },
    { wch: 28 },
    { wch: 14 },
    { wch: 18 },
    { wch: 10 },
    { wch: 17 },
    { wch: 12 },
    { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, wsAnimales, 'Animales Propios');

  // 3. Hoja Ganado al Aumento 50%
  const aumentoRows: Array<Record<string, unknown>> = [];
  const sociosConLotes = new Set<string>();

  for (const lote of state.lotesAumento) {
    const socio = socioMap.get(lote.socioId);
    sociosConLotes.add(lote.socioId);
    const m = calcMetricasAumento(lote);
    aumentoRows.push({
      'ID Socio': lote.socioId,
      'Nombre Socio': socio?.nombre ?? '',
      Contacto: socio?.contacto ?? '',
      'ID Lote': lote.id,
      'Fecha Ingreso': lote.fechaIngreso,
      Categoria: lote.categoria || 'Novillos Levante',
      'Descripcion Lote': lote.descripcionLote,
      Cabezas: lote.cabezas,
      'Peso Inicial (kg)': lote.pesoInicialKg,
      'Peso Venta (kg)': lote.pesoVentaKg,
      'Precio Venta / kg': lote.precioVentaKg,
      '% Socio': lote.porcentajeSocio,
      'Kilos Ganados': m.kilosGanados,
      'Kilos Socio': m.kilosSocio,
      'Kilos Finca': m.kilosFinca,
      'Valor Bruto Socio': m.valorBrutoSocio,
      Deducciones: m.deducciones,
      'Neto a Pagar Socio': m.netoPagarSocio,
      'Pagos Realizados': m.pagosRealizados,
      'Saldo Pendiente': m.saldoPendiente,
      'Fecha Liquidacion': lote.fechaLiquidacion ?? '',
      Observaciones: lote.observaciones ?? '',
    });
  }

  for (const socio of state.sociosAumento) {
    if (!sociosConLotes.has(socio.id)) {
      aumentoRows.push({
        'ID Socio': socio.id,
        'Nombre Socio': socio.nombre,
        Contacto: socio.contacto ?? '',
        'ID Lote': '',
        'Fecha Ingreso': socio.creadoEn,
        Categoria: '',
        'Descripcion Lote': '',
        Cabezas: 0,
        'Peso Inicial (kg)': 0,
        'Peso Venta (kg)': 0,
        'Precio Venta / kg': 0,
        '% Socio': socio.porcentajeDefault,
        'Kilos Ganados': 0,
        'Kilos Socio': 0,
        'Kilos Finca': 0,
        'Valor Bruto Socio': 0,
        Deducciones: 0,
        'Neto a Pagar Socio': 0,
        'Pagos Realizados': 0,
        'Saldo Pendiente': 0,
        'Fecha Liquidacion': '',
        Observaciones: socio.notas ?? '',
      });
    }
  }

  const wsAumento = XLSX.utils.json_to_sheet(
    aumentoRows.length > 0
      ? aumentoRows
      : [
          {
            'ID Socio': '',
            'Nombre Socio': '',
            Contacto: '',
            'ID Lote': '',
            'Fecha Ingreso': '',
            Categoria: '',
            'Descripcion Lote': '',
            Cabezas: 0,
            'Peso Inicial (kg)': 0,
            'Peso Venta (kg)': 0,
            'Precio Venta / kg': 0,
            '% Socio': 50,
            'Kilos Ganados': 0,
            'Kilos Socio': 0,
            'Kilos Finca': 0,
            'Valor Bruto Socio': 0,
            Deducciones: 0,
            'Neto a Pagar Socio': 0,
            'Pagos Realizados': 0,
            'Saldo Pendiente': 0,
            'Fecha Liquidacion': '',
            Observaciones: '',
          },
        ]
  );
  wsAumento['!cols'] = [
    { wch: 11 },
    { wch: 26 },
    { wch: 18 },
    { wch: 11 },
    { wch: 13 },
    { wch: 24 },
    { wch: 24 },
    { wch: 10 },
    { wch: 16 },
    { wch: 15 },
    { wch: 16 },
    { wch: 10 },
    { wch: 14 },
    { wch: 13 },
    { wch: 13 },
    { wch: 18 },
    { wch: 14 },
    { wch: 18 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 26 },
  ];
  XLSX.utils.book_append_sheet(wb, wsAumento, 'Ganado al Aumento 50%');

  // 4. Hoja Resumen Independiente
  const resumen = calcResumenPorIntegrante(
    state.integrantes,
    state.lotesPropios,
    state.animalesPropios,
    state.sanidadGastos
  );
  const resumenRows: Array<Record<string, unknown>> = resumen.map((r) => ({
    ID: r.id,
    Nombre: r.nombre,
    'Tipo / Parentesco': r.tipoParentesco,
    Lotes: r.lotes,
    'Cabezas Activas': r.cabezasActivas,
    'Cabezas Vendidas': r.cabezasVendidas,
    'Kilos de Ingreso': r.kilosIngreso,
    'Costo Puesto': r.costoPuesto,
    'Gastos / Sanidad': r.gastosSanidad,
    'Ingreso por Venta': r.ingresoVenta,
    'Utilidad Neta': r.utilidadNeta,
  }));
  resumenRows.push({
    ID: 'TOTAL',
    Nombre: 'Consolidado Ganado Propio / Familia',
    'Tipo / Parentesco': '-',
    Lotes: resumen.reduce((s, r) => s + r.lotes, 0),
    'Cabezas Activas': resumen.reduce((s, r) => s + r.cabezasActivas, 0),
    'Cabezas Vendidas': resumen.reduce((s, r) => s + r.cabezasVendidas, 0),
    'Kilos de Ingreso': resumen.reduce((s, r) => s + r.kilosIngreso, 0),
    'Costo Puesto': resumen.reduce((s, r) => s + r.costoPuesto, 0),
    'Gastos / Sanidad': resumen.reduce((s, r) => s + r.gastosSanidad, 0),
    'Ingreso por Venta': resumen.reduce((s, r) => s + r.ingresoVenta, 0),
    'Utilidad Neta': resumen.reduce((s, r) => s + r.utilidadNeta, 0),
  });
  const wsResumen = XLSX.utils.json_to_sheet(resumenRows);
  wsResumen['!cols'] = [
    { wch: 11 },
    { wch: 30 },
    { wch: 18 },
    { wch: 9 },
    { wch: 16 },
    { wch: 17 },
    { wch: 17 },
    { wch: 16 },
    { wch: 17 },
    { wch: 18 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsResumen, 'Resumen Independiente');

  // 5. Hoja Pesajes
  const pesajesRows = state.pesajes.map((p) => {
    const pesoBase = getPesoBasePesaje(
      p,
      lotePropioMap,
      animalMap,
      loteAumentoMap
    );
    const propietario =
      p.linea === 'propio'
        ? integranteMap.get(lotePropioMap.get(p.loteId)?.integranteId ?? '')
            ?.nombre ?? ''
        : socioMap.get(loteAumentoMap.get(p.loteId)?.socioId ?? '')?.nombre ??
          '';
    return {
      Linea: p.linea === 'propio' ? 'Ganado Propio / Familia' : 'Ganado al Aumento',
      'ID Pesaje': p.id,
      Lote: p.loteId,
      'Arete / Animal': p.animalId ?? '',
      'Integrante / Socio': propietario,
      Fecha: p.fecha,
      Cabezas: p.cabezasPesadas,
      'Peso Registrado (kg)': p.pesoTotalKg,
      'Peso Base (kg)': pesoBase,
      'Kilos Ganados Acum.': Number((p.pesoTotalKg - pesoBase).toFixed(1)),
      Observaciones: p.observaciones ?? '',
    };
  });
  const wsPesajes = XLSX.utils.json_to_sheet(
    pesajesRows.length > 0
      ? pesajesRows
      : [
          {
            Linea: '',
            'ID Pesaje': '',
            Lote: '',
            'Arete / Animal': '',
            'Integrante / Socio': '',
            Fecha: '',
            Cabezas: 0,
            'Peso Registrado (kg)': 0,
            'Peso Base (kg)': 0,
            'Kilos Ganados Acum.': 0,
            Observaciones: '',
          },
        ]
  );
  wsPesajes['!cols'] = [
    { wch: 24 },
    { wch: 12 },
    { wch: 11 },
    { wch: 15 },
    { wch: 28 },
    { wch: 13 },
    { wch: 10 },
    { wch: 20 },
    { wch: 16 },
    { wch: 20 },
    { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, wsPesajes, 'Pesajes');

  // 6. Hoja dedicada Gastos_Sanidad
  const sanidadRows = state.sanidadGastos.map((s) => {
    const ownerId = resolveSanidadOwnerId(
      s,
      state.lotesPropios,
      state.lotesAumento
    );
    const ownerName =
      s.linea === 'propio'
        ? integranteMap.get(ownerId ?? '')?.nombre ?? ownerId ?? ''
        : s.linea === 'aumento'
        ? socioMap.get(ownerId ?? '')?.nombre ?? ownerId ?? ''
        : 'General / Finca';
    return {
      'ID Registro': s.id,
      Fecha: s.fecha,
      Linea: getLineaGastoLabel(s.linea),
      'ID Integrante / Socio': ownerId ?? '',
      'Integrante / Socio': ownerName,
      Lote: s.loteId === SIN_LOTE_ID ? 'Sin lote específico' : s.loteId,
      'Animal / Arete': s.animalId ?? '',
      'Rubro / Categoria': s.tipo,
      'Producto / Detalle': s.productoDetalle,
      Cabezas: s.cabezasTratadas,
      'Proxima Aplicacion': s.proximaAplicacion ?? '',
      'Valor / Monto': s.costoTotal,
      'Medio de Pago': s.medioPago ?? 'Efectivo / Caja',
      Observaciones: s.observaciones ?? '',
    };
  });
  const wsSanidad = XLSX.utils.json_to_sheet(
    sanidadRows.length > 0
      ? sanidadRows
      : [
          {
            'ID Registro': '',
            Fecha: '',
            Linea: '',
            'ID Integrante / Socio': '',
            'Integrante / Socio': '',
            Lote: '',
            'Animal / Arete': '',
            'Rubro / Categoria': '',
            'Producto / Detalle': '',
            Cabezas: 0,
            'Proxima Aplicacion': '',
            'Valor / Monto': 0,
            'Medio de Pago': '',
            Observaciones: '',
          },
        ]
  );
  wsSanidad['!cols'] = [
    { wch: 12 },
    { wch: 13 },
    { wch: 24 },
    { wch: 18 },
    { wch: 28 },
    { wch: 18 },
    { wch: 15 },
    { wch: 26 },
    { wch: 30 },
    { wch: 10 },
    { wch: 17 },
    { wch: 15 },
    { wch: 22 },
    { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSanidad, 'Gastos_Sanidad');

  // 7. Hoja dedicada Ventas_Detalle
  const ventasRows = state.ventasPropios.map((v) => ({
    'ID Venta': v.id,
    Fecha: v.fecha,
    'ID Integrante': v.integranteId,
    'Nombre Integrante': integranteMap.get(v.integranteId)?.nombre ?? '',
    Lote: v.loteId,
    'Arete / Detalle': v.areteDetalle,
    Cabezas: v.cabezas,
    'Peso Salida (kg)': v.pesoSalidaKg,
    'Precio Venta / kg': v.precioVentaKg,
    'Ingreso Neto': v.ingresoNeto,
    Comprador: v.comprador ?? '',
    Observaciones: v.observaciones ?? '',
  }));
  const wsVentas = XLSX.utils.json_to_sheet(
    ventasRows.length > 0
      ? ventasRows
      : [
          {
            'ID Venta': '',
            Fecha: '',
            'ID Integrante': '',
            'Nombre Integrante': '',
            Lote: '',
            'Arete / Detalle': '',
            Cabezas: 0,
            'Peso Salida (kg)': 0,
            'Precio Venta / kg': 0,
            'Ingreso Neto': 0,
            Comprador: '',
            Observaciones: '',
          },
        ]
  );
  wsVentas['!cols'] = [
    { wch: 11 },
    { wch: 13 },
    { wch: 14 },
    { wch: 28 },
    { wch: 11 },
    { wch: 24 },
    { wch: 10 },
    { wch: 16 },
    { wch: 17 },
    { wch: 16 },
    { wch: 22 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, wsVentas, 'Ventas_Detalle');

  // 8. Hoja Instrucciones
  const wsInstrucciones = XLSX.utils.json_to_sheet(buildInstructionRows());
  wsInstrucciones['!cols'] = [{ wch: 34 }, { wch: 68 }, { wch: 68 }];
  XLSX.utils.book_append_sheet(wb, wsInstrucciones, 'Instrucciones');

  return wb;
}

export async function exportToXlsx(
  state: AppDataState
): Promise<ExportFileResult> {
  const wb = buildFullWorkbook(state);
  const datePart = new Date().toISOString().slice(0, 10);
  const fileName = `Finanzas_Hotel_Ganadero_${datePart}.xlsx`;
  const xlsxBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  const xlsxMime =
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const blob = new Blob([xlsxBuffer], { type: xlsxMime });

  const pickerRes = await saveBlobWithPicker(
    blob,
    fileName,
    'Libro de Excel (.xlsx)',
    xlsxMime,
    '.xlsx'
  );
  if (pickerRes) {
    return pickerRes;
  }

  XLSX.writeFile(wb, fileName);
  return { saved: true, fileName, usedPicker: false };
}

function buildSectionWorksheet(
  section: CsvSection,
  state: AppDataState
): { ws: XLSX.WorkSheet; sheetName: string; fileStem: string } {
  const integranteMap = new Map(state.integrantes.map((i) => [i.id, i]));
  const socioMap = new Map(state.sociosAumento.map((s) => [s.id, s]));
  const lotePropioMap = new Map(state.lotesPropios.map((l) => [l.id, l]));
  const animalMap = new Map(state.animalesPropios.map((a) => [a.id, a]));
  const loteAumentoMap = new Map(state.lotesAumento.map((l) => [l.id, l]));
  let rows: Array<Record<string, unknown>> = [];
  let sheetName = 'Datos';
  let fileStem = `Hotel_Ganadero_${section}`;

  if (section === 'propio') {
    sheetName = 'Ganado Propio Familia';
    fileStem = 'Hotel_Ganadero_Propio_Lotes';
    rows = state.lotesPropios.map((l) => ({
      'ID Integrante': l.integranteId,
      'Nombre Integrante': integranteMap.get(l.integranteId)?.nombre ?? '',
      'Tipo / Parentesco':
        integranteMap.get(l.integranteId)?.tipoParentesco ?? 'Propio',
      'ID Lote': l.id,
      'Fecha Compra': l.fechaCompra,
      Proveedor: l.proveedor,
      Categoria: l.categoria,
      Cabezas: l.cabezas,
      'Peso Total (kg)': l.pesoTotalKg,
      'Precio / kg': l.precioKg,
      'Flete / Comision': l.fleteComision,
      'Costo Total Puesto': l.costoTotalPuesto,
      'Cabezas Vendidas': l.cabezasVendidas,
      'Ingreso Neto Venta': l.ingresoNetoVenta,
      'Utilidad Neta': calcUtilidadLotePropio(l),
      'Fecha Venta': l.fechaVenta ?? '',
      Comprador: l.comprador ?? '',
      Observaciones: l.observaciones ?? '',
    }));
  } else if (section === 'animales') {
    sheetName = 'Animales Propios';
    fileStem = 'Hotel_Ganadero_Inventario_Aretes';
    rows = state.animalesPropios.map((a) => ({
      'ID / Arete': a.id,
      Lote: a.loteId,
      'ID Integrante': a.integranteId,
      Integrante: integranteMap.get(a.integranteId)?.nombre ?? '',
      'Fecha Ingreso': a.fechaIngreso,
      Raza: a.raza,
      Sexo: a.sexo,
      'Peso Ingreso (kg)': a.pesoIngresoKg,
      Estado: a.estado,
      Observaciones: a.observaciones ?? '',
    }));
  } else if (section === 'aumento') {
    sheetName = 'Ganado al Aumento 50%';
    fileStem = 'Hotel_Ganadero_Aumento_50';
    rows = state.lotesAumento.map((l) => {
      const m = calcMetricasAumento(l);
      return {
        'ID Socio': l.socioId,
        'Nombre Socio': socioMap.get(l.socioId)?.nombre ?? '',
        'ID Lote': l.id,
        'Fecha Ingreso': l.fechaIngreso,
        Categoria: l.categoria || 'Novillos Levante',
        'Descripcion Lote': l.descripcionLote,
        Cabezas: l.cabezas,
        'Peso Inicial (kg)': l.pesoInicialKg,
        'Peso Venta (kg)': l.pesoVentaKg,
        'Precio Venta / kg': l.precioVentaKg,
        '% Socio': l.porcentajeSocio,
        'Kilos Ganados': m.kilosGanados,
        'Kilos Socio': m.kilosSocio,
        'Kilos Finca': m.kilosFinca,
        'Valor Bruto Socio': m.valorBrutoSocio,
        Deducciones: m.deducciones,
        'Neto a Pagar Socio': m.netoPagarSocio,
        'Pagos Realizados': m.pagosRealizados,
        'Saldo Pendiente': m.saldoPendiente,
        Observaciones: l.observaciones ?? '',
      };
    });
  } else if (section === 'pesajes') {
    sheetName = 'Pesajes';
    fileStem = 'Hotel_Ganadero_Pesajes';
    rows = state.pesajes.map((p) => {
      const pesoBase = getPesoBasePesaje(
        p,
        lotePropioMap,
        animalMap,
        loteAumentoMap
      );
      return {
        Linea:
          p.linea === 'propio'
            ? 'Ganado Propio / Familia'
            : 'Ganado al Aumento',
        'ID Pesaje': p.id,
        Lote: p.loteId,
        'Arete / Animal': p.animalId ?? '',
        Fecha: p.fecha,
        Cabezas: p.cabezasPesadas,
        'Peso Registrado (kg)': p.pesoTotalKg,
        'Peso Base (kg)': pesoBase,
        'Kilos Ganados Acum.': Number((p.pesoTotalKg - pesoBase).toFixed(1)),
        Observaciones: p.observaciones ?? '',
      };
    });
  } else if (section === 'sanidad') {
    sheetName = 'Gastos_Sanidad';
    fileStem = 'Hotel_Ganadero_Gastos_Sanidad';
    rows = state.sanidadGastos.map((s) => {
      const ownerId = resolveSanidadOwnerId(
        s,
        state.lotesPropios,
        state.lotesAumento
      );
      const ownerName =
        s.linea === 'propio'
          ? integranteMap.get(ownerId ?? '')?.nombre ?? ownerId ?? ''
          : s.linea === 'aumento'
          ? socioMap.get(ownerId ?? '')?.nombre ?? ownerId ?? ''
          : 'General / Finca';
      return {
        'ID Registro': s.id,
        Fecha: s.fecha,
        Linea: getLineaGastoLabel(s.linea),
        'ID Integrante / Socio': ownerId ?? '',
        'Integrante / Socio': ownerName,
        Lote: s.loteId === SIN_LOTE_ID ? 'Sin lote específico' : s.loteId,
        'Animal / Arete': s.animalId ?? '',
        'Rubro / Categoria': s.tipo,
        'Producto / Detalle': s.productoDetalle,
        Cabezas: s.cabezasTratadas,
        'Proxima Aplicacion': s.proximaAplicacion ?? '',
        'Valor / Monto': s.costoTotal,
        'Medio de Pago': s.medioPago ?? 'Efectivo / Caja',
        Observaciones: s.observaciones ?? '',
      };
    });
  } else if (section === 'ventas') {
    sheetName = 'Ventas_Detalle';
    fileStem = 'Hotel_Ganadero_Ventas_Detalle';
    rows = state.ventasPropios.map((v) => ({
      'ID Venta': v.id,
      Fecha: v.fecha,
      'ID Integrante': v.integranteId,
      'Nombre Integrante': integranteMap.get(v.integranteId)?.nombre ?? '',
      Lote: v.loteId,
      'Arete / Detalle': v.areteDetalle,
      Cabezas: v.cabezas,
      'Peso Salida (kg)': v.pesoSalidaKg,
      'Precio Venta / kg': v.precioVentaKg,
      'Ingreso Neto': v.ingresoNeto,
      Comprador: v.comprador ?? '',
      Observaciones: v.observaciones ?? '',
    }));
  } else {
    sheetName = 'Resumen Independiente';
    fileStem = 'Hotel_Ganadero_Resumen';
    const resumen = calcResumenPorIntegrante(
      state.integrantes,
      state.lotesPropios,
      state.animalesPropios,
      state.sanidadGastos
    );
    rows = resumen.map((r) => ({
      ID: r.id,
      Nombre: r.nombre,
      'Tipo / Parentesco': r.tipoParentesco,
      Lotes: r.lotes,
      'Cabezas Activas': r.cabezasActivas,
      'Cabezas Vendidas': r.cabezasVendidas,
      'Kilos de Ingreso': r.kilosIngreso,
      'Costo Puesto': r.costoPuesto,
      'Gastos / Sanidad': r.gastosSanidad,
      'Ingreso por Venta': r.ingresoVenta,
      'Utilidad Neta': r.utilidadNeta,
    }));
  }

  const emptyHeadersBySection: Record<CsvSection, string[]> = {
    propio: [
      'ID Integrante',
      'Nombre Integrante',
      'Tipo / Parentesco',
      'ID Lote',
      'Fecha Compra',
      'Proveedor',
      'Categoria',
      'Cabezas',
      'Peso Total (kg)',
      'Precio / kg',
      'Flete / Comision',
      'Costo Total Puesto',
      'Cabezas Vendidas',
      'Ingreso Neto Venta',
      'Utilidad Neta',
      'Fecha Venta',
      'Comprador',
      'Observaciones',
    ],
    animales: [
      'ID / Arete',
      'Lote',
      'ID Integrante',
      'Integrante',
      'Fecha Ingreso',
      'Raza',
      'Sexo',
      'Peso Ingreso (kg)',
      'Estado',
      'Observaciones',
    ],
    ventas: [
      'ID Venta',
      'Fecha',
      'ID Integrante',
      'Nombre Integrante',
      'Lote',
      'Arete / Detalle',
      'Cabezas',
      'Peso Salida (kg)',
      'Precio Venta / kg',
      'Ingreso Neto',
      'Comprador',
      'Observaciones',
    ],
    aumento: [
      'ID Socio',
      'Nombre Socio',
      'ID Lote',
      'Fecha Ingreso',
      'Categoria',
      'Descripcion Lote',
      'Cabezas',
      'Peso Inicial (kg)',
      'Peso Venta (kg)',
      'Precio Venta / kg',
      '% Socio',
      'Kilos Ganados',
      'Kilos Socio',
      'Kilos Finca',
      'Valor Bruto Socio',
      'Deducciones',
      'Neto a Pagar Socio',
      'Pagos Realizados',
      'Saldo Pendiente',
      'Observaciones',
    ],
    pesajes: [
      'Linea',
      'ID Pesaje',
      'Lote',
      'Arete / Animal',
      'Fecha',
      'Cabezas',
      'Peso Registrado (kg)',
      'Peso Base (kg)',
      'Kilos Ganados Acum.',
      'Observaciones',
    ],
    sanidad: [
      'ID Registro',
      'Fecha',
      'Linea',
      'ID Integrante / Socio',
      'Integrante / Socio',
      'Lote',
      'Animal / Arete',
      'Rubro / Categoria',
      'Producto / Detalle',
      'Cabezas',
      'Proxima Aplicacion',
      'Valor / Monto',
      'Medio de Pago',
      'Observaciones',
    ],
    resumen: [
      'ID',
      'Nombre',
      'Tipo / Parentesco',
      'Lotes',
      'Cabezas Activas',
      'Cabezas Vendidas',
      'Kilos de Ingreso',
      'Costo Puesto',
      'Gastos / Sanidad',
      'Ingreso por Venta',
      'Utilidad Neta',
    ],
  };

  const ws =
    rows.length > 0
      ? XLSX.utils.json_to_sheet(rows)
      : XLSX.utils.aoa_to_sheet([emptyHeadersBySection[section]]);

  if (rows.length > 0) {
    const colKeys = Object.keys(rows[0]);
    ws['!cols'] = colKeys.map((k) => ({
      wch: Math.max(14, Math.min(34, k.length + 6)),
    }));
  }

  return { ws, sheetName, fileStem };
}

export async function exportSectionToXlsx(
  section: CsvSection,
  state: AppDataState
): Promise<ExportFileResult> {
  const { ws, sheetName, fileStem } = buildSectionWorksheet(section, state);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));

  const datePart = new Date().toISOString().slice(0, 10);
  const fileName = `${fileStem}_${datePart}.xlsx`;
  const xlsxMime =
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const xlsxBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([xlsxBuffer], { type: xlsxMime });

  const pickerRes = await saveBlobWithPicker(
    blob,
    fileName,
    'Libro de Excel (.xlsx)',
    xlsxMime,
    '.xlsx'
  );
  if (pickerRes) {
    return pickerRes;
  }

  XLSX.writeFile(wb, fileName);
  return { saved: true, fileName, usedPicker: false };
}

export async function exportSectionToCsv(
  section: CsvSection,
  state: AppDataState
): Promise<ExportFileResult> {
  const { ws, fileStem } = buildSectionWorksheet(section, state);
  const csv = XLSX.utils.sheet_to_csv(ws);
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const datePart = new Date().toISOString().slice(0, 10);
  const fileName = `${fileStem}_${datePart}.csv`;
  const url = URL.createObjectURL(blob);
  const pickerRes = await saveBlobWithPicker(
    blob,
    fileName,
    'Archivo CSV (.csv)',
    'text/csv',
    '.csv'
  );
  if (pickerRes) {
    URL.revokeObjectURL(url);
    return pickerRes;
  }

  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return { saved: true, fileName, usedPicker: false };
}

function buildAllCsvZipEntries(
  state: AppDataState
): Array<{ name: string; bytes: Uint8Array }> {
  const encoder = new TextEncoder();
  const sections: Array<{ section: CsvSection; fileName: string }> = [
    { section: 'propio', fileName: '01_Ganado_Propio_Familia.csv' },
    { section: 'animales', fileName: '02_Animales_Propios_Aretes.csv' },
    { section: 'ventas', fileName: '03_Ventas_Detalle.csv' },
    { section: 'aumento', fileName: '04_Ganado_al_Aumento_50.csv' },
    { section: 'pesajes', fileName: '05_Pesajes.csv' },
    { section: 'sanidad', fileName: '06_Gastos_Sanidad.csv' },
    { section: 'resumen', fileName: '07_Resumen_Independiente.csv' },
  ];

  const entries = sections.map(({ section, fileName }) => {
    const { ws } = buildSectionWorksheet(section, state);
    const csv = XLSX.utils.sheet_to_csv(ws);
    return {
      name: fileName,
      bytes: encoder.encode('\uFEFF' + csv),
    };
  });

  const wsInstrucciones = XLSX.utils.json_to_sheet(buildInstructionRows());
  entries.push({
    name: '08_Instrucciones.csv',
    bytes: encoder.encode('\uFEFF' + XLSX.utils.sheet_to_csv(wsInstrucciones)),
  });

  return entries;
}

export async function exportAllCsvZip(
  state: AppDataState
): Promise<ExportFileResult> {
  const datePart = new Date().toISOString().slice(0, 10);
  const fileName = `Hotel_Ganadero_Todos_CSV_${datePart}.zip`;
  const zipBlob = createZipBlob(buildAllCsvZipEntries(state));

  const pickerRes = await saveBlobWithPicker(
    zipBlob,
    fileName,
    'Archivo comprimido ZIP con tablas CSV (.zip)',
    'application/zip',
    '.zip'
  );
  if (pickerRes) {
    return pickerRes;
  }

  triggerBlobDownload(zipBlob, fileName);
  return { saved: true, fileName, usedPicker: false };
}

export async function exportAllCompleteBundleZip(
  state: AppDataState
): Promise<ExportFileResult> {
  const datePart = new Date().toISOString().slice(0, 10);
  const fileName = `Hotel_Ganadero_Archivos_Completos_${datePart}.zip`;
  const encoder = new TextEncoder();

  const wb = buildFullWorkbook(state);
  const xlsxBuffer = XLSX.write(wb, {
    bookType: 'xlsx',
    type: 'array',
  }) as ArrayBuffer;

  const csvEntries = buildAllCsvZipEntries(state).map((entry) => ({
    name: `csv_por_tabla/${entry.name}`,
    bytes: entry.bytes,
  }));

  const jsonBytes = encoder.encode(JSON.stringify(state, null, 2));

  const zipBlob = createZipBlob([
    {
      name: `Finanzas_Hotel_Ganadero_${datePart}.xlsx`,
      bytes: new Uint8Array(xlsxBuffer),
    },
    ...csvEntries,
    {
      name: `respaldo_completo/hotel_ganadero_datos_${datePart}.json`,
      bytes: jsonBytes,
    },
  ]);

  const pickerRes = await saveBlobWithPicker(
    zipBlob,
    fileName,
    'Paquete completo Excel y CSV (.zip)',
    'application/zip',
    '.zip'
  );
  if (pickerRes) {
    return pickerRes;
  }

  triggerBlobDownload(zipBlob, fileName);
  return { saved: true, fileName, usedPicker: false };
}

function parsePropioSheetRows(
  rows: Array<Record<string, unknown>>,
  warnings: string[]
): { integrantes: Integrante[]; lotes: LotePropio[] } {
  const integrantesMap = new Map<string, Integrante>();
  const lotes: LotePropio[] = [];

  rows.forEach((row, idx) => {
    const integranteIdRaw = String(
      getField(row, ['ID Integrante', 'Integrante ID', 'ID_Integrante', 'ID']) ??
        ''
    ).trim();
    const nombreIntegranteRaw = String(
      getField(row, [
        'Nombre Integrante',
        'Integrante',
        'Nombre',
        'Propietario',
      ]) ?? ''
    ).trim();
    const tipoParentescoRaw = String(
      getField(row, ['Tipo / Parentesco', 'Tipo', 'Parentesco']) ?? 'Propio'
    ).trim();
    const loteIdRaw = String(
      getField(row, ['ID Lote', 'Lote', 'Codigo Lote']) ?? ''
    ).trim();

    if (!integranteIdRaw && !nombreIntegranteRaw && !loteIdRaw) {
      return;
    }

    const integId =
      integranteIdRaw ||
      `INT-${String(integrantesMap.size + 1).padStart(2, '0')}`;
    if (!integrantesMap.has(integId)) {
      integrantesMap.set(integId, {
        id: integId,
        nombre: nombreIntegranteRaw || `Integrante ${integId}`,
        tipoParentesco: tipoParentescoRaw || 'Propio',
        creadoEn: parseExcelDate(getField(row, ['Fecha Compra', 'Fecha'])),
      });
    }

    const cabezas = Math.max(
      0,
      Math.round(parseLocalizedNumber(getField(row, ['Cabezas', 'Cantidad'])))
    );
    const pesoTotalKg = Math.max(
      0,
      parseLocalizedNumber(
        getField(row, [
          'Peso Total (kg)',
          'Peso Total',
          'Peso kg',
          'Kilos',
          'Peso',
        ])
      )
    );
    const precioKg = Math.max(
      0,
      parseLocalizedNumber(
        getField(row, ['Precio / kg', 'Precio/kg', 'Precio kg', 'Precio'])
      )
    );
    const fleteComision = Math.max(
      0,
      parseLocalizedNumber(
        getField(row, [
          'Flete / Comision',
          'Flete/Comision',
          'Flete',
          'Comision',
        ])
      )
    );
    const costoRaw = parseLocalizedNumber(
      getField(row, ['Costo Total Puesto', 'Costo Puesto', 'Costo Total']),
      -1
    );
    const costoTotalPuesto =
      costoRaw >= 0
        ? Math.round(costoRaw)
        : calcCostoPuesto(pesoTotalKg, precioKg, fleteComision);
    const cabezasVendidas = Math.max(
      0,
      Math.round(
        parseLocalizedNumber(getField(row, ['Cabezas Vendidas', 'Vendidas']))
      )
    );
    const ingresoNetoVenta = Math.max(
      0,
      Math.round(
        parseLocalizedNumber(
          getField(row, ['Ingreso Neto Venta', 'Ingreso Venta', 'Venta Neta'])
        )
      )
    );

    if (loteIdRaw || cabezas > 0 || pesoTotalKg > 0 || costoTotalPuesto > 0) {
      const loteId =
        loteIdRaw || `Lote-${String(lotes.length + 1).padStart(2, '0')}`;
      if (cabezasVendidas > cabezas && cabezas > 0) {
        warnings.push(
          `Fila ${idx + 2} (Lote ${loteId}): Cabezas vendidas (${cabezasVendidas}) supera cabezas compradas (${cabezas}).`
        );
      }
      lotes.push({
        id: loteId,
        integranteId: integId,
        fechaCompra: parseExcelDate(getField(row, ['Fecha Compra', 'Fecha'])),
        proveedor:
          String(getField(row, ['Proveedor']) ?? 'Sin especificar').trim() ||
          'Sin especificar',
        categoria:
          String(
            getField(row, ['Categoria', 'Tipo Ganado']) ?? 'Novillos Levante'
          ).trim() || 'Novillos Levante',
        cabezas,
        pesoTotalKg,
        precioKg,
        fleteComision,
        costoTotalPuesto,
        cabezasVendidas,
        ingresoNetoVenta,
        fechaVenta:
          String(getField(row, ['Fecha Venta']) ?? '').trim() || undefined,
        comprador:
          String(getField(row, ['Comprador']) ?? '').trim() || undefined,
        observaciones:
          String(getField(row, ['Observaciones', 'Notas']) ?? '').trim() ||
          undefined,
      });
    }
  });

  return {
    integrantes: Array.from(integrantesMap.values()),
    lotes,
  };
}

function parseAnimalesSheetRows(
  rows: Array<Record<string, unknown>>
): AnimalPropio[] {
  const animales: AnimalPropio[] = [];
  rows.forEach((row, idx) => {
    const idRaw = String(
      getField(row, ['ID / Arete', 'Arete', 'ID Animal', 'ID']) ?? ''
    ).trim();
    const loteRaw = String(getField(row, ['Lote', 'ID Lote']) ?? '').trim();
    if (!idRaw && !loteRaw) return;

    const estadoRaw = String(getField(row, ['Estado']) ?? 'En Hotel').trim();
    let estado: EstadoAnimal = 'En Hotel';
    if (/vendid/i.test(estadoRaw)) estado = 'Vendido';
    else if (/baja|muert|descart/i.test(estadoRaw)) estado = 'Baja';

    const sexoRaw = String(getField(row, ['Sexo']) ?? 'Macho').trim();
    let sexo: SexoAnimal = 'Macho';
    if (/mixt/i.test(sexoRaw)) sexo = 'Mixto';
    else if (/hembr|vac|novill[a]/i.test(sexoRaw)) sexo = 'Hembra';

    animales.push({
      id: idRaw || `ANI-${String(idx + 1).padStart(3, '0')}`,
      loteId: loteRaw || 'Lote-01',
      integranteId:
        String(
          getField(row, ['ID Integrante', 'Integrante ID']) ?? 'INT-01'
        ).trim() || 'INT-01',
      fechaIngreso: parseExcelDate(getField(row, ['Fecha Ingreso', 'Fecha'])),
      raza:
        String(getField(row, ['Raza']) ?? 'Cebú Comercial').trim() ||
        'Cebú Comercial',
      sexo,
      pesoIngresoKg: Math.max(
        0,
        parseLocalizedNumber(
          getField(row, ['Peso Ingreso (kg)', 'Peso Ingreso', 'Peso kg', 'Peso'])
        )
      ),
      estado,
      observaciones:
        String(getField(row, ['Observaciones', 'Notas']) ?? '').trim() ||
        undefined,
    });
  });
  return animales;
}

function parseAumentoSheetRows(
  rows: Array<Record<string, unknown>>
): { socios: SocioAumento[]; lotes: LoteAumento[] } {
  const sociosMap = new Map<string, SocioAumento>();
  const lotes: LoteAumento[] = [];

  rows.forEach((row) => {
    const socioIdRaw = String(
      getField(row, ['ID Socio', 'Socio ID']) ?? ''
    ).trim();
    const nombreSocioRaw = String(
      getField(row, ['Nombre Socio', 'Socio', 'Nombre']) ?? ''
    ).trim();
    const loteIdRaw = String(getField(row, ['ID Lote', 'Lote']) ?? '').trim();

    if (!socioIdRaw && !nombreSocioRaw && !loteIdRaw) return;

    const socioId =
      socioIdRaw || `SOC-${String(sociosMap.size + 1).padStart(2, '0')}`;
    const porcentaje = parseLocalizedNumber(
      getField(row, ['% Socio', 'Porcentaje Socio', 'Porcentaje']),
      50
    );

    if (!sociosMap.has(socioId)) {
      sociosMap.set(socioId, {
        id: socioId,
        nombre: nombreSocioRaw || `Socio ${socioId}`,
        contacto:
          String(getField(row, ['Contacto', 'Telefono']) ?? '').trim() ||
          undefined,
        porcentajeDefault: porcentaje > 0 ? porcentaje : 50,
        creadoEn: parseExcelDate(getField(row, ['Fecha Ingreso', 'Fecha'])),
      });
    }

    const cabezas = Math.max(
      0,
      Math.round(parseLocalizedNumber(getField(row, ['Cabezas'])))
    );
    const pesoInicialKg = Math.max(
      0,
      parseLocalizedNumber(
        getField(row, ['Peso Inicial (kg)', 'Peso Inicial', 'Peso Ingreso'])
      )
    );
    const pesoVentaKg = Math.max(
      0,
      parseLocalizedNumber(getField(row, ['Peso Venta (kg)', 'Peso Venta']))
    );
    const precioVentaKg = Math.max(
      0,
      parseLocalizedNumber(
        getField(row, ['Precio Venta / kg', 'Precio Venta/kg', 'Precio Venta'])
      )
    );
    const deducciones = Math.max(
      0,
      Math.round(parseLocalizedNumber(getField(row, ['Deducciones'])))
    );
    const pagosRealizados = Math.max(
      0,
      Math.round(
        parseLocalizedNumber(getField(row, ['Pagos Realizados', 'Pagos']))
      )
    );

    if (loteIdRaw || cabezas > 0 || pesoInicialKg > 0 || pesoVentaKg > 0) {
      lotes.push({
        id: loteIdRaw || `AUM-${String(lotes.length + 1).padStart(2, '0')}`,
        socioId,
        fechaIngreso: parseExcelDate(getField(row, ['Fecha Ingreso', 'Fecha'])),
        categoria:
          String(
            getField(row, ['Categoria', 'Tipo Ganado']) ?? 'Novillos Levante'
          ).trim() || 'Novillos Levante',
        descripcionLote:
          String(
            getField(row, ['Descripcion Lote', 'Descripcion', 'Detalle']) ??
              'Lote al Aumento'
          ).trim() || 'Lote al Aumento',
        cabezas,
        pesoInicialKg,
        pesoVentaKg,
        precioVentaKg,
        porcentajeSocio: porcentaje > 0 ? porcentaje : 50,
        deducciones,
        pagosRealizados,
        fechaLiquidacion:
          String(getField(row, ['Fecha Liquidacion']) ?? '').trim() ||
          undefined,
        observaciones:
          String(getField(row, ['Observaciones', 'Notas']) ?? '').trim() ||
          undefined,
      });
    }
  });

  return {
    socios: Array.from(sociosMap.values()),
    lotes,
  };
}

function parsePesajesSheetRows(
  rows: Array<Record<string, unknown>>
): PesajeRecord[] {
  const list: PesajeRecord[] = [];
  rows.forEach((row, idx) => {
    const loteId = String(getField(row, ['Lote', 'ID Lote']) ?? '').trim();
    const idRaw = String(getField(row, ['ID Pesaje', 'ID']) ?? '').trim();
    const peso = parseLocalizedNumber(
      getField(row, ['Peso Registrado (kg)', 'Peso Total (kg)', 'Peso kg', 'Peso'])
    );
    if (!loteId && !idRaw && peso <= 0) return;

    const lineaRaw = String(getField(row, ['Linea']) ?? 'propio').toLowerCase();
    const linea: LineaNegocio = lineaRaw.includes('aumento')
      ? 'aumento'
      : 'propio';

    list.push({
      id: idRaw || `PES-${String(idx + 1).padStart(2, '0')}`,
      linea,
      loteId: loteId || 'Lote-01',
      animalId:
        String(getField(row, ['Arete / Animal', 'Arete', 'Animal']) ?? '').trim() ||
        undefined,
      fecha: parseExcelDate(getField(row, ['Fecha'])),
      cabezasPesadas: Math.max(
        1,
        Math.round(parseLocalizedNumber(getField(row, ['Cabezas']), 1))
      ),
      pesoTotalKg: Math.max(0, peso),
      observaciones:
        String(getField(row, ['Observaciones', 'Notas']) ?? '').trim() ||
        undefined,
    });
  });
  return list;
}

function parseSanidadSheetRows(
  rows: Array<Record<string, unknown>>
): SanidadGastoRecord[] {
  const list: SanidadGastoRecord[] = [];
  rows.forEach((row, idx) => {
    const loteRaw = String(getField(row, ['Lote', 'ID Lote']) ?? '').trim();
    const idRaw = String(getField(row, ['ID Registro', 'ID']) ?? '').trim();
    const producto = String(
      getField(row, ['Producto / Detalle', 'Detalle', 'Producto']) ?? ''
    ).trim();
    const montoRaw = parseLocalizedNumber(
      getField(row, ['Valor / Monto', 'Costo Total', 'Costo', 'Valor', 'Monto'])
    );
    if (!loteRaw && !idRaw && !producto && montoRaw <= 0) return;

    const lineaRaw = String(getField(row, ['Linea']) ?? 'propio').toLowerCase();
    let linea: LineaGasto = 'propio';
    if (lineaRaw.includes('aumento')) linea = 'aumento';
    else if (lineaRaw.includes('general') || lineaRaw.includes('finca')) {
      linea = 'general';
    }

    const isSinLote =
      !loteRaw ||
      /sin\s*lote|todo\s*el\s*lote|general/i.test(loteRaw) ||
      loteRaw === SIN_LOTE_ID;
    const loteId = isSinLote ? SIN_LOTE_ID : loteRaw;

    const ownerIdRaw = String(
      getField(row, [
        'ID Integrante / Socio',
        'ID Integrante',
        'ID Socio',
        'Titular ID',
      ]) ?? ''
    ).trim();

    const animalIdRaw = String(
      getField(row, ['Animal / Arete', 'Arete', 'Animal']) ?? ''
    ).trim();

    const proxRaw = String(
      getField(row, ['Proxima Aplicacion', 'Refuerzo', 'Proxima']) ?? ''
    ).trim();

    list.push({
      id: idRaw || `SAN-${String(idx + 1).padStart(2, '0')}`,
      linea,
      ownerId: ownerIdRaw || undefined,
      loteId,
      animalId: animalIdRaw || undefined,
      fecha: parseExcelDate(getField(row, ['Fecha'])),
      tipo:
        String(
          getField(row, ['Rubro / Categoria', 'Rubro', 'Categoria', 'Tipo']) ??
            'Sanidad / Vacunas'
        ).trim() || 'Sanidad / Vacunas',
      productoDetalle: producto || 'Aplicación sanitaria / gasto',
      cabezasTratadas: Math.max(
        0,
        Math.round(parseLocalizedNumber(getField(row, ['Cabezas']), 0))
      ),
      proximaAplicacion: proxRaw ? parseExcelDate(proxRaw) : undefined,
      costoTotal: Math.max(0, Math.round(montoRaw)),
      medioPago:
        String(
          getField(row, ['Medio de Pago', 'Cuenta', 'Medio Pago']) ??
            'Efectivo / Caja'
        ).trim() || 'Efectivo / Caja',
      observaciones:
        String(getField(row, ['Observaciones', 'Notas']) ?? '').trim() ||
        undefined,
    });
  });
  return list;
}

function parseVentasSheetRows(
  rows: Array<Record<string, unknown>>
): VentaParcialPropio[] {
  const list: VentaParcialPropio[] = [];
  rows.forEach((row, idx) => {
    const idRaw = String(getField(row, ['ID Venta', 'ID']) ?? '').trim();
    const loteRaw = String(getField(row, ['Lote', 'ID Lote']) ?? '').trim();
    const areteDetalleRaw = String(
      getField(row, ['Arete / Detalle', 'Arete', 'Aretes', 'Detalle']) ?? ''
    ).trim();
    const pesoSalidaKg = Math.max(
      0,
      parseLocalizedNumber(
        getField(row, ['Peso Salida (kg)', 'Peso Salida', 'Peso kg', 'Peso'])
      )
    );
    const precioVentaKg = Math.max(
      0,
      parseLocalizedNumber(
        getField(row, ['Precio Venta / kg', 'Precio Venta/kg', 'Precio / kg', 'Precio'])
      )
    );
    const ingresoRaw = Math.max(
      0,
      Math.round(
        parseLocalizedNumber(
          getField(row, ['Ingreso Neto', 'Ingreso Neto Venta', 'Ingreso', 'Valor'])
        )
      )
    );

    if (
      !idRaw &&
      !loteRaw &&
      !areteDetalleRaw &&
      pesoSalidaKg <= 0 &&
      ingresoRaw <= 0
    ) {
      return;
    }

    const ingresoNeto =
      ingresoRaw > 0 ? ingresoRaw : Math.round(pesoSalidaKg * precioVentaKg);

    const cabezas = Math.max(
      1,
      Math.round(parseLocalizedNumber(getField(row, ['Cabezas']), 1))
    );

    const areteDetalle =
      areteDetalleRaw || `Por cantidad (${cabezas} cab.)`;
    const animalIds =
      areteDetalleRaw && !/^(por cantidad|lote completo)/i.test(areteDetalleRaw)
        ? areteDetalleRaw
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [];

    list.push({
      id: idRaw || `VEN-${String(idx + 1).padStart(2, '0')}`,
      fecha: parseExcelDate(getField(row, ['Fecha', 'Fecha Venta'])),
      integranteId:
        String(
          getField(row, ['ID Integrante', 'Integrante ID']) ?? 'INT-01'
        ).trim() || 'INT-01',
      loteId: loteRaw || 'Lote-01',
      animalIds,
      areteDetalle,
      cabezas,
      pesoSalidaKg,
      precioVentaKg,
      ingresoNeto,
      comprador:
        String(getField(row, ['Comprador']) ?? '').trim() || undefined,
      observaciones:
        String(getField(row, ['Observaciones', 'Notas']) ?? '').trim() ||
        undefined,
    });
  });
  return list;
}

export async function parseImportFile(
  file: File,
  currentState: AppDataState
): Promise<ImportPreviewResult> {
  const lower = file.name.toLowerCase();
  const warnings: string[] = [];
  const errors: string[] = [];

  if (lower.endsWith('.json')) {
    try {
      const text = await file.text();
      const raw = JSON.parse(text);
      const data: AppDataState = raw?.data ? raw.data : raw;
      if (!Array.isArray(data?.integrantes) || !Array.isArray(data?.lotesPropios)) {
        return {
          valid: false,
          fileName: file.name,
          fileType: 'json',
          integrantesCount: 0,
          lotesPropiosCount: 0,
          animalesPropiosCount: 0,
          ventasPropiosCount: 0,
          sociosAumentoCount: 0,
          lotesAumentoCount: 0,
          pesajesCount: 0,
          sanidadGastosCount: 0,
          warnings,
          errors: [
            'El archivo JSON no tiene la estructura válida de Hotel Ganadero.',
          ],
        };
      }
      const normalized: AppDataState = {
        version: data.version || 'v8-pro',
        lastSavedAt: new Date().toISOString(),
        integrantes: data.integrantes,
        lotesPropios: data.lotesPropios,
        animalesPropios: Array.isArray(data.animalesPropios)
          ? data.animalesPropios
          : [],
        ventasPropios: Array.isArray(data.ventasPropios)
          ? data.ventasPropios
          : [],
        sociosAumento: Array.isArray(data.sociosAumento)
          ? data.sociosAumento
          : [],
        lotesAumento: Array.isArray(data.lotesAumento)
          ? data.lotesAumento.map((l) => ({
              ...l,
              categoria: l.categoria || 'Novillos Levante',
            }))
          : [],
        pesajes: Array.isArray(data.pesajes) ? data.pesajes : [],
        sanidadGastos: Array.isArray(data.sanidadGastos)
          ? data.sanidadGastos
          : [],
      };
      return {
        valid: true,
        fileName: file.name,
        fileType: 'json',
        integrantesCount: normalized.integrantes.length,
        lotesPropiosCount: normalized.lotesPropios.length,
        animalesPropiosCount: normalized.animalesPropios.length,
        ventasPropiosCount: normalized.ventasPropios.length,
        sociosAumentoCount: normalized.sociosAumento.length,
        lotesAumentoCount: normalized.lotesAumento.length,
        pesajesCount: normalized.pesajes.length,
        sanidadGastosCount: normalized.sanidadGastos.length,
        warnings,
        errors,
        parsedState: normalized,
      };
    } catch {
      return {
        valid: false,
        fileName: file.name,
        fileType: 'json',
        integrantesCount: 0,
        lotesPropiosCount: 0,
        animalesPropiosCount: 0,
        ventasPropiosCount: 0,
        sociosAumentoCount: 0,
        lotesAumentoCount: 0,
        pesajesCount: 0,
        sanidadGastosCount: 0,
        warnings,
        errors: ['No se pudo leer el archivo JSON. Verifica que no esté dañado.'],
      };
    }
  }

  try {
    const buffer = await file.arrayBuffer();
    const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
    const isCsv = lower.endsWith('.csv');

    if (wb.SheetNames.length === 0) {
      return {
        valid: false,
        fileName: file.name,
        fileType: isCsv ? 'csv' : 'xlsx',
        integrantesCount: 0,
        lotesPropiosCount: 0,
        animalesPropiosCount: 0,
        ventasPropiosCount: 0,
        sociosAumentoCount: 0,
        lotesAumentoCount: 0,
        pesajesCount: 0,
        sanidadGastosCount: 0,
        warnings,
        errors: ['El archivo no contiene hojas de cálculo legibles.'],
      };
    }

    let integrantes: Integrante[] = [];
    let lotesPropios: LotePropio[] = [];
    let animalesPropios: AnimalPropio[] = [];
    let ventasPropios: VentaParcialPropio[] = [];
    let sociosAumento: SocioAumento[] = [];
    let lotesAumento: LoteAumento[] = [];
    let pesajes: PesajeRecord[] = [];
    let sanidadGastos: SanidadGastoRecord[] = [];

    let foundPropioSheet = false;
    let foundAnimalesSheet = false;
    let foundVentasSheet = false;
    let foundAumentoSheet = false;
    let foundPesajesSheet = false;
    let foundSanidadSheet = false;

    for (const sheetName of wb.SheetNames) {
      const sheet = wb.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: '',
      });
      if (rows.length === 0) continue;

      const normName = normalizeHeader(sheetName);
      const headerKeys = Object.keys(rows[0]).map(normalizeHeader);

      const looksLikeResumen = normName.includes('resumen');
      const looksLikeInstrucciones = normName.includes('instruccion');
      if (looksLikeResumen || looksLikeInstrucciones) continue;

      const looksLikePesajes =
        normName.includes('pesaje') ||
        headerKeys.some((h) => h.includes('idpesaje') || h.includes('pesoregistrado'));
      const looksLikeSanidad =
        normName.includes('sanidad') ||
        normName.includes('gasto') ||
        headerKeys.some((h) => h.includes('productodetalle') || h.includes('idregistro'));
      const looksLikeVentas =
        normName.includes('venta') ||
        headerKeys.some(
          (h) =>
            h.includes('idventa') ||
            h.includes('pesosalidakg') ||
            h.includes('aretedetalle')
        );
      const looksLikeAnimales =
        normName.includes('animal') ||
        headerKeys.some((h) => h.includes('arete') || h === 'raza');
      const looksLikeAumento =
        normName.includes('aumento') ||
        normName.includes('socio') ||
        headerKeys.some((h) => h.includes('idsocio') || h.includes('kilosganados'));
      const looksLikePropio =
        normName.includes('propio') ||
        normName.includes('familia') ||
        headerKeys.some(
          (h) =>
            h.includes('idintegrante') ||
            h.includes('costototalpuesto') ||
            h.includes('proveedor')
        );

      if (looksLikePesajes) {
        foundPesajesSheet = true;
        pesajes = parsePesajesSheetRows(rows);
      } else if (looksLikeSanidad) {
        foundSanidadSheet = true;
        sanidadGastos = parseSanidadSheetRows(rows);
      } else if (looksLikeVentas) {
        foundVentasSheet = true;
        ventasPropios = parseVentasSheetRows(rows);
      } else if (looksLikeAnimales && !looksLikePropio) {
        foundAnimalesSheet = true;
        animalesPropios = parseAnimalesSheetRows(rows);
      } else if (looksLikeAumento) {
        foundAumentoSheet = true;
        const res = parseAumentoSheetRows(rows);
        sociosAumento = res.socios;
        lotesAumento = res.lotes;
      } else if (looksLikePropio) {
        foundPropioSheet = true;
        const res = parsePropioSheetRows(rows, warnings);
        integrantes = res.integrantes;
        lotesPropios = res.lotes;
      }
    }

    if (
      !foundPropioSheet &&
      !foundAnimalesSheet &&
      !foundVentasSheet &&
      !foundAumentoSheet &&
      !foundPesajesSheet &&
      !foundSanidadSheet
    ) {
      return {
        valid: false,
        fileName: file.name,
        fileType: isCsv ? 'csv' : 'xlsx',
        integrantesCount: 0,
        lotesPropiosCount: 0,
        animalesPropiosCount: 0,
        ventasPropiosCount: 0,
        sociosAumentoCount: 0,
        lotesAumentoCount: 0,
        pesajesCount: 0,
        sanidadGastosCount: 0,
        warnings,
        errors: [
          'No se reconocieron columnas compatibles. Usa un archivo exportado desde la aplicación o revisa la estructura en Instrucciones.',
        ],
      };
    }

    const finalIntegrantes = foundPropioSheet
      ? integrantes
      : currentState.integrantes;
    const finalLotesPropios = foundPropioSheet
      ? lotesPropios
      : currentState.lotesPropios;
    const finalAnimales = foundAnimalesSheet
      ? animalesPropios
      : currentState.animalesPropios;
    const finalVentas = foundVentasSheet
      ? ventasPropios
      : currentState.ventasPropios;
    const finalSocios = foundAumentoSheet
      ? sociosAumento
      : currentState.sociosAumento;
    const finalLotesAumento = foundAumentoSheet
      ? lotesAumento
      : currentState.lotesAumento;
    const finalPesajes = foundPesajesSheet ? pesajes : currentState.pesajes;
    const finalSanidad = (
      foundSanidadSheet ? sanidadGastos : currentState.sanidadGastos
    ).map((s) => ({
      ...s,
      ownerId: resolveSanidadOwnerId(s, finalLotesPropios, finalLotesAumento),
    }));

    if (!foundPropioSheet && isCsv) {
      warnings.push(
        'El archivo CSV corresponde a una sola sección; se conservarán los demás registros actuales.'
      );
    }

    const parsedState: AppDataState = {
      version: currentState.version,
      lastSavedAt: new Date().toISOString(),
      integrantes: finalIntegrantes,
      lotesPropios: finalLotesPropios,
      animalesPropios: finalAnimales,
      ventasPropios: finalVentas,
      sociosAumento: finalSocios,
      lotesAumento: finalLotesAumento,
      pesajes: finalPesajes,
      sanidadGastos: finalSanidad,
    };

    return {
      valid: true,
      fileName: file.name,
      fileType: isCsv ? 'csv' : 'xlsx',
      integrantesCount: finalIntegrantes.length,
      lotesPropiosCount: finalLotesPropios.length,
      animalesPropiosCount: finalAnimales.length,
      ventasPropiosCount: finalVentas.length,
      sociosAumentoCount: finalSocios.length,
      lotesAumentoCount: finalLotesAumento.length,
      pesajesCount: finalPesajes.length,
      sanidadGastosCount: finalSanidad.length,
      warnings,
      errors,
      parsedState,
    };
  } catch {
    return {
      valid: false,
      fileName: file.name,
      fileType: lower.endsWith('.csv') ? 'csv' : 'xlsx',
      integrantesCount: 0,
      lotesPropiosCount: 0,
      animalesPropiosCount: 0,
      ventasPropiosCount: 0,
      sociosAumentoCount: 0,
      lotesAumentoCount: 0,
      pesajesCount: 0,
      sanidadGastosCount: 0,
      warnings,
      errors: [
        'Error al procesar el archivo Excel/CSV. Asegúrate de que sea un archivo .xlsx, .xls o .csv válido.',
      ],
    };
  }
}
