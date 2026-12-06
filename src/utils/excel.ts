import * as XLSX from 'xlsx';
import {
  AnimalAumento,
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
  VentaParcialAumento,
  VentaParcialPropio,
} from '../types/cattle';
import {
  calcCostoPuesto,
  calcFleteTotal,
  calcMetricasAumento,
  calcResumenPorIntegrante,
  calcUtilidadLotePropio,
  getFletePorCabeza,
  getLineaGastoLabel,
  resolveSanidadOwnerId,
} from './format';

export type CsvSection =
  | 'propio'
  | 'animales'
  | 'ventas'
  | 'aumento'
  | 'animales_aumento'
  | 'ventas_aumento'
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
  animalesAumentoCount: number;
  ventasAumentoCount: number;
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
  loteAumentoMap: Map<string, LoteAumento>,
  animalAumentoMap?: Map<string, AnimalAumento>
): number {
  if (p.linea === 'propio') {
    if (p.animalId && animalMap.has(p.animalId)) {
      return animalMap.get(p.animalId)!.pesoIngresoKg;
    }
    return lotePropioMap.get(p.loteId)?.pesoTotalKg ?? 0;
  }
  if (p.animalId && animalAumentoMap?.has(p.animalId)) {
    return animalAumentoMap.get(p.animalId)!.pesoIngresoKg;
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
      Seccion: 'Inventario Individual (Propios y Aumento)',
      Regla:
        'Cada animal registra ID/Arete, Lote, Titular/Socio, Fecha de ingreso, Raza, Sexo (Macho, Hembra, Mixto), Peso de ingreso (kg), Estado (En Hotel, Vendido, Baja) y Observaciones en hojas independientes por línea.',
      Formula: 'Seguimiento individual conciliado con el peso de cada lote.',
    },
    {
      Seccion: 'Línea 2 — Ganado al Aumento (Sociedad)',
      Regla:
        'Cada socio tiene su ID automático (SOC-01, SOC-02, ...). Reparto por defecto del 50% sobre los kilos ganados cuando Peso Venta > 0, con inventario individual y ventas parciales totalmente aislados de Ganado Propio.',
      Formula:
        'Kilos Ganados = Peso Salida - Peso Base | Kilos Socio = Kilos Ganados × % Socio | Kilos Finca = Kilos Ganados - Kilos Socio | Valor Bruto = Kilos Socio × Precio Venta/kg | Neto Pagar = Valor Bruto - Deducciones | Saldo = Neto Pagar - Pagos Realizados',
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
      Seccion: 'Ventas_Detalle y Ventas_Aumento_Detalle',
      Regla:
        'Registran el historial detallado de cada venta parcial por arete en cada línea de negocio. Al vender un arete pasa automáticamente a estado Vendido en su respectivo Inventario Individual.',
      Formula:
        'Propio: Ingreso Neto = Peso Salida × Precio/kg | Aumento: Valor Bruto Socio = ((Peso Salida - Peso Base) × % Socio) × Precio/kg',
    },
    {
      Seccion: 'Respaldos y Compatibilidad Excel',
      Regla:
        'Al importar un archivo .xlsx o .csv, la aplicación crea automáticamente un respaldo local previo con fecha y hora para evitar cualquier pérdida de datos.',
      Formula:
        'Libro de 10 hojas: Ganado Propio Familia, Animales Propios, Ganado al Aumento 50%, Animales Aumento, Resumen Independiente, Pesajes, Gastos_Sanidad, Ventas_Detalle, Ventas_Aumento_Detalle, Instrucciones.',
    },
  ];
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

function escapeExcelString(value: string): string {
  return value.replace(/"/g, '""');
}

function setFormulaCell(
  ws: XLSX.WorkSheet,
  row1Based: number,
  col0Based: number,
  formula: string,
  cachedValue: number | string
): void {
  const addr = XLSX.utils.encode_cell({ r: row1Based - 1, c: col0Based });
  if (typeof cachedValue === 'number') {
    ws[addr] = {
      t: 'n',
      v: Number.isFinite(cachedValue) ? cachedValue : 0,
      f: formula,
    };
  } else {
    ws[addr] = {
      t: 's',
      v: cachedValue,
      f: formula,
    };
  }
}

export function buildFullWorkbook(state: AppDataState): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();

  const integranteMap = new Map(state.integrantes.map((i) => [i.id, i]));
  const socioMap = new Map(state.sociosAumento.map((s) => [s.id, s]));
  const lotePropioMap = new Map(state.lotesPropios.map((l) => [l.id, l]));
  const animalMap = new Map(state.animalesPropios.map((a) => [a.id, a]));
  const animalAumentoMap = new Map(state.animalesAumento.map((a) => [a.id, a]));
  const loteAumentoMap = new Map(state.lotesAumento.map((l) => [l.id, l]));

  // Preparar filas base para conocer rangos exactos entre hojas
  const lotesRows: Array<Record<string, unknown>> = [];
  const integrantesConLotes = new Set<string>();

  for (const lote of state.lotesPropios) {
    const integ = integranteMap.get(lote.integranteId);
    const fletePorCabeza = getFletePorCabeza(lote);
    integrantesConLotes.add(lote.integranteId);
    lotesRows.push({
      'ID Integrante': lote.integranteId,
      'Nombre Integrante': integ?.nombre ?? '',
      'Tipo / Parentesco': integ?.tipoParentesco ?? 'Propio',
      'ID Lote': lote.id,
      'Fecha Compra': lote.fechaCompra,
      Proveedor: lote.proveedor,
      Categoria: lote.categoria,
      Raza: lote.raza || 'Cebú Comercial',
      Cabezas: lote.cabezas,
      'Peso Total (kg)': lote.pesoTotalKg,
      'Precio / kg': lote.precioKg,
      'Flete / Cabeza': fletePorCabeza,
      'Flete Total': lote.fleteComision,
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
        Raza: '',
        Cabezas: 0,
        'Peso Total (kg)': 0,
        'Precio / kg': 0,
        'Flete / Cabeza': 0,
        'Flete Total': 0,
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

  const aumentoRows: Array<Record<string, unknown>> = [];
  const sociosConLotes = new Set<string>();

  for (const lote of state.lotesAumento) {
    const socio = socioMap.get(lote.socioId);
    sociosConLotes.add(lote.socioId);
    const m = calcMetricasAumento(lote);
    const fletePorCab = getFletePorCabeza(lote);
    const fleteTotal =
      typeof lote.fleteComision === 'number' &&
      Number.isFinite(lote.fleteComision)
        ? lote.fleteComision
        : calcFleteTotal(lote.cabezas, fletePorCab);
    aumentoRows.push({
      'ID Socio': lote.socioId,
      'Nombre Socio': socio?.nombre ?? '',
      Contacto: socio?.contacto ?? '',
      'ID Lote': lote.id,
      'Fecha Ingreso': lote.fechaIngreso,
      Categoria: lote.categoria || 'Novillos Levante',
      Raza: lote.raza || 'Cebú Comercial',
      'Descripcion Lote': lote.descripcionLote,
      Cabezas: lote.cabezas,
      'Peso Inicial (kg)': lote.pesoInicialKg,
      'Flete / Cabeza': fletePorCab,
      'Flete Total': fleteTotal,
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
        Raza: '',
        'Descripcion Lote': '',
        Cabezas: 0,
        'Peso Inicial (kg)': 0,
        'Flete / Cabeza': 0,
        'Flete Total': 0,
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

  const animalesAumentoRows = state.animalesAumento.map((a) => ({
    'ID / Arete': a.id,
    Lote: a.loteId,
    'ID Socio': a.socioId,
    Socio: socioMap.get(a.socioId)?.nombre ?? '',
    'Fecha Ingreso': a.fechaIngreso,
    Raza: a.raza,
    Sexo: a.sexo,
    'Peso Ingreso (kg)': a.pesoIngresoKg,
    Estado: a.estado,
    Observaciones: a.observaciones ?? '',
  }));

  const ventasAumentoRows = state.ventasAumento.map((v) => ({
    'ID Venta': v.id,
    Fecha: v.fecha,
    'ID Socio': v.socioId,
    'Nombre Socio': socioMap.get(v.socioId)?.nombre ?? '',
    Lote: v.loteId,
    'Arete / Detalle': v.areteDetalle,
    Cabezas: v.cabezas,
    'Peso Base (kg)': v.pesoIngresoBaseKg,
    'Peso Salida (kg)': v.pesoSalidaKg,
    'Precio Venta / kg': v.precioVentaKg,
    '% Socio': v.porcentajeSocio,
    'Kg Ganados': v.kilosGanados,
    'Kg Socio': v.kilosSocio,
    'Valor Bruto Socio': v.valorBrutoSocio,
    Deducciones: v.deducciones,
    'Pago Socio': v.pagoSocio,
    Comprador: v.comprador ?? '',
    Observaciones: v.observaciones ?? '',
  }));

  const pesajesRows = state.pesajes.map((p) => {
    const pesoBase = getPesoBasePesaje(
      p,
      lotePropioMap,
      animalMap,
      loteAumentoMap,
      animalAumentoMap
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

  const propioEndRow = 1 + Math.max(1, lotesRows.length);
  const animalesEndRow = 1 + Math.max(1, animalesRows.length);
  const aumentoEndRow = 1 + Math.max(1, aumentoRows.length);
  const animalesAumentoEndRow = 1 + Math.max(1, animalesAumentoRows.length);
  const sanidadEndRow = 1 + Math.max(1, sanidadRows.length);
  const ventasEndRow = 1 + Math.max(1, ventasRows.length);
  const ventasAumentoEndRow = 1 + Math.max(1, ventasAumentoRows.length);

  // 1. Hoja Ganado Propio Familia (con fórmulas de flete por cabeza, peso conectado a Animales Propios y Ventas_Detalle)
  const propioSheetData: Array<Record<string, unknown>> =
    lotesRows.length > 0
      ? [
          ...lotesRows,
          {
            'ID Integrante': 'TOTAL',
            'Nombre Integrante': 'Consolidado Ganado Propio / Familia',
            'Tipo / Parentesco': '-',
            'ID Lote': '',
            'Fecha Compra': '',
            Proveedor: '',
            Categoria: '',
            Raza: '',
            Cabezas: lotesRows.reduce((s, r) => s + Number(r.Cabezas || 0), 0),
            'Peso Total (kg)': lotesRows.reduce(
              (s, r) => s + Number(r['Peso Total (kg)'] || 0),
              0
            ),
            'Precio / kg': '',
            'Flete / Cabeza': '',
            'Flete Total': lotesRows.reduce(
              (s, r) => s + Number(r['Flete Total'] || 0),
              0
            ),
            'Costo Total Puesto': lotesRows.reduce(
              (s, r) => s + Number(r['Costo Total Puesto'] || 0),
              0
            ),
            'Cabezas Vendidas': lotesRows.reduce(
              (s, r) => s + Number(r['Cabezas Vendidas'] || 0),
              0
            ),
            'Ingreso Neto Venta': lotesRows.reduce(
              (s, r) => s + Number(r['Ingreso Neto Venta'] || 0),
              0
            ),
            'Utilidad Neta': lotesRows.reduce(
              (s, r) => s + Number(r['Utilidad Neta'] || 0),
              0
            ),
            'Fecha Venta': '',
            Comprador: '',
            Observaciones: '',
          },
        ]
      : [
          {
            'ID Integrante': '',
            'Nombre Integrante': '',
            'Tipo / Parentesco': '',
            'ID Lote': '',
            'Fecha Compra': '',
            Proveedor: '',
            Categoria: '',
            Raza: '',
            Cabezas: 0,
            'Peso Total (kg)': 0,
            'Precio / kg': 0,
            'Flete / Cabeza': 0,
            'Flete Total': 0,
            'Costo Total Puesto': 0,
            'Cabezas Vendidas': 0,
            'Ingreso Neto Venta': 0,
            'Utilidad Neta': 0,
            'Fecha Venta': '',
            Comprador: '',
            Observaciones: '',
          },
        ];

  const animalesPorLoteResumen = new Map<string, { count: number; sumKg: number }>();
  for (const a of state.animalesPropios) {
    const prev = animalesPorLoteResumen.get(a.loteId) ?? { count: 0, sumKg: 0 };
    animalesPorLoteResumen.set(a.loteId, {
      count: prev.count + 1,
      sumKg: Math.round((prev.sumKg + (a.pesoIngresoKg || 0)) * 10) / 10,
    });
  }

  const wsPropio = XLSX.utils.json_to_sheet(propioSheetData);
  lotesRows.forEach((row, idx) => {
    const r = idx + 2;
    const loteId = String(row['ID Lote'] ?? '');
    const cachedCabezas = Number(row.Cabezas || 0);
    const cachedPeso = Number(row['Peso Total (kg)'] || 0);
    const cachedFleteTotal = Number(row['Flete Total'] || 0);
    const cachedCosto = Number(row['Costo Total Puesto'] || 0);
    const cachedVendidas = Number(row['Cabezas Vendidas'] || 0);
    const cachedIngreso = Number(row['Ingreso Neto Venta'] || 0);
    const cachedUtilidad = Number(row['Utilidad Neta'] || 0);
    const lotStats = animalesPorLoteResumen.get(loteId);
    const canLinkWeightToAnimales =
      Boolean(loteId) &&
      (!lotStats ||
        (lotStats.count === cachedCabezas &&
          Math.abs(lotStats.sumKg - cachedPeso) < 0.05));

    if (canLinkWeightToAnimales && animalesRows.length > 0) {
      setFormulaCell(
        wsPropio,
        r,
        9,
        `IF(D${r}="",0,IF(AND(I${r}>0,COUNTIF('Animales Propios'!$B$2:$B$${animalesEndRow},D${r})=I${r}),SUMIF('Animales Propios'!$B$2:$B$${animalesEndRow},D${r},'Animales Propios'!$H$2:$H$${animalesEndRow}),${cachedPeso}))`,
        cachedPeso
      );
    }

    setFormulaCell(
      wsPropio,
      r,
      12,
      `IF(D${r}="",0,ROUND(I${r}*L${r},0))`,
      cachedFleteTotal
    );
    setFormulaCell(
      wsPropio,
      r,
      13,
      `IF(D${r}="",0,ROUND(J${r}*K${r}+M${r},0))`,
      cachedCosto
    );
    setFormulaCell(
      wsPropio,
      r,
      14,
      `IF(D${r}="",0,IF(COUNTIF('Ventas_Detalle'!$E$2:$E$${ventasEndRow},D${r})>0,SUMIF('Ventas_Detalle'!$E$2:$E$${ventasEndRow},D${r},'Ventas_Detalle'!$G$2:$G$${ventasEndRow}),${cachedVendidas}))`,
      cachedVendidas
    );
    setFormulaCell(
      wsPropio,
      r,
      15,
      `IF(D${r}="",0,IF(COUNTIF('Ventas_Detalle'!$E$2:$E$${ventasEndRow},D${r})>0,SUMIF('Ventas_Detalle'!$E$2:$E$${ventasEndRow},D${r},'Ventas_Detalle'!$J$2:$J$${ventasEndRow}),${cachedIngreso}))`,
      cachedIngreso
    );
    setFormulaCell(
      wsPropio,
      r,
      16,
      `IF(D${r}="",0,IF(P${r}>0,P${r}-N${r},0))`,
      cachedUtilidad
    );
  });
  if (lotesRows.length > 0) {
    const totR = propioEndRow + 1;
    const sumCols: Array<{ col: number; letter: string; key: string }> = [
      { col: 8, letter: 'I', key: 'Cabezas' },
      { col: 9, letter: 'J', key: 'Peso Total (kg)' },
      { col: 12, letter: 'M', key: 'Flete Total' },
      { col: 13, letter: 'N', key: 'Costo Total Puesto' },
      { col: 14, letter: 'O', key: 'Cabezas Vendidas' },
      { col: 15, letter: 'P', key: 'Ingreso Neto Venta' },
      { col: 16, letter: 'Q', key: 'Utilidad Neta' },
    ];
    for (const sc of sumCols) {
      const totalVal = lotesRows.reduce((s, r) => s + Number(r[sc.key] || 0), 0);
      setFormulaCell(
        wsPropio,
        totR,
        sc.col,
        `SUM(${sc.letter}2:${sc.letter}${propioEndRow})`,
        totalVal
      );
    }
  }
  wsPropio['!cols'] = [
    { wch: 13 },
    { wch: 30 },
    { wch: 18 },
    { wch: 11 },
    { wch: 13 },
    { wch: 18 },
    { wch: 24 },
    { wch: 20 },
    { wch: 10 },
    { wch: 15 },
    { wch: 14 },
    { wch: 15 },
    { wch: 15 },
    { wch: 18 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 13 },
    { wch: 18 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, wsPropio, 'Ganado Propio Familia');

  // 2. Hoja Animales Propios (conectada a Ganado Propio Familia por Lote e Integrante)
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
  animalesRows.forEach((row, idx) => {
    const r = idx + 2;
    const integId = String(row['ID Integrante'] ?? '');
    const integName = String(row.Integrante ?? '');
    setFormulaCell(
      wsAnimales,
      r,
      2,
      `IF(B${r}="","",IFERROR(INDEX('Ganado Propio Familia'!$A$2:$A$${propioEndRow},MATCH(B${r},'Ganado Propio Familia'!$D$2:$D$${propioEndRow},0)),"${escapeExcelString(integId)}"))`,
      integId
    );
    setFormulaCell(
      wsAnimales,
      r,
      3,
      `IF(C${r}="","",IFERROR(INDEX('Ganado Propio Familia'!$B$2:$B$${propioEndRow},MATCH(C${r},'Ganado Propio Familia'!$A$2:$A$${propioEndRow},0)),"${escapeExcelString(integName)}"))`,
      integName
    );
  });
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

  // 3. Hoja Ganado al Aumento 50% (con fórmulas completas de liquidación)
  const aumentoSheetData: Array<Record<string, unknown>> =
    aumentoRows.length > 0
      ? [
          ...aumentoRows,
          {
            'ID Socio': 'TOTAL',
            'Nombre Socio': 'Consolidado Ganado al Aumento',
            Contacto: '-',
            'ID Lote': '',
            'Fecha Ingreso': '',
            Categoria: '',
            Raza: '',
            'Descripcion Lote': '',
            Cabezas: aumentoRows.reduce((s, r) => s + Number(r.Cabezas || 0), 0),
            'Peso Inicial (kg)': aumentoRows.reduce(
              (s, r) => s + Number(r['Peso Inicial (kg)'] || 0),
              0
            ),
            'Flete / Cabeza': '',
            'Flete Total': aumentoRows.reduce(
              (s, r) => s + Number(r['Flete Total'] || 0),
              0
            ),
            'Peso Venta (kg)': aumentoRows.reduce(
              (s, r) => s + Number(r['Peso Venta (kg)'] || 0),
              0
            ),
            'Precio Venta / kg': '',
            '% Socio': '',
            'Kilos Ganados': aumentoRows.reduce(
              (s, r) => s + Number(r['Kilos Ganados'] || 0),
              0
            ),
            'Kilos Socio': aumentoRows.reduce(
              (s, r) => s + Number(r['Kilos Socio'] || 0),
              0
            ),
            'Kilos Finca': aumentoRows.reduce(
              (s, r) => s + Number(r['Kilos Finca'] || 0),
              0
            ),
            'Valor Bruto Socio': aumentoRows.reduce(
              (s, r) => s + Number(r['Valor Bruto Socio'] || 0),
              0
            ),
            Deducciones: aumentoRows.reduce(
              (s, r) => s + Number(r.Deducciones || 0),
              0
            ),
            'Neto a Pagar Socio': aumentoRows.reduce(
              (s, r) => s + Number(r['Neto a Pagar Socio'] || 0),
              0
            ),
            'Pagos Realizados': aumentoRows.reduce(
              (s, r) => s + Number(r['Pagos Realizados'] || 0),
              0
            ),
            'Saldo Pendiente': aumentoRows.reduce(
              (s, r) => s + Number(r['Saldo Pendiente'] || 0),
              0
            ),
            'Fecha Liquidacion': '',
            Observaciones: '',
          },
        ]
      : [
          {
            'ID Socio': '',
            'Nombre Socio': '',
            Contacto: '',
            'ID Lote': '',
            'Fecha Ingreso': '',
            Categoria: '',
            Raza: '',
            'Descripcion Lote': '',
            Cabezas: 0,
            'Peso Inicial (kg)': 0,
            'Flete / Cabeza': 0,
            'Flete Total': 0,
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
        ];

  const animalesAumentoPorLoteResumen = new Map<
    string,
    { count: number; sumKg: number }
  >();
  for (const a of state.animalesAumento) {
    const prev = animalesAumentoPorLoteResumen.get(a.loteId) ?? {
      count: 0,
      sumKg: 0,
    };
    animalesAumentoPorLoteResumen.set(a.loteId, {
      count: prev.count + 1,
      sumKg: Math.round((prev.sumKg + (a.pesoIngresoKg || 0)) * 10) / 10,
    });
  }

  const ventasAumentoPorLoteResumen = new Map<
    string,
    { count: number; pesoSalida: number; deducciones: number; pagoSocio: number }
  >();
  for (const v of state.ventasAumento) {
    const prev = ventasAumentoPorLoteResumen.get(v.loteId) ?? {
      count: 0,
      pesoSalida: 0,
      deducciones: 0,
      pagoSocio: 0,
    };
    ventasAumentoPorLoteResumen.set(v.loteId, {
      count: prev.count + 1,
      pesoSalida: Math.round((prev.pesoSalida + (v.pesoSalidaKg || 0)) * 10) / 10,
      deducciones: prev.deducciones + (v.deducciones || 0),
      pagoSocio: prev.pagoSocio + (v.pagoSocio || 0),
    });
  }

  const wsAumento = XLSX.utils.json_to_sheet(aumentoSheetData);
  aumentoRows.forEach((row, idx) => {
    const r = idx + 2;
    const loteId = String(row['ID Lote'] ?? '');
    const cachedCabezas = Number(row.Cabezas || 0);
    const cachedPesoInicial = Number(row['Peso Inicial (kg)'] || 0);
    const cachedFleteTotal = Number(row['Flete Total'] || 0);
    const cachedPesoVenta = Number(row['Peso Venta (kg)'] || 0);
    const cachedDeducciones = Number(row.Deducciones || 0);
    const cachedPagos = Number(row['Pagos Realizados'] || 0);

    const lotAnimStats = animalesAumentoPorLoteResumen.get(loteId);
    const canLinkWeightToAnimales =
      Boolean(loteId) &&
      (!lotAnimStats ||
        (lotAnimStats.count === cachedCabezas &&
          Math.abs(lotAnimStats.sumKg - cachedPesoInicial) < 0.05));

    if (canLinkWeightToAnimales && animalesAumentoRows.length > 0) {
      setFormulaCell(
        wsAumento,
        r,
        9,
        `IF(D${r}="",0,IF(AND(I${r}>0,COUNTIF('Animales Aumento'!$B$2:$B$${animalesAumentoEndRow},D${r})=I${r}),SUMIF('Animales Aumento'!$B$2:$B$${animalesAumentoEndRow},D${r},'Animales Aumento'!$H$2:$H$${animalesAumentoEndRow}),${cachedPesoInicial}))`,
        cachedPesoInicial
      );
    }

    setFormulaCell(
      wsAumento,
      r,
      11,
      `IF(D${r}="",0,ROUND(I${r}*K${r},0))`,
      cachedFleteTotal
    );

    const vStats = ventasAumentoPorLoteResumen.get(loteId);
    const canLinkPesoVenta =
      Boolean(loteId) &&
      ventasAumentoRows.length > 0 &&
      Boolean(vStats && vStats.count > 0 && Math.abs(vStats.pesoSalida - cachedPesoVenta) < 0.05);

    if (canLinkPesoVenta) {
      setFormulaCell(
        wsAumento,
        r,
        12,
        `IF(D${r}="",0,IF(COUNTIF('Ventas_Aumento_Detalle'!$E$2:$E$${ventasAumentoEndRow},D${r})>0,SUMIF('Ventas_Aumento_Detalle'!$E$2:$E$${ventasAumentoEndRow},D${r},'Ventas_Aumento_Detalle'!$I$2:$I$${ventasAumentoEndRow}),${cachedPesoVenta}))`,
        cachedPesoVenta
      );
    }

    if (ventasAumentoRows.length > 0 && vStats && vStats.count > 0) {
      setFormulaCell(
        wsAumento,
        r,
        15,
        `IF(D${r}="",0,IF(COUNTIF('Ventas_Aumento_Detalle'!$E$2:$E$${ventasAumentoEndRow},D${r})>0,SUMIF('Ventas_Aumento_Detalle'!$E$2:$E$${ventasAumentoEndRow},D${r},'Ventas_Aumento_Detalle'!$L$2:$L$${ventasAumentoEndRow}),IF(M${r}>0,MAX(0,ROUND(M${r}-J${r},1)),0)))`,
        Number(row['Kilos Ganados'] || 0)
      );
      setFormulaCell(
        wsAumento,
        r,
        16,
        `IF(D${r}="",0,IF(COUNTIF('Ventas_Aumento_Detalle'!$E$2:$E$${ventasAumentoEndRow},D${r})>0,SUMIF('Ventas_Aumento_Detalle'!$E$2:$E$${ventasAumentoEndRow},D${r},'Ventas_Aumento_Detalle'!$M$2:$M$${ventasAumentoEndRow}),IF(P${r}>0,ROUND(P${r}*(O${r}/100),1),0)))`,
        Number(row['Kilos Socio'] || 0)
      );
      setFormulaCell(
        wsAumento,
        r,
        17,
        `IF(P${r}>0,ROUND(P${r}-Q${r},1),0)`,
        Number(row['Kilos Finca'] || 0)
      );
      setFormulaCell(
        wsAumento,
        r,
        18,
        `IF(D${r}="",0,IF(COUNTIF('Ventas_Aumento_Detalle'!$E$2:$E$${ventasAumentoEndRow},D${r})>0,SUMIF('Ventas_Aumento_Detalle'!$E$2:$E$${ventasAumentoEndRow},D${r},'Ventas_Aumento_Detalle'!$N$2:$N$${ventasAumentoEndRow}),ROUND(Q${r}*N${r},0)))`,
        Number(row['Valor Bruto Socio'] || 0)
      );
      if (Math.abs(vStats.deducciones - cachedDeducciones) < 1) {
        setFormulaCell(
          wsAumento,
          r,
          19,
          `IF(D${r}="",0,IF(COUNTIF('Ventas_Aumento_Detalle'!$E$2:$E$${ventasAumentoEndRow},D${r})>0,SUMIF('Ventas_Aumento_Detalle'!$E$2:$E$${ventasAumentoEndRow},D${r},'Ventas_Aumento_Detalle'!$O$2:$O$${ventasAumentoEndRow}),${cachedDeducciones}))`,
          cachedDeducciones
        );
      }
      if (Math.abs(vStats.pagoSocio - cachedPagos) < 1) {
        setFormulaCell(
          wsAumento,
          r,
          21,
          `IF(D${r}="",0,IF(COUNTIF('Ventas_Aumento_Detalle'!$E$2:$E$${ventasAumentoEndRow},D${r})>0,SUMIF('Ventas_Aumento_Detalle'!$E$2:$E$${ventasAumentoEndRow},D${r},'Ventas_Aumento_Detalle'!$P$2:$P$${ventasAumentoEndRow}),${cachedPagos}))`,
          cachedPagos
        );
      }
    } else {
      setFormulaCell(
        wsAumento,
        r,
        15,
        `IF(M${r}>0,MAX(0,ROUND(M${r}-J${r},1)),0)`,
        Number(row['Kilos Ganados'] || 0)
      );
      setFormulaCell(
        wsAumento,
        r,
        16,
        `IF(P${r}>0,ROUND(P${r}*(O${r}/100),1),0)`,
        Number(row['Kilos Socio'] || 0)
      );
      setFormulaCell(
        wsAumento,
        r,
        17,
        `IF(P${r}>0,ROUND(P${r}-Q${r},1),0)`,
        Number(row['Kilos Finca'] || 0)
      );
      setFormulaCell(
        wsAumento,
        r,
        18,
        `ROUND(Q${r}*N${r},0)`,
        Number(row['Valor Bruto Socio'] || 0)
      );
    }

    setFormulaCell(
      wsAumento,
      r,
      20,
      `ROUND(S${r}-T${r},0)`,
      Number(row['Neto a Pagar Socio'] || 0)
    );
    setFormulaCell(
      wsAumento,
      r,
      22,
      `ROUND(U${r}-V${r},0)`,
      Number(row['Saldo Pendiente'] || 0)
    );
  });
  if (aumentoRows.length > 0) {
    const totR = aumentoEndRow + 1;
    const sumCols: Array<{ col: number; letter: string; key: string }> = [
      { col: 8, letter: 'I', key: 'Cabezas' },
      { col: 9, letter: 'J', key: 'Peso Inicial (kg)' },
      { col: 11, letter: 'L', key: 'Flete Total' },
      { col: 12, letter: 'M', key: 'Peso Venta (kg)' },
      { col: 15, letter: 'P', key: 'Kilos Ganados' },
      { col: 16, letter: 'Q', key: 'Kilos Socio' },
      { col: 17, letter: 'R', key: 'Kilos Finca' },
      { col: 18, letter: 'S', key: 'Valor Bruto Socio' },
      { col: 19, letter: 'T', key: 'Deducciones' },
      { col: 20, letter: 'U', key: 'Neto a Pagar Socio' },
      { col: 21, letter: 'V', key: 'Pagos Realizados' },
      { col: 22, letter: 'W', key: 'Saldo Pendiente' },
    ];
    for (const sc of sumCols) {
      const totalVal = aumentoRows.reduce((s, r) => s + Number(r[sc.key] || 0), 0);
      setFormulaCell(
        wsAumento,
        totR,
        sc.col,
        `SUM(${sc.letter}2:${sc.letter}${aumentoEndRow})`,
        totalVal
      );
    }
  }
  wsAumento['!cols'] = [
    { wch: 11 },
    { wch: 26 },
    { wch: 18 },
    { wch: 11 },
    { wch: 13 },
    { wch: 24 },
    { wch: 20 },
    { wch: 24 },
    { wch: 10 },
    { wch: 16 },
    { wch: 15 },
    { wch: 15 },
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

  // 4. Hoja Animales Aumento (conectada a Ganado al Aumento 50% por Lote y Socio)
  const wsAnimalesAumento = XLSX.utils.json_to_sheet(
    animalesAumentoRows.length > 0
      ? animalesAumentoRows
      : [
          {
            'ID / Arete': '',
            Lote: '',
            'ID Socio': '',
            Socio: '',
            'Fecha Ingreso': '',
            Raza: '',
            Sexo: '',
            'Peso Ingreso (kg)': 0,
            Estado: 'En Hotel',
            Observaciones: '',
          },
        ]
  );
  animalesAumentoRows.forEach((row, idx) => {
    const r = idx + 2;
    const socioId = String(row['ID Socio'] ?? '');
    const socioName = String(row.Socio ?? '');
    setFormulaCell(
      wsAnimalesAumento,
      r,
      2,
      `IF(B${r}="","",IFERROR(INDEX('Ganado al Aumento 50%'!$A$2:$A$${aumentoEndRow},MATCH(B${r},'Ganado al Aumento 50%'!$D$2:$D$${aumentoEndRow},0)),"${escapeExcelString(socioId)}"))`,
      socioId
    );
    setFormulaCell(
      wsAnimalesAumento,
      r,
      3,
      `IF(C${r}="","",IFERROR(INDEX('Ganado al Aumento 50%'!$B$2:$B$${aumentoEndRow},MATCH(C${r},'Ganado al Aumento 50%'!$A$2:$A$${aumentoEndRow},0)),"${escapeExcelString(socioName)}"))`,
      socioName
    );
  });
  wsAnimalesAumento['!cols'] = [
    { wch: 13 },
    { wch: 11 },
    { wch: 11 },
    { wch: 28 },
    { wch: 14 },
    { wch: 18 },
    { wch: 10 },
    { wch: 17 },
    { wch: 12 },
    { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, wsAnimalesAumento, 'Animales Aumento');

  // 4. Hoja Resumen Independiente (100% conectada a Propio, Animales y Gastos_Sanidad)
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
  resumen.forEach((row, idx) => {
    const r = idx + 2;
    setFormulaCell(
      wsResumen,
      r,
      1,
      `IFERROR(INDEX('Ganado Propio Familia'!$B$2:$B$${propioEndRow},MATCH(A${r},'Ganado Propio Familia'!$A$2:$A$${propioEndRow},0)),"${escapeExcelString(row.nombre)}")`,
      row.nombre
    );
    setFormulaCell(
      wsResumen,
      r,
      2,
      `IFERROR(INDEX('Ganado Propio Familia'!$C$2:$C$${propioEndRow},MATCH(A${r},'Ganado Propio Familia'!$A$2:$A$${propioEndRow},0)),"${escapeExcelString(row.tipoParentesco)}")`,
      row.tipoParentesco
    );
    setFormulaCell(
      wsResumen,
      r,
      3,
      `COUNTIFS('Ganado Propio Familia'!$A$2:$A$${propioEndRow},A${r},'Ganado Propio Familia'!$D$2:$D$${propioEndRow},"<>")`,
      row.lotes
    );
    setFormulaCell(
      wsResumen,
      r,
      5,
      `MAX(SUMIF('Ganado Propio Familia'!$A$2:$A$${propioEndRow},A${r},'Ganado Propio Familia'!$O$2:$O$${propioEndRow}),COUNTIFS('Animales Propios'!$C$2:$C$${animalesEndRow},A${r},'Animales Propios'!$I$2:$I$${animalesEndRow},"Vendido"))`,
      row.cabezasVendidas
    );
    setFormulaCell(
      wsResumen,
      r,
      4,
      `MAX(0,SUMIF('Ganado Propio Familia'!$A$2:$A$${propioEndRow},A${r},'Ganado Propio Familia'!$I$2:$I$${propioEndRow})-F${r}-COUNTIFS('Animales Propios'!$C$2:$C$${animalesEndRow},A${r},'Animales Propios'!$I$2:$I$${animalesEndRow},"Baja"))`,
      row.cabezasActivas
    );
    setFormulaCell(
      wsResumen,
      r,
      6,
      `SUMIF('Ganado Propio Familia'!$A$2:$A$${propioEndRow},A${r},'Ganado Propio Familia'!$J$2:$J$${propioEndRow})`,
      row.kilosIngreso
    );
    setFormulaCell(
      wsResumen,
      r,
      7,
      `SUMIF('Ganado Propio Familia'!$A$2:$A$${propioEndRow},A${r},'Ganado Propio Familia'!$N$2:$N$${propioEndRow})`,
      row.costoPuesto
    );
    setFormulaCell(
      wsResumen,
      r,
      8,
      `SUMIFS('Gastos_Sanidad'!$L$2:$L$${sanidadEndRow},'Gastos_Sanidad'!$C$2:$C$${sanidadEndRow},"Ganado Propio / Familia",'Gastos_Sanidad'!$D$2:$D$${sanidadEndRow},A${r})`,
      row.gastosSanidad
    );
    setFormulaCell(
      wsResumen,
      r,
      9,
      `SUMIF('Ganado Propio Familia'!$A$2:$A$${propioEndRow},A${r},'Ganado Propio Familia'!$P$2:$P$${propioEndRow})`,
      row.ingresoVenta
    );
    setFormulaCell(
      wsResumen,
      r,
      10,
      `SUMIF('Ganado Propio Familia'!$A$2:$A$${propioEndRow},A${r},'Ganado Propio Familia'!$Q$2:$Q$${propioEndRow})`,
      row.utilidadNeta
    );
  });
  if (resumen.length > 0) {
    const totR = 2 + resumen.length;
    const endResumenRow = 1 + resumen.length;
    const cols: Array<{ col: number; letter: string; val: number }> = [
      { col: 3, letter: 'D', val: resumen.reduce((s, r) => s + r.lotes, 0) },
      { col: 4, letter: 'E', val: resumen.reduce((s, r) => s + r.cabezasActivas, 0) },
      { col: 5, letter: 'F', val: resumen.reduce((s, r) => s + r.cabezasVendidas, 0) },
      { col: 6, letter: 'G', val: resumen.reduce((s, r) => s + r.kilosIngreso, 0) },
      { col: 7, letter: 'H', val: resumen.reduce((s, r) => s + r.costoPuesto, 0) },
      { col: 8, letter: 'I', val: resumen.reduce((s, r) => s + r.gastosSanidad, 0) },
      { col: 9, letter: 'J', val: resumen.reduce((s, r) => s + r.ingresoVenta, 0) },
      { col: 10, letter: 'K', val: resumen.reduce((s, r) => s + r.utilidadNeta, 0) },
    ];
    for (const c of cols) {
      setFormulaCell(
        wsResumen,
        totR,
        c.col,
        `SUM(${c.letter}2:${c.letter}${endResumenRow})`,
        c.val
      );
    }
  }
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

  // 5. Hoja Pesajes (conectada a Animales Propios, Ganado Propio Familia y Ganado al Aumento 50%)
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
  pesajesRows.forEach((row, idx) => {
    const r = idx + 2;
    const ownerName = String(row['Integrante / Socio'] ?? '');
    const pesoBase = Number(row['Peso Base (kg)'] || 0);
    const kilosGanados = Number(row['Kilos Ganados Acum.'] || 0);

    setFormulaCell(
      wsPesajes,
      r,
      4,
      `IF(A${r}="Ganado Propio / Familia",IFERROR(INDEX('Ganado Propio Familia'!$B$2:$B$${propioEndRow},MATCH(C${r},'Ganado Propio Familia'!$D$2:$D$${propioEndRow},0)),""),IFERROR(INDEX('Ganado al Aumento 50%'!$B$2:$B$${aumentoEndRow},MATCH(C${r},'Ganado al Aumento 50%'!$D$2:$D$${aumentoEndRow},0)),""))`,
      ownerName
    );
    setFormulaCell(
      wsPesajes,
      r,
      8,
      `IF(A${r}="Ganado Propio / Familia",IF(D${r}<>"",IFERROR(INDEX('Animales Propios'!$H$2:$H$${animalesEndRow},MATCH(D${r},'Animales Propios'!$A$2:$A$${animalesEndRow},0)),0),IFERROR(INDEX('Ganado Propio Familia'!$J$2:$J$${propioEndRow},MATCH(C${r},'Ganado Propio Familia'!$D$2:$D$${propioEndRow},0)),0)),IF(D${r}<>"",IFERROR(INDEX('Animales Aumento'!$H$2:$H$${animalesAumentoEndRow},MATCH(D${r},'Animales Aumento'!$A$2:$A$${animalesAumentoEndRow},0)),0),IFERROR(INDEX('Ganado al Aumento 50%'!$J$2:$J$${aumentoEndRow},MATCH(C${r},'Ganado al Aumento 50%'!$D$2:$D$${aumentoEndRow},0)),0)))`,
      pesoBase
    );
    setFormulaCell(wsPesajes, r, 9, `ROUND(H${r}-I${r},1)`, kilosGanados);
  });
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

  // 6. Hoja Gastos_Sanidad (conectada a Ganado Propio Familia y Ganado al Aumento 50%)
  const sanidadSheetData: Array<Record<string, unknown>> =
    sanidadRows.length > 0
      ? [
          ...sanidadRows,
          {
            'ID Registro': 'TOTAL',
            Fecha: '',
            Linea: 'Consolidado Gastos y Sanidad',
            'ID Integrante / Socio': '',
            'Integrante / Socio': '',
            Lote: '',
            'Animal / Arete': '',
            'Rubro / Categoria': '',
            'Producto / Detalle': '',
            Cabezas: '',
            'Proxima Aplicacion': '',
            'Valor / Monto': sanidadRows.reduce(
              (s, r) => s + Number(r['Valor / Monto'] || 0),
              0
            ),
            'Medio de Pago': '',
            Observaciones: '',
          },
        ]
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
        ];

  const wsSanidad = XLSX.utils.json_to_sheet(sanidadSheetData);
  sanidadRows.forEach((row, idx) => {
    const r = idx + 2;
    const ownerName = String(row['Integrante / Socio'] ?? '');
    setFormulaCell(
      wsSanidad,
      r,
      4,
      `IF(C${r}="General / Finca","General / Finca",IF(C${r}="Ganado Propio / Familia",IFERROR(INDEX('Ganado Propio Familia'!$B$2:$B$${propioEndRow},MATCH(D${r},'Ganado Propio Familia'!$A$2:$A$${propioEndRow},0)),""),IFERROR(INDEX('Ganado al Aumento 50%'!$B$2:$B$${aumentoEndRow},MATCH(D${r},'Ganado al Aumento 50%'!$A$2:$A$${aumentoEndRow},0)),"")))`,
      ownerName
    );
  });
  if (sanidadRows.length > 0) {
    const totR = sanidadEndRow + 1;
    const totalVal = sanidadRows.reduce(
      (s, r) => s + Number(r['Valor / Monto'] || 0),
      0
    );
    setFormulaCell(wsSanidad, totR, 11, `SUM(L2:L${sanidadEndRow})`, totalVal);
  }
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

  // 7. Hoja Ventas_Detalle (conectada a Ganado Propio Familia con cálculo automático de Ingreso Neto)
  const ventasSheetData: Array<Record<string, unknown>> =
    ventasRows.length > 0
      ? [
          ...ventasRows,
          {
            'ID Venta': 'TOTAL',
            Fecha: '',
            'ID Integrante': '',
            'Nombre Integrante': 'Consolidado Ventas Detalladas',
            Lote: '',
            'Arete / Detalle': '',
            Cabezas: ventasRows.reduce((s, r) => s + Number(r.Cabezas || 0), 0),
            'Peso Salida (kg)': ventasRows.reduce(
              (s, r) => s + Number(r['Peso Salida (kg)'] || 0),
              0
            ),
            'Precio Venta / kg': '',
            'Ingreso Neto': ventasRows.reduce(
              (s, r) => s + Number(r['Ingreso Neto'] || 0),
              0
            ),
            Comprador: '',
            Observaciones: '',
          },
        ]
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
        ];

  const wsVentas = XLSX.utils.json_to_sheet(ventasSheetData);
  ventasRows.forEach((row, idx) => {
    const r = idx + 2;
    const nombreInteg = String(row['Nombre Integrante'] ?? '');
    const ingresoNeto = Number(row['Ingreso Neto'] || 0);
    setFormulaCell(
      wsVentas,
      r,
      3,
      `IF(C${r}="","",IFERROR(INDEX('Ganado Propio Familia'!$B$2:$B$${propioEndRow},MATCH(C${r},'Ganado Propio Familia'!$A$2:$A$${propioEndRow},0)),""))`,
      nombreInteg
    );
    setFormulaCell(
      wsVentas,
      r,
      9,
      `IF(H${r}*I${r}>0,ROUND(H${r}*I${r},0),${ingresoNeto})`,
      ingresoNeto
    );
  });
  if (ventasRows.length > 0) {
    const totR = ventasEndRow + 1;
    setFormulaCell(
      wsVentas,
      totR,
      6,
      `SUM(G2:G${ventasEndRow})`,
      ventasRows.reduce((s, r) => s + Number(r.Cabezas || 0), 0)
    );
    setFormulaCell(
      wsVentas,
      totR,
      7,
      `SUM(H2:H${ventasEndRow})`,
      ventasRows.reduce((s, r) => s + Number(r['Peso Salida (kg)'] || 0), 0)
    );
    setFormulaCell(
      wsVentas,
      totR,
      9,
      `SUM(J2:J${ventasEndRow})`,
      ventasRows.reduce((s, r) => s + Number(r['Ingreso Neto'] || 0), 0)
    );
  }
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

  // 9. Hoja Ventas_Aumento_Detalle (conectada a Ganado al Aumento 50%)
  const ventasAumentoSheetData: Array<Record<string, unknown>> =
    ventasAumentoRows.length > 0
      ? [
          ...ventasAumentoRows,
          {
            'ID Venta': 'TOTAL',
            Fecha: '',
            'ID Socio': '',
            'Nombre Socio': 'Consolidado Ventas al Aumento',
            Lote: '',
            'Arete / Detalle': '',
            Cabezas: ventasAumentoRows.reduce(
              (s, r) => s + Number(r.Cabezas || 0),
              0
            ),
            'Peso Base (kg)': ventasAumentoRows.reduce(
              (s, r) => s + Number(r['Peso Base (kg)'] || 0),
              0
            ),
            'Peso Salida (kg)': ventasAumentoRows.reduce(
              (s, r) => s + Number(r['Peso Salida (kg)'] || 0),
              0
            ),
            'Precio Venta / kg': '',
            '% Socio': '',
            'Kg Ganados': ventasAumentoRows.reduce(
              (s, r) => s + Number(r['Kg Ganados'] || 0),
              0
            ),
            'Kg Socio': ventasAumentoRows.reduce(
              (s, r) => s + Number(r['Kg Socio'] || 0),
              0
            ),
            'Valor Bruto Socio': ventasAumentoRows.reduce(
              (s, r) => s + Number(r['Valor Bruto Socio'] || 0),
              0
            ),
            Deducciones: ventasAumentoRows.reduce(
              (s, r) => s + Number(r.Deducciones || 0),
              0
            ),
            'Pago Socio': ventasAumentoRows.reduce(
              (s, r) => s + Number(r['Pago Socio'] || 0),
              0
            ),
            Comprador: '',
            Observaciones: '',
          },
        ]
      : [
          {
            'ID Venta': '',
            Fecha: '',
            'ID Socio': '',
            'Nombre Socio': '',
            Lote: '',
            'Arete / Detalle': '',
            Cabezas: 0,
            'Peso Base (kg)': 0,
            'Peso Salida (kg)': 0,
            'Precio Venta / kg': 0,
            '% Socio': 50,
            'Kg Ganados': 0,
            'Kg Socio': 0,
            'Valor Bruto Socio': 0,
            Deducciones: 0,
            'Pago Socio': 0,
            Comprador: '',
            Observaciones: '',
          },
        ];

  const wsVentasAumento = XLSX.utils.json_to_sheet(ventasAumentoSheetData);
  ventasAumentoRows.forEach((row, idx) => {
    const r = idx + 2;
    const nombreSocio = String(row['Nombre Socio'] ?? '');
    setFormulaCell(
      wsVentasAumento,
      r,
      3,
      `IF(C${r}="","",IFERROR(INDEX('Ganado al Aumento 50%'!$B$2:$B$${aumentoEndRow},MATCH(C${r},'Ganado al Aumento 50%'!$A$2:$A$${aumentoEndRow},0)),"${escapeExcelString(nombreSocio)}"))`,
      nombreSocio
    );
    setFormulaCell(
      wsVentasAumento,
      r,
      11,
      `IF(I${r}>0,MAX(0,ROUND(I${r}-H${r},1)),0)`,
      Number(row['Kg Ganados'] || 0)
    );
    setFormulaCell(
      wsVentasAumento,
      r,
      12,
      `IF(L${r}>0,ROUND(L${r}*(K${r}/100),1),0)`,
      Number(row['Kg Socio'] || 0)
    );
    setFormulaCell(
      wsVentasAumento,
      r,
      13,
      `ROUND(M${r}*J${r},0)`,
      Number(row['Valor Bruto Socio'] || 0)
    );
  });
  if (ventasAumentoRows.length > 0) {
    const totR = ventasAumentoEndRow + 1;
    const sumCols: Array<{
      col: number;
      letter: string;
      key: keyof (typeof ventasAumentoRows)[number];
    }> = [
      { col: 6, letter: 'G', key: 'Cabezas' },
      { col: 7, letter: 'H', key: 'Peso Base (kg)' },
      { col: 8, letter: 'I', key: 'Peso Salida (kg)' },
      { col: 11, letter: 'L', key: 'Kg Ganados' },
      { col: 12, letter: 'M', key: 'Kg Socio' },
      { col: 13, letter: 'N', key: 'Valor Bruto Socio' },
      { col: 14, letter: 'O', key: 'Deducciones' },
      { col: 15, letter: 'P', key: 'Pago Socio' },
    ];
    for (const sc of sumCols) {
      setFormulaCell(
        wsVentasAumento,
        totR,
        sc.col,
        `SUM(${sc.letter}2:${sc.letter}${ventasAumentoEndRow})`,
        ventasAumentoRows.reduce((s, r) => s + Number(r[sc.key] || 0), 0)
      );
    }
  }
  wsVentasAumento['!cols'] = [
    { wch: 12 },
    { wch: 13 },
    { wch: 11 },
    { wch: 26 },
    { wch: 11 },
    { wch: 24 },
    { wch: 10 },
    { wch: 15 },
    { wch: 16 },
    { wch: 17 },
    { wch: 10 },
    { wch: 14 },
    { wch: 13 },
    { wch: 18 },
    { wch: 14 },
    { wch: 14 },
    { wch: 22 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, wsVentasAumento, 'Ventas_Aumento_Detalle');

  // 10. Hoja Instrucciones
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
  const animalAumentoMap = new Map(state.animalesAumento.map((a) => [a.id, a]));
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
      Raza: l.raza || 'Cebú Comercial',
      Cabezas: l.cabezas,
      'Peso Total (kg)': l.pesoTotalKg,
      'Precio / kg': l.precioKg,
      'Flete / Cabeza': getFletePorCabeza(l),
      'Flete Total': l.fleteComision,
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
      const fletePorCab = getFletePorCabeza(l);
      const fleteTotal =
        typeof l.fleteComision === 'number' &&
        Number.isFinite(l.fleteComision)
          ? l.fleteComision
          : calcFleteTotal(l.cabezas, fletePorCab);
      return {
        'ID Socio': l.socioId,
        'Nombre Socio': socioMap.get(l.socioId)?.nombre ?? '',
        'ID Lote': l.id,
        'Fecha Ingreso': l.fechaIngreso,
        Categoria: l.categoria || 'Novillos Levante',
        Raza: l.raza || 'Cebú Comercial',
        'Descripcion Lote': l.descripcionLote,
        Cabezas: l.cabezas,
        'Peso Inicial (kg)': l.pesoInicialKg,
        'Flete / Cabeza': fletePorCab,
        'Flete Total': fleteTotal,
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
  } else if (section === 'animales_aumento') {
    sheetName = 'Animales Aumento';
    fileStem = 'Hotel_Ganadero_Inventario_Aumento';
    rows = state.animalesAumento.map((a) => ({
      'ID / Arete': a.id,
      Lote: a.loteId,
      'ID Socio': a.socioId,
      Socio: socioMap.get(a.socioId)?.nombre ?? '',
      'Fecha Ingreso': a.fechaIngreso,
      Raza: a.raza,
      Sexo: a.sexo,
      'Peso Ingreso (kg)': a.pesoIngresoKg,
      Estado: a.estado,
      Observaciones: a.observaciones ?? '',
    }));
  } else if (section === 'ventas_aumento') {
    sheetName = 'Ventas_Aumento_Detalle';
    fileStem = 'Hotel_Ganadero_Ventas_Aumento';
    rows = state.ventasAumento.map((v) => ({
      'ID Venta': v.id,
      Fecha: v.fecha,
      'ID Socio': v.socioId,
      'Nombre Socio': socioMap.get(v.socioId)?.nombre ?? '',
      Lote: v.loteId,
      'Arete / Detalle': v.areteDetalle,
      Cabezas: v.cabezas,
      'Peso Base (kg)': v.pesoIngresoBaseKg,
      'Peso Salida (kg)': v.pesoSalidaKg,
      'Precio Venta / kg': v.precioVentaKg,
      '% Socio': v.porcentajeSocio,
      'Kg Ganados': v.kilosGanados,
      'Kg Socio': v.kilosSocio,
      'Valor Bruto Socio': v.valorBrutoSocio,
      Deducciones: v.deducciones,
      'Pago Socio': v.pagoSocio,
      Comprador: v.comprador ?? '',
      Observaciones: v.observaciones ?? '',
    }));
  } else if (section === 'pesajes') {
    sheetName = 'Pesajes';
    fileStem = 'Hotel_Ganadero_Pesajes';
    rows = state.pesajes.map((p) => {
      const pesoBase = getPesoBasePesaje(
        p,
        lotePropioMap,
        animalMap,
        loteAumentoMap,
        animalAumentoMap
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
      'Raza',
      'Cabezas',
      'Peso Total (kg)',
      'Precio / kg',
      'Flete / Cabeza',
      'Flete Total',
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
      'Raza',
      'Descripcion Lote',
      'Cabezas',
      'Peso Inicial (kg)',
      'Flete / Cabeza',
      'Flete Total',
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
    animales_aumento: [
      'ID / Arete',
      'Lote',
      'ID Socio',
      'Socio',
      'Fecha Ingreso',
      'Raza',
      'Sexo',
      'Peso Ingreso (kg)',
      'Estado',
      'Observaciones',
    ],
    ventas_aumento: [
      'ID Venta',
      'Fecha',
      'ID Socio',
      'Nombre Socio',
      'Lote',
      'Arete / Detalle',
      'Cabezas',
      'Peso Base (kg)',
      'Peso Salida (kg)',
      'Precio Venta / kg',
      '% Socio',
      'Kg Ganados',
      'Kg Socio',
      'Valor Bruto Socio',
      'Deducciones',
      'Pago Socio',
      'Comprador',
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

  // Agregar fórmulas internas de la hoja cuando exporta una tabla individual .xlsx
  const range = ws['!ref'] ? XLSX.utils.decode_range(ws['!ref']) : null;
  const lastRow = range ? range.e.r + 1 : 1;
  if (lastRow >= 2) {
    if (section === 'propio') {
      for (let r = 2; r <= lastRow; r++) {
        const loteId = String(ws[XLSX.utils.encode_cell({ r: r - 1, c: 3 })]?.v ?? '');
        if (!loteId) continue;
        const fleteV = Number(ws[XLSX.utils.encode_cell({ r: r - 1, c: 12 })]?.v ?? 0);
        const costoV = Number(ws[XLSX.utils.encode_cell({ r: r - 1, c: 13 })]?.v ?? 0);
        const ingV = Number(ws[XLSX.utils.encode_cell({ r: r - 1, c: 15 })]?.v ?? 0);
        const utilV = Number(ws[XLSX.utils.encode_cell({ r: r - 1, c: 16 })]?.v ?? 0);
        setFormulaCell(ws, r, 12, `ROUND(I${r}*L${r},0)`, fleteV);
        setFormulaCell(ws, r, 13, `ROUND(J${r}*K${r}+M${r},0)`, costoV);
        setFormulaCell(ws, r, 16, `IF(P${r}>0,P${r}-N${r},0)`, utilV);
        if (ingV > 0) {
          ws[XLSX.utils.encode_cell({ r: r - 1, c: 15 })].v = ingV;
        }
      }
    } else if (section === 'aumento') {
      for (let r = 2; r <= lastRow; r++) {
        const loteId = String(ws[XLSX.utils.encode_cell({ r: r - 1, c: 2 })]?.v ?? '');
        if (!loteId) continue;
        const fleteTot = Number(ws[XLSX.utils.encode_cell({ r: r - 1, c: 10 })]?.v ?? 0);
        const kgGan = Number(ws[XLSX.utils.encode_cell({ r: r - 1, c: 14 })]?.v ?? 0);
        const kgSoc = Number(ws[XLSX.utils.encode_cell({ r: r - 1, c: 15 })]?.v ?? 0);
        const kgFin = Number(ws[XLSX.utils.encode_cell({ r: r - 1, c: 16 })]?.v ?? 0);
        const valBru = Number(ws[XLSX.utils.encode_cell({ r: r - 1, c: 17 })]?.v ?? 0);
        const netoPag = Number(ws[XLSX.utils.encode_cell({ r: r - 1, c: 19 })]?.v ?? 0);
        const saldoP = Number(ws[XLSX.utils.encode_cell({ r: r - 1, c: 21 })]?.v ?? 0);
        setFormulaCell(ws, r, 10, `ROUND(H${r}*J${r},0)`, fleteTot);
        setFormulaCell(ws, r, 14, `IF(L${r}>0,MAX(0,ROUND(L${r}-I${r},1)),0)`, kgGan);
        setFormulaCell(ws, r, 15, `IF(O${r}>0,ROUND(O${r}*(N${r}/100),1),0)`, kgSoc);
        setFormulaCell(ws, r, 16, `IF(O${r}>0,ROUND(O${r}-P${r},1),0)`, kgFin);
        setFormulaCell(ws, r, 17, `ROUND(P${r}*M${r},0)`, valBru);
        setFormulaCell(ws, r, 19, `ROUND(R${r}-S${r},0)`, netoPag);
        setFormulaCell(ws, r, 21, `ROUND(T${r}-U${r},0)`, saldoP);
      }
    } else if (section === 'ventas_aumento') {
      for (let r = 2; r <= lastRow; r++) {
        const idV = String(ws[XLSX.utils.encode_cell({ r: r - 1, c: 0 })]?.v ?? '');
        if (!idV) continue;
        const kgGan = Number(ws[XLSX.utils.encode_cell({ r: r - 1, c: 11 })]?.v ?? 0);
        const kgSoc = Number(ws[XLSX.utils.encode_cell({ r: r - 1, c: 12 })]?.v ?? 0);
        const valBru = Number(ws[XLSX.utils.encode_cell({ r: r - 1, c: 13 })]?.v ?? 0);
        setFormulaCell(ws, r, 11, `IF(I${r}>0,MAX(0,ROUND(I${r}-H${r},1)),0)`, kgGan);
        setFormulaCell(ws, r, 12, `IF(L${r}>0,ROUND(L${r}*(K${r}/100),1),0)`, kgSoc);
        setFormulaCell(ws, r, 13, `ROUND(M${r}*J${r},0)`, valBru);
      }
    } else if (section === 'pesajes') {
      for (let r = 2; r <= lastRow; r++) {
        const idP = String(ws[XLSX.utils.encode_cell({ r: r - 1, c: 1 })]?.v ?? '');
        if (!idP) continue;
        const kgGan = Number(ws[XLSX.utils.encode_cell({ r: r - 1, c: 8 })]?.v ?? 0);
        setFormulaCell(ws, r, 8, `ROUND(G${r}-H${r},1)`, kgGan);
      }
    } else if (section === 'ventas') {
      for (let r = 2; r <= lastRow; r++) {
        const idV = String(ws[XLSX.utils.encode_cell({ r: r - 1, c: 0 })]?.v ?? '');
        if (!idV) continue;
        const ing = Number(ws[XLSX.utils.encode_cell({ r: r - 1, c: 9 })]?.v ?? 0);
        setFormulaCell(ws, r, 9, `IF(H${r}*I${r}>0,ROUND(H${r}*I${r},0),${ing})`, ing);
      }
    }
  }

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

export async function exportAllToSingleCsv(
  state: AppDataState
): Promise<ExportFileResult> {
  const wb = buildFullWorkbook(state);
  const blocks: string[] = [];

  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    const csvBody = XLSX.utils.sheet_to_csv(ws).trimEnd();
    blocks.push(`[SECCION: ${sheetName}]\n${csvBody}`);
  }

  const unifiedCsv = blocks.join('\n\n');
  const blob = new Blob(['\uFEFF' + unifiedCsv], {
    type: 'text/csv;charset=utf-8;',
  });
  const datePart = new Date().toISOString().slice(0, 10);
  const fileName = `Hotel_Ganadero_Completo_${datePart}.csv`;

  const pickerRes = await saveBlobWithPicker(
    blob,
    fileName,
    'Archivo CSV Completo (.csv)',
    'text/csv',
    '.csv'
  );
  if (pickerRes) {
    return pickerRes;
  }

  triggerBlobDownload(blob, fileName);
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

    if (
      /^total$/i.test(integranteIdRaw) ||
      (!integranteIdRaw && !nombreIntegranteRaw && !loteIdRaw)
    ) {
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
    const fletePorCabRaw = parseLocalizedNumber(
      getField(row, [
        'Flete / Cabeza',
        'Flete/Cabeza',
        'Flete por Cabeza',
        'Flete Cabeza',
      ]),
      -1
    );
    const fleteTotalRaw = Math.max(
      0,
      parseLocalizedNumber(
        getField(row, [
          'Flete Total',
          'Flete / Comision',
          'Flete/Comision',
          'Flete',
          'Comision',
        ])
      )
    );
    const fletePorCabeza =
      fletePorCabRaw >= 0
        ? Math.round(fletePorCabRaw)
        : cabezas > 0
        ? Math.round(fleteTotalRaw / cabezas)
        : 0;
    const fleteComision =
      fleteTotalRaw > 0
        ? Math.round(fleteTotalRaw)
        : calcFleteTotal(cabezas, fletePorCabeza);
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
        raza:
          String(
            getField(row, ['Raza', 'Raza Ganado']) ?? 'Cebú Comercial'
          ).trim() || 'Cebú Comercial',
        cabezas,
        pesoTotalKg,
        precioKg,
        fletePorCabeza,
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
    if (/^total$/i.test(idRaw) || (!idRaw && !loteRaw)) return;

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

    if (
      /^total$/i.test(socioIdRaw) ||
      (!socioIdRaw && !nombreSocioRaw && !loteIdRaw)
    ) {
      return;
    }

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
    const fletePorCabRaw = parseLocalizedNumber(
      getField(row, [
        'Flete / Cabeza',
        'Flete/Cabeza',
        'Flete por Cabeza',
        'Flete Cabeza',
      ]),
      -1
    );
    const fleteTotalRaw = Math.max(
      0,
      parseLocalizedNumber(
        getField(row, [
          'Flete Total',
          'Flete / Comision',
          'Flete/Comision',
          'Flete',
          'Comision',
        ])
      )
    );
    const fletePorCabeza =
      fletePorCabRaw >= 0
        ? Math.round(fletePorCabRaw)
        : cabezas > 0
        ? Math.round(fleteTotalRaw / cabezas)
        : 0;
    const fleteComision =
      fleteTotalRaw > 0
        ? Math.round(fleteTotalRaw)
        : calcFleteTotal(cabezas, fletePorCabeza);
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
        raza:
          String(
            getField(row, ['Raza', 'Raza Ganado']) ?? 'Cebú Comercial'
          ).trim() || 'Cebú Comercial',
        descripcionLote:
          String(
            getField(row, ['Descripcion Lote', 'Descripcion', 'Detalle']) ??
              'Lote al Aumento'
          ).trim() || 'Lote al Aumento',
        cabezas,
        pesoInicialKg,
        fletePorCabeza,
        fleteComision,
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
    if (/^total$/i.test(idRaw) || (!loteId && !idRaw && peso <= 0)) return;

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
    if (
      /^total$/i.test(idRaw) ||
      (!loteRaw && !idRaw && !producto && montoRaw <= 0)
    ) {
      return;
    }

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
      /^total$/i.test(idRaw) ||
      (!idRaw &&
        !loteRaw &&
        !areteDetalleRaw &&
        pesoSalidaKg <= 0 &&
        ingresoRaw <= 0)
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

function parseAnimalesAumentoSheetRows(
  rows: Array<Record<string, unknown>>
): AnimalAumento[] {
  const animales: AnimalAumento[] = [];
  rows.forEach((row, idx) => {
    const idRaw = String(
      getField(row, ['ID / Arete', 'Arete', 'ID Animal', 'ID']) ?? ''
    ).trim();
    const loteRaw = String(getField(row, ['Lote', 'ID Lote']) ?? '').trim();
    if (/^total$/i.test(idRaw) || (!idRaw && !loteRaw)) return;

    const estadoRaw = String(getField(row, ['Estado']) ?? 'En Hotel').trim();
    let estado: EstadoAnimal = 'En Hotel';
    if (/vendid/i.test(estadoRaw)) estado = 'Vendido';
    else if (/baja|muert|descart/i.test(estadoRaw)) estado = 'Baja';

    const sexoRaw = String(getField(row, ['Sexo']) ?? 'Macho').trim();
    let sexo: SexoAnimal = 'Macho';
    if (/mixt/i.test(sexoRaw)) sexo = 'Mixto';
    else if (/hembr|vac|novill[a]/i.test(sexoRaw)) sexo = 'Hembra';

    animales.push({
      id: idRaw || `AAU-${String(idx + 1).padStart(3, '0')}`,
      loteId: loteRaw || 'AUM-01',
      socioId:
        String(getField(row, ['ID Socio', 'Socio ID']) ?? 'SOC-01').trim() ||
        'SOC-01',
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

function parseVentasAumentoSheetRows(
  rows: Array<Record<string, unknown>>
): VentaParcialAumento[] {
  const list: VentaParcialAumento[] = [];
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
    const pesoIngresoBaseKg = Math.max(
      0,
      parseLocalizedNumber(
        getField(row, ['Peso Base (kg)', 'Peso Base', 'Peso Inicial'])
      )
    );
    const precioVentaKg = Math.max(
      0,
      parseLocalizedNumber(
        getField(row, ['Precio Venta / kg', 'Precio Venta/kg', 'Precio / kg', 'Precio'])
      )
    );
    const porcentajeSocio = parseLocalizedNumber(
      getField(row, ['% Socio', 'Porcentaje Socio', 'Porcentaje']),
      50
    );

    if (
      /^total$/i.test(idRaw) ||
      (!idRaw && !loteRaw && !areteDetalleRaw && pesoSalidaKg <= 0)
    ) {
      return;
    }

    const kilosGanadosRaw = parseLocalizedNumber(
      getField(row, ['Kg Ganados', 'Kilos Ganados']),
      -1
    );
    const kilosGanados =
      kilosGanadosRaw >= 0
        ? kilosGanadosRaw
        : pesoSalidaKg > 0
        ? Math.max(0, Number((pesoSalidaKg - pesoIngresoBaseKg).toFixed(1)))
        : 0;
    const kilosSocio = Number(
      (kilosGanados * (porcentajeSocio / 100)).toFixed(1)
    );
    const kilosFinca = Number(Math.max(0, kilosGanados - kilosSocio).toFixed(1));
    const valorTotalVenta = Math.round(pesoSalidaKg * precioVentaKg);
    const valorBrutoRaw = parseLocalizedNumber(
      getField(row, ['Valor Bruto Socio', 'Bruto Socio']),
      -1
    );
    const valorBrutoSocio =
      valorBrutoRaw >= 0
        ? Math.round(valorBrutoRaw)
        : Math.round(kilosSocio * precioVentaKg);
    const deducciones = Math.max(
      0,
      Math.round(parseLocalizedNumber(getField(row, ['Deducciones'])))
    );
    const pagoSocio = Math.max(
      0,
      Math.round(parseLocalizedNumber(getField(row, ['Pago Socio', 'Pagos'])))
    );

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
      id: idRaw || `VAUM-${String(idx + 1).padStart(2, '0')}`,
      fecha: parseExcelDate(getField(row, ['Fecha', 'Fecha Venta'])),
      socioId:
        String(getField(row, ['ID Socio', 'Socio ID']) ?? 'SOC-01').trim() ||
        'SOC-01',
      loteId: loteRaw || 'AUM-01',
      animalIds,
      areteDetalle,
      cabezas,
      pesoIngresoBaseKg,
      pesoSalidaKg,
      precioVentaKg,
      porcentajeSocio: porcentajeSocio > 0 ? porcentajeSocio : 50,
      kilosGanados,
      kilosSocio,
      kilosFinca,
      valorTotalVenta,
      valorBrutoSocio,
      deducciones,
      pagoSocio,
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
          animalesAumentoCount: 0,
          ventasAumentoCount: 0,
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
        lotesPropios: data.lotesPropios.map((l) => ({
          ...l,
          raza: l.raza || 'Cebú Comercial',
          fletePorCabeza: getFletePorCabeza(l),
        })),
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
              raza: l.raza || 'Cebú Comercial',
            }))
          : [],
        animalesAumento: Array.isArray(data.animalesAumento)
          ? data.animalesAumento
          : [],
        ventasAumento: Array.isArray(data.ventasAumento)
          ? data.ventasAumento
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
        animalesAumentoCount: normalized.animalesAumento.length,
        ventasAumentoCount: normalized.ventasAumento.length,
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
        animalesAumentoCount: 0,
        ventasAumentoCount: 0,
        pesajesCount: 0,
        sanidadGastosCount: 0,
        warnings,
        errors: ['No se pudo leer el archivo JSON. Verifica que no esté dañado.'],
      };
    }
  }

  try {
    const buffer = await file.arrayBuffer();
    const isCsv = lower.endsWith('.csv');
    let wb: XLSX.WorkBook;

    if (isCsv) {
      const rawText = new TextDecoder('utf-8').decode(buffer).replace(/^\uFEFF/, '');
      if (rawText.includes('[SECCION:')) {
        wb = XLSX.utils.book_new();
        const sectionMatches = rawText.split(/^\[SECCION:\s*([^\]]+)\]\s*$/m);
        for (let i = 1; i < sectionMatches.length; i += 2) {
          const secName = sectionMatches[i].trim();
          const secCsv = (sectionMatches[i + 1] ?? '').trim();
          if (!secName || !secCsv) continue;
          const secWb = XLSX.read(secCsv, { type: 'string', cellDates: true });
          const firstSheet = secWb.SheetNames[0];
          if (firstSheet && secWb.Sheets[firstSheet]) {
            XLSX.utils.book_append_sheet(
              wb,
              secWb.Sheets[firstSheet],
              secName.slice(0, 31)
            );
          }
        }
      } else {
        wb = XLSX.read(rawText, { type: 'string', cellDates: true });
      }
    } else {
      wb = XLSX.read(buffer, { type: 'array', cellDates: true });
    }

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
        animalesAumentoCount: 0,
        ventasAumentoCount: 0,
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
    let animalesAumento: AnimalAumento[] = [];
    let ventasAumento: VentaParcialAumento[] = [];
    let pesajes: PesajeRecord[] = [];
    let sanidadGastos: SanidadGastoRecord[] = [];

    let foundPropioSheet = false;
    let foundAnimalesSheet = false;
    let foundVentasSheet = false;
    let foundAumentoSheet = false;
    let foundAnimalesAumentoSheet = false;
    let foundVentasAumentoSheet = false;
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
      const looksLikeVentasAumento =
        (normName.includes('venta') && normName.includes('aumento')) ||
        (headerKeys.some((h) => h.includes('idventa')) &&
          headerKeys.some(
            (h) =>
              h.includes('idsocio') ||
              h.includes('valorbrutosocio') ||
              h.includes('pagosocio')
          ));
      const looksLikeVentas =
        !looksLikeVentasAumento &&
        (normName.includes('venta') ||
          headerKeys.some(
            (h) =>
              h.includes('idventa') ||
              h.includes('pesosalidakg') ||
              h.includes('aretedetalle')
          ));
      const looksLikeAnimalesAumento =
        (normName.includes('animal') && normName.includes('aumento')) ||
        (headerKeys.some(
          (h) => h.includes('arete') || h.includes('pesoingreso')
        ) &&
          headerKeys.some((h) => h.includes('idsocio') || h === 'socio'));
      const looksLikeAnimales =
        !looksLikeAnimalesAumento &&
        (normName.includes('animal') ||
          headerKeys.some((h) => h.includes('arete') || h === 'raza')) &&
        !normName.includes('propio') &&
        !normName.includes('aumento');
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
      } else if (looksLikeVentasAumento) {
        foundVentasAumentoSheet = true;
        ventasAumento = parseVentasAumentoSheetRows(rows);
      } else if (looksLikeVentas) {
        foundVentasSheet = true;
        ventasPropios = parseVentasSheetRows(rows);
      } else if (looksLikeAnimalesAumento) {
        foundAnimalesAumentoSheet = true;
        animalesAumento = parseAnimalesAumentoSheetRows(rows);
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
      !foundAnimalesAumentoSheet &&
      !foundVentasAumentoSheet &&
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
        animalesAumentoCount: 0,
        ventasAumentoCount: 0,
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
    const finalAnimalesAumento = foundAnimalesAumentoSheet
      ? animalesAumento
      : currentState.animalesAumento;
    const finalVentasAumento = foundVentasAumentoSheet
      ? ventasAumento
      : currentState.ventasAumento;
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
      animalesAumento: finalAnimalesAumento,
      ventasAumento: finalVentasAumento,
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
      animalesAumentoCount: finalAnimalesAumento.length,
      ventasAumentoCount: finalVentasAumento.length,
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
      animalesAumentoCount: 0,
      ventasAumentoCount: 0,
      pesajesCount: 0,
      sanidadGastosCount: 0,
      warnings,
      errors: [
        'Error al procesar el archivo Excel/CSV. Asegúrate de que sea un archivo .xlsx, .xls o .csv válido.',
      ],
    };
  }
}
