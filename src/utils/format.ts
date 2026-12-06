import {
  AnimalPropio,
  Integrante,
  LineaGasto,
  LoteAumento,
  LotePropio,
  MetricasAumento,
  PesajeRecord,
  ResumenIntegranteRow,
  SIN_LOTE_ID,
  SanidadGastoRecord,
  SocioAumento,
  VentaParcialAumento,
  VentaParcialPropio,
} from '../types/cattle';

export function formatCurrency(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  const absFormatted = new Intl.NumberFormat('es-CO', {
    maximumFractionDigits: 0,
  }).format(Math.abs(safe));
  return safe < 0 ? `-$${absFormatted}` : `$${absFormatted}`;
}

export function formatKg(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const hasDecimals = Math.abs(safe % 1) > 0.001;
  return `${new Intl.NumberFormat('es-CO', {
    minimumFractionDigits: hasDecimals ? 1 : 0,
    maximumFractionDigits: 1,
  }).format(safe)} kg`;
}

export function formatNumber(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('es-CO', {
    maximumFractionDigits: 2,
  }).format(safe);
}

export function formatDateTime(iso: string): string {
  if (!iso) return 'Sin fecha';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('es-CO', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatTimeOnly(iso: string): string {
  if (!iso) return '--:--:--';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--:--:--';
  return date.toLocaleTimeString('es-CO', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function nextSequentialId(
  existingIds: string[],
  prefix: string,
  padLength = 2
): string {
  let maxNum = 0;
  const regex = new RegExp(`^${prefix}-(\\d+)$`, 'i');
  for (const id of existingIds) {
    const match = id.trim().match(regex);
    if (match) {
      const parsed = parseInt(match[1], 10);
      if (!Number.isNaN(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  const next = maxNum + 1;
  return `${prefix}-${String(next).padStart(padLength, '0')}`;
}

export function generateNextIntegranteId(integrantes: Integrante[]): string {
  return nextSequentialId(
    integrantes.map((i) => i.id),
    'INT',
    2
  );
}

export function generateNextSocioId(socios: SocioAumento[]): string {
  return nextSequentialId(
    socios.map((s) => s.id),
    'SOC',
    2
  );
}

export function generateNextLotePropioId(lotes: LotePropio[]): string {
  return nextSequentialId(
    lotes.map((l) => l.id),
    'Lote',
    2
  );
}

export function generateNextLoteAumentoId(lotes: LoteAumento[]): string {
  return nextSequentialId(
    lotes.map((l) => l.id),
    'AUM',
    2
  );
}

export function generateNextPesajeId(pesajes: PesajeRecord[]): string {
  return nextSequentialId(
    pesajes.map((p) => p.id),
    'PES',
    2
  );
}

export function generateNextSanidadId(registros: SanidadGastoRecord[]): string {
  return nextSequentialId(
    registros.map((r) => r.id),
    'SAN',
    2
  );
}

export function generateNextVentaPropioId(ventas: VentaParcialPropio[]): string {
  return nextSequentialId(
    ventas.map((v) => v.id),
    'VEN',
    2
  );
}

export function generateNextVentaAumentoId(
  ventas: VentaParcialAumento[]
): string {
  return nextSequentialId(
    ventas.map((v) => v.id),
    'VAUM',
    2
  );
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function diffDaysBetween(startDate: string, endDate: string): number {
  if (!startDate || !endDate) return 0;
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
  return Math.max(0, Math.round((end.getTime() - start.getTime()) / 86400000));
}

export function diffSignedDaysBetween(
  fromDate: string,
  toDate: string
): number | null {
  if (!fromDate || !toDate) return null;
  const start = new Date(`${fromDate.slice(0, 10)}T00:00:00`);
  const end = new Date(`${toDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  return Math.round((end.getTime() - start.getTime()) / 86400000);
}

export interface GdpMetrics {
  dias: number;
  kilosGanados: number;
  gdpKgDia: number | null;
  gdpGramosDia: number | null;
  rendimientoPct: number | null;
}

export function calcGdpInfo(
  pesoInicialKg: number,
  pesoFinalKg: number,
  fechaInicio: string,
  fechaFin: string,
  cabezas = 1
): GdpMetrics {
  const dias = diffDaysBetween(fechaInicio, fechaFin);
  const kilosGanados = pesoFinalKg - pesoInicialKg;
  const safeCab = Math.max(1, cabezas);
  const gdpKgDia =
    dias > 0 ? kilosGanados / (dias * safeCab) : null;
  const gdpGramosDia =
    gdpKgDia !== null ? Math.round(gdpKgDia * 1000) : null;
  const rendimientoPct =
    pesoInicialKg > 0 ? (kilosGanados / pesoInicialKg) * 100 : null;
  return {
    dias,
    kilosGanados,
    gdpKgDia,
    gdpGramosDia,
    rendimientoPct,
  };
}

export interface RefuerzoAlertInfo {
  status: 'vencido' | 'hoy' | 'proximo' | 'programado';
  daysDiff: number;
  badgeText: string;
  isPendingAlert: boolean;
}

export function getRefuerzoAlertInfo(
  proximaAplicacion?: string,
  todayStr = getTodayIsoDate()
): RefuerzoAlertInfo | null {
  const clean = (proximaAplicacion ?? '').trim();
  if (!clean) return null;
  const daysDiff = diffSignedDaysBetween(todayStr, clean);
  if (daysDiff === null) return null;

  if (daysDiff < 0) {
    const abs = Math.abs(daysDiff);
    return {
      status: 'vencido',
      daysDiff,
      badgeText: `Vencido hace ${abs} ${abs === 1 ? 'día' : 'días'}`,
      isPendingAlert: true,
    };
  }
  if (daysDiff === 0) {
    return {
      status: 'hoy',
      daysDiff: 0,
      badgeText: 'Aplicar hoy',
      isPendingAlert: true,
    };
  }
  if (daysDiff <= 15) {
    return {
      status: 'proximo',
      daysDiff,
      badgeText: `En ${daysDiff} ${daysDiff === 1 ? 'día' : 'días'}`,
      isPendingAlert: true,
    };
  }
  return {
    status: 'programado',
    daysDiff,
    badgeText: `En ${daysDiff} días`,
    isPendingAlert: false,
  };
}

export function calcFleteTotal(
  cabezas: number,
  fletePorCabeza: number
): number {
  const cab = Math.max(0, Number(cabezas) || 0);
  const tarifa = Math.max(0, Number(fletePorCabeza) || 0);
  return Math.round(cab * tarifa);
}

export function getFletePorCabeza(
  lote: Pick<LotePropio, 'cabezas' | 'fletePorCabeza'> & {
    fleteComision?: number;
  }
): number {
  if (
    typeof lote.fletePorCabeza === 'number' &&
    Number.isFinite(lote.fletePorCabeza) &&
    lote.fletePorCabeza >= 0
  ) {
    return lote.fletePorCabeza;
  }
  return lote.cabezas > 0
    ? Math.round((lote.fleteComision || 0) / lote.cabezas)
    : 0;
}

export function calcCostoPuesto(
  pesoTotalKg: number,
  precioKg: number,
  fleteComision: number
): number {
  const peso = Math.max(0, Number(pesoTotalKg) || 0);
  const precio = Math.max(0, Number(precioKg) || 0);
  const flete = Math.max(0, Number(fleteComision) || 0);
  return Math.round(peso * precio + flete);
}

export function hasLotePropioVenta(lote: LotePropio): boolean {
  return (lote.cabezasVendidas || 0) > 0 || (lote.ingresoNetoVenta || 0) > 0;
}

export function calcUtilidadLotePropio(lote: LotePropio): number {
  if (!hasLotePropioVenta(lote)) return 0;
  return (lote.ingresoNetoVenta || 0) - (lote.costoTotalPuesto || 0);
}

export function resolveSanidadOwnerId(
  record: SanidadGastoRecord,
  lotesPropios: LotePropio[],
  lotesAumento: LoteAumento[]
): string | undefined {
  if (record.ownerId) return record.ownerId;
  if (record.linea === 'propio' && record.loteId && record.loteId !== SIN_LOTE_ID) {
    return lotesPropios.find((l) => l.id === record.loteId)?.integranteId;
  }
  if (record.linea === 'aumento' && record.loteId && record.loteId !== SIN_LOTE_ID) {
    return lotesAumento.find((l) => l.id === record.loteId)?.socioId;
  }
  return undefined;
}

export function getLineaGastoLabel(linea: LineaGasto): string {
  if (linea === 'propio') return 'Ganado Propio / Familia';
  if (linea === 'aumento') return 'Ganado al Aumento (50%)';
  return 'General / Finca';
}

export function calcGastosPorLoteMap(
  sanidadGastos: SanidadGastoRecord[],
  linea: LineaGasto
): Map<string, number> {
  const map = new Map<string, number>();
  for (const r of sanidadGastos) {
    if (r.linea !== linea) continue;
    if (!r.loteId || r.loteId === SIN_LOTE_ID) continue;
    map.set(r.loteId, (map.get(r.loteId) ?? 0) + (r.costoTotal || 0));
  }
  return map;
}

export function calcResumenPorIntegrante(
  integrantes: Integrante[],
  lotes: LotePropio[],
  animales: AnimalPropio[],
  sanidadGastos: SanidadGastoRecord[] = []
): ResumenIntegranteRow[] {
  const loteOwnerMap = new Map(lotes.map((l) => [l.id, l.integranteId]));

  return integrantes.map((integrante) => {
    const memberLots = lotes.filter((l) => l.integranteId === integrante.id);
    const memberAnimals = animales.filter((a) => a.integranteId === integrante.id);

    let cabezasActivas = 0;
    let cabezasVendidas = 0;

    for (const lote of memberLots) {
      const lotAnimals = memberAnimals.filter((a) => a.loteId === lote.id);
      if (lotAnimals.length > 0) {
        const activasEnFicha = lotAnimals.filter((a) => a.estado === 'En Hotel').length;
        const vendidasEnFicha = lotAnimals.filter((a) => a.estado === 'Vendido').length;
        const vendidas = Math.max(lote.cabezasVendidas || 0, vendidasEnFicha);
        const bajas = lotAnimals.filter((a) => a.estado === 'Baja').length;
        const activas =
          lote.cabezasVendidas > vendidasEnFicha
            ? Math.max(0, lote.cabezas - vendidas - bajas)
            : activasEnFicha;
        cabezasActivas += activas;
        cabezasVendidas += vendidas;
      } else {
        const vendidas = Math.min(lote.cabezas, Math.max(0, lote.cabezasVendidas || 0));
        cabezasVendidas += vendidas;
        cabezasActivas += Math.max(0, lote.cabezas - vendidas);
      }
    }

    const gastosSanidad = sanidadGastos.reduce((acc, g) => {
      if (g.linea !== 'propio') return acc;
      const owner = g.ownerId || loteOwnerMap.get(g.loteId);
      return owner === integrante.id ? acc + (g.costoTotal || 0) : acc;
    }, 0);

    const kilosIngreso = memberLots.reduce((acc, l) => acc + (l.pesoTotalKg || 0), 0);
    const costoPuesto = memberLots.reduce((acc, l) => acc + (l.costoTotalPuesto || 0), 0);
    const ingresoVenta = memberLots.reduce((acc, l) => acc + (l.ingresoNetoVenta || 0), 0);
    const utilidadNeta = memberLots.reduce(
      (acc, l) => acc + calcUtilidadLotePropio(l),
      0
    );

    return {
      id: integrante.id,
      nombre: integrante.nombre,
      tipoParentesco: integrante.tipoParentesco,
      lotes: memberLots.length,
      cabezasActivas,
      cabezasVendidas,
      kilosIngreso,
      costoPuesto,
      gastosSanidad,
      ingresoVenta,
      utilidadNeta,
    };
  });
}

export function calcMetricasAumento(lote: LoteAumento): MetricasAumento {
  const pesoInicial = Math.max(0, Number(lote.pesoInicialKg) || 0);
  const pesoBaseVendido =
    typeof lote.pesoBaseVendidoKg === 'number' && lote.pesoBaseVendidoKg > 0
      ? lote.pesoBaseVendidoKg
      : pesoInicial;
  const pesoVenta = Math.max(0, Number(lote.pesoVentaKg) || 0);
  const precioVenta = Math.max(0, Number(lote.precioVentaKg) || 0);
  const pct = Math.min(100, Math.max(0, Number(lote.porcentajeSocio) ?? 50));
  const deducciones = Math.max(0, Number(lote.deducciones) || 0);
  const pagosRealizados = Math.max(0, Number(lote.pagosRealizados) || 0);

  const tieneVenta = pesoVenta > 0 || (lote.cabezasVendidas ?? 0) > 0;
  const kilosGanados =
    pesoVenta > 0 ? Math.max(0, pesoVenta - pesoBaseVendido) : 0;
  const kilosSocio = kilosGanados * (pct / 100);
  const kilosFinca = kilosGanados - kilosSocio;
  const valorBrutoSocio =
    typeof lote.valorBrutoSocioAcum === 'number' &&
    lote.valorBrutoSocioAcum >= 0 &&
    pesoVenta > 0
      ? Math.round(lote.valorBrutoSocioAcum)
      : Math.round(kilosSocio * precioVenta);
  const netoPagarSocio = Math.round(valorBrutoSocio - deducciones);
  const saldoPendiente = Math.round(netoPagarSocio - pagosRealizados);

  return {
    kilosGanados,
    kilosSocio,
    kilosFinca,
    valorBrutoSocio,
    deducciones,
    netoPagarSocio,
    pagosRealizados,
    saldoPendiente,
    tieneVenta,
  };
}
