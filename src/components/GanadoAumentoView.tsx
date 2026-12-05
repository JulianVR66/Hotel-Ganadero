import React, { useMemo, useState } from 'react';
import {
  Plus,
  Edit3,
  Trash2,
  UserPlus,
  Download,
  DollarSign,
  X,
  AlertCircle,
  Scale,
  Layers,
  Stethoscope,
  Search,
  Printer,
} from 'lucide-react';
import {
  CATEGORIAS_GANADO,
  LoteAumento,
  PesajeRecord,
  SanidadGastoRecord,
  SocioAumento,
} from '../types/cattle';
import {
  calcGdpInfo,
  calcMetricasAumento,
  formatCurrency,
  formatKg,
  generateNextLoteAumentoId,
  generateNextSocioId,
  getRefuerzoAlertInfo,
  getTodayIsoDate,
} from '../utils/format';
import { CsvSection } from '../utils/excel';
import { CategorySelect } from './CategorySelect';
import { RazaGanadoSelect } from './RazaGanadoSelect';
import { LotOption, PesajesSection } from './PesajesSection';
import { SanidadSection } from './SanidadSection';
import { SanidadAlertsBanner } from './SanidadAlertsBanner';
import { ReceiptModalData } from './VentaReceiptModal';

interface GanadoAumentoViewProps {
  socios: SocioAumento[];
  lotesAumento: LoteAumento[];
  pesajes: PesajeRecord[];
  sanidadGastos: SanidadGastoRecord[];
  onSaveSocio: (socio: SocioAumento, isNew: boolean) => void;
  onDeleteSocio: (id: string) => void;
  onSaveLoteAumento: (lote: LoteAumento, isNew: boolean) => void;
  onDeleteLoteAumento: (id: string) => void;
  onSavePesaje: (pesaje: PesajeRecord, isNew: boolean) => void;
  onDeletePesaje: (id: string) => void;
  onSaveSanidad: (record: SanidadGastoRecord, isNew: boolean) => void;
  onDeleteSanidad: (id: string) => void;
  onExportCsv: (section: CsvSection) => void;
  onOpenReceipt: (receipt: ReceiptModalData) => void;
}

type AumentoSubTab = 'lotes' | 'pesajes' | 'sanidad';

export const GanadoAumentoView: React.FC<GanadoAumentoViewProps> = ({
  socios,
  lotesAumento,
  pesajes,
  sanidadGastos,
  onSaveSocio,
  onDeleteSocio,
  onSaveLoteAumento,
  onDeleteLoteAumento,
  onSavePesaje,
  onDeletePesaje,
  onSaveSanidad,
  onDeleteSanidad,
  onExportCsv,
  onOpenReceipt,
}) => {
  const [selectedSocioId, setSelectedSocioId] = useState<string>('ALL');
  const [subTab, setSubTab] = useState<AumentoSubTab>('lotes');
  const [filterLoteId, setFilterLoteId] = useState<string>('ALL');
  const [filterCategoria, setFilterCategoria] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [socioModal, setSocioModal] = useState<{
    isNew: boolean;
    form: SocioAumento;
  } | null>(null);

  const [loteModal, setLoteModal] = useState<{
    isNew: boolean;
    form: LoteAumento;
  } | null>(null);

  const [pagoModal, setPagoModal] = useState<{
    lote: LoteAumento;
    abonoNuevo: number;
    pagosTotales: number;
    fechaLiquidacion: string;
    observaciones: string;
  } | null>(null);

  const [confirmDelete, setConfirmDelete] = useState<{
    type: 'socio' | 'lote';
    id: string;
    label: string;
  } | null>(null);

  const socioMap = useMemo(
    () => new Map(socios.map((s) => [s.id, s])),
    [socios]
  );

  const availableCategories = useMemo(() => {
    const set = new Set<string>(CATEGORIAS_GANADO);
    lotesAumento.forEach((l) => {
      if (l.categoria) set.add(l.categoria);
    });
    return Array.from(set);
  }, [lotesAumento]);

  const lotesDelSocio = useMemo(() => {
    return lotesAumento.filter(
      (l) => selectedSocioId === 'ALL' || l.socioId === selectedSocioId
    );
  }, [lotesAumento, selectedSocioId]);

  const filteredLotes = useMemo(() => {
    return lotesAumento.filter((l) => {
      if (selectedSocioId !== 'ALL' && l.socioId !== selectedSocioId) {
        return false;
      }
      if (filterLoteId !== 'ALL' && l.id !== filterLoteId) {
        return false;
      }
      if (
        filterCategoria !== 'ALL' &&
        (l.categoria || 'Novillos Levante') !== filterCategoria
      ) {
        return false;
      }
      if (searchQuery.trim() && subTab === 'lotes') {
        const q = searchQuery.toLowerCase();
        const socioNombre =
          socioMap.get(l.socioId)?.nombre.toLowerCase() ?? '';
        return (
          l.id.toLowerCase().includes(q) ||
          l.descripcionLote.toLowerCase().includes(q) ||
          (l.categoria || '').toLowerCase().includes(q) ||
          (l.raza || '').toLowerCase().includes(q) ||
          socioNombre.includes(q)
        );
      }
      return true;
    });
  }, [
    lotesAumento,
    selectedSocioId,
    filterLoteId,
    filterCategoria,
    searchQuery,
    subTab,
    socioMap,
  ]);

  const lotOptions = useMemo<LotOption[]>(() => {
    return lotesAumento.map((l) => ({
      id: l.id,
      ownerId: l.socioId,
      ownerName: socioMap.get(l.socioId)?.nombre ?? l.socioId,
      categoria: l.categoria || 'Novillos Levante',
      fechaIngreso: l.fechaIngreso,
      cabezas: l.cabezas,
      pesoBaseKg: l.pesoInicialKg,
    }));
  }, [lotesAumento, socioMap]);

  const linePesajesCount = useMemo(
    () => pesajes.filter((p) => p.linea === 'aumento').length,
    [pesajes]
  );

  const lineSanidadCount = useMemo(
    () => sanidadGastos.filter((s) => s.linea === 'aumento').length,
    [sanidadGastos]
  );

  const sanidadPorLoteMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of sanidadGastos) {
      if (r.linea !== 'aumento') continue;
      map.set(r.loteId, (map.get(r.loteId) ?? 0) + (r.costoTotal || 0));
    }
    return map;
  }, [sanidadGastos]);

  const totalGastosAumento = useMemo(
    () =>
      sanidadGastos
        .filter((r) => r.linea === 'aumento')
        .reduce((acc, r) => acc + (r.costoTotal || 0), 0),
    [sanidadGastos]
  );

  const lotNameMap = useMemo(
    () => new Map(lotOptions.map((l) => [l.id, l.ownerName])),
    [lotOptions]
  );

  const pendingSanidadAlertsCount = useMemo(() => {
    const today = getTodayIsoDate();
    return sanidadGastos.filter(
      (r) =>
        r.linea === 'aumento' &&
        Boolean(getRefuerzoAlertInfo(r.proximaAplicacion, today)?.isPendingAlert)
    ).length;
  }, [sanidadGastos]);

  const latestPesajeByLot = useMemo(() => {
    const map = new Map<string, PesajeRecord>();
    for (const p of pesajes) {
      if (p.linea !== 'aumento') continue;
      const prev = map.get(p.loteId);
      if (
        !prev ||
        p.fecha.localeCompare(prev.fecha) > 0 ||
        (p.fecha === prev.fecha && p.id.localeCompare(prev.id) > 0)
      ) {
        map.set(p.loteId, p);
      }
    }
    return map;
  }, [pesajes]);

  const totales = useMemo(() => {
    return filteredLotes.reduce(
      (acc, lote) => {
        const m = calcMetricasAumento(lote);
        return {
          cabezas: acc.cabezas + lote.cabezas,
          kilosGanados: acc.kilosGanados + m.kilosGanados,
          kilosSocio: acc.kilosSocio + m.kilosSocio,
          kilosFinca: acc.kilosFinca + m.kilosFinca,
          valorBrutoSocio: acc.valorBrutoSocio + m.valorBrutoSocio,
          deducciones: acc.deducciones + m.deducciones,
          netoPagarSocio: acc.netoPagarSocio + m.netoPagarSocio,
          pagosRealizados: acc.pagosRealizados + m.pagosRealizados,
          saldoPendiente: acc.saldoPendiente + m.saldoPendiente,
        };
      },
      {
        cabezas: 0,
        kilosGanados: 0,
        kilosSocio: 0,
        kilosFinca: 0,
        valorBrutoSocio: 0,
        deducciones: 0,
        netoPagarSocio: 0,
        pagosRealizados: 0,
        saldoPendiente: 0,
      }
    );
  }, [filteredLotes]);

  const hasActiveFilters =
    selectedSocioId !== 'ALL' ||
    filterLoteId !== 'ALL' ||
    filterCategoria !== 'ALL' ||
    searchQuery.trim() !== '';

  const resetFilters = () => {
    setSelectedSocioId('ALL');
    setFilterLoteId('ALL');
    setFilterCategoria('ALL');
    setSearchQuery('');
  };

  const openNewSocio = () => {
    setSocioModal({
      isNew: true,
      form: {
        id: generateNextSocioId(socios),
        nombre: '',
        contacto: '',
        porcentajeDefault: 50,
        notas: '',
        creadoEn: new Date().toISOString().slice(0, 10),
      },
    });
  };

  const openNewLoteAumento = (forcedSocioId?: string) => {
    const socioId =
      forcedSocioId ??
      (selectedSocioId !== 'ALL' ? selectedSocioId : socios[0]?.id ?? '');
    const socio = socioMap.get(socioId);
    setLoteModal({
      isNew: true,
      form: {
        id: generateNextLoteAumentoId(lotesAumento),
        socioId,
        fechaIngreso: new Date().toISOString().slice(0, 10),
        categoria: 'Novillos Levante',
        raza: 'Cebú Comercial',
        descripcionLote: 'Lote al Aumento 50%',
        cabezas: 10,
        pesoInicialKg: 2000,
        pesoVentaKg: 0,
        precioVentaKg: 0,
        porcentajeSocio: socio?.porcentajeDefault ?? 50,
        deducciones: 0,
        pagosRealizados: 0,
        observaciones: '',
      },
    });
  };

  const lotePreviewMetrics = loteModal
    ? calcMetricasAumento(loteModal.form)
    : null;

  const loteModalSanidadTotal = loteModal
    ? sanidadPorLoteMap.get(loteModal.form.id) ?? 0
    : 0;

  return (
    <div className="space-y-6">
      {/* Encabezado Línea 2 */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white border border-[#D4DFD7] rounded-lg p-5">
        <div>
          <h1 className="text-xl font-bold text-[#1B4332]">
            Línea 2 — Ganado al Aumento (Sociedad)
          </h1>
          <p className="text-sm text-[#3C5145] mt-1">
            Reparto por defecto del 50% sobre los kilos ganados (Peso Venta - Peso
            Inicial cuando Peso Venta &gt; 0), con control de deducciones, pagos y
            saldo pendiente por socio.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openNewSocio}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md border border-[#1B4332] text-[#1B4332] hover:bg-[#D8F3DC] transition-colors whitespace-nowrap cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Nuevo Socio</span>
          </button>
          <button
            type="button"
            onClick={() => openNewLoteAumento()}
            disabled={socios.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#40916C] hover:bg-[#2D6A4F] disabled:opacity-50 text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Registrar Lote al Aumento</span>
          </button>
        </div>
      </div>

      {/* Selector de Socios */}
      <div className="bg-white border border-[#D4DFD7] rounded-lg p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSelectedSocioId('ALL');
                setFilterLoteId('ALL');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                selectedSocioId === 'ALL'
                  ? 'bg-[#1B4332] text-white'
                  : 'bg-[#F2F6F3] text-[#2D4236] hover:bg-[#D8F3DC]'
              }`}
            >
              Todos los socios ({socios.length})
            </button>

            {socios.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setSelectedSocioId(s.id);
                  setFilterLoteId('ALL');
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  selectedSocioId === s.id
                    ? 'bg-[#1B4332] text-white'
                    : 'bg-[#F2F6F3] text-[#2D4236] hover:bg-[#D8F3DC]'
                }`}
              >
                <span className="font-mono mr-1.5">{s.id}</span>
                <span>{s.nombre}</span>
              </button>
            ))}
          </div>

          {selectedSocioId !== 'ALL' && socioMap.get(selectedSocioId) && (
            <div className="flex items-center gap-2 text-xs text-[#3C5145]">
              <span>
                Reparto base:{' '}
                <strong className="font-mono text-[#1B4332]">
                  {socioMap.get(selectedSocioId)?.porcentajeDefault}%
                </strong>
              </span>
              <button
                type="button"
                onClick={() =>
                  setSocioModal({
                    isNew: false,
                    form: { ...socioMap.get(selectedSocioId)! },
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#CBD7CE] hover:bg-[#EDF7EF] text-[#1B4332] font-medium cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Editar</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const s = socioMap.get(selectedSocioId)!;
                  setConfirmDelete({
                    type: 'socio',
                    id: s.id,
                    label: `${s.id} — ${s.nombre}`,
                  });
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-red-200 hover:bg-red-50 text-red-700 font-medium cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Eliminar</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* KPIs Consolidados al Aumento */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-[#D4DFD7] rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-[#E4EBE6]">
        <div className="p-4">
          <p className="text-xs font-medium text-[#52665A]">
            Kilos Ganados Totales
          </p>
          <p className="text-2xl font-bold text-[#1B4332] mt-1 tabular-nums">
            {formatKg(totales.kilosGanados)}
          </p>
          <p className="text-xs text-[#52665A] mt-1 tabular-nums">
            Socio: {formatKg(totales.kilosSocio)} · Finca:{' '}
            {formatKg(totales.kilosFinca)}
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs font-medium text-[#52665A]">
            Valor Bruto del Socio
          </p>
          <p className="text-2xl font-bold text-[#1B4332] mt-1 tabular-nums">
            {formatCurrency(totales.valorBrutoSocio)}
          </p>
          <p className="text-xs text-[#52665A] mt-1 tabular-nums">
            Deducciones: {formatCurrency(totales.deducciones)}
            {totalGastosAumento > 0
              ? ` · Gastos/Sanidad: ${formatCurrency(totalGastosAumento)}`
              : ''}
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs font-medium text-[#52665A]">
            Neto a Pagar al Socio
          </p>
          <p className="text-2xl font-bold text-[#1B4332] mt-1 tabular-nums">
            {formatCurrency(totales.netoPagarSocio)}
          </p>
          <p className="text-xs text-[#52665A] mt-1 tabular-nums">
            Pagos realizados: {formatCurrency(totales.pagosRealizados)}
          </p>
        </div>

        <div className="p-4 bg-[#F7FBF8]">
          <p className="text-xs font-medium text-[#52665A]">
            Saldo Pendiente al Socio
          </p>
          <p
            className={`text-2xl font-bold mt-1 tabular-nums ${
              totales.saldoPendiente > 0 ? 'text-amber-700' : 'text-[#1B4332]'
            }`}
          >
            {formatCurrency(totales.saldoPendiente)}
          </p>
          <p className="text-xs text-[#52665A] mt-1 tabular-nums">
            {filteredLotes.length} lotes · {totales.cabezas} cabezas
          </p>
        </div>
      </div>

      {/* Alertas visuales de refuerzos sanitarios pendientes */}
      <SanidadAlertsBanner
        compact
        linea="aumento"
        sanidadGastos={sanidadGastos}
        lotNameMap={lotNameMap}
        onGoToSanidad={() => setSubTab('sanidad')}
      />

      {/* Sub-pestañas y Filtros Rápidos */}
      <div className="bg-white border border-[#D4DFD7] rounded-lg overflow-hidden">
        <div className="flex flex-col gap-3 px-4 py-3 border-b border-[#E4EBE6] bg-[#FAFBF9]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-[#EBF2ED] rounded-md overflow-x-auto">
              <button
                type="button"
                onClick={() => setSubTab('lotes')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                  subTab === 'lotes'
                    ? 'bg-white text-[#1B4332] shadow-xs'
                    : 'text-[#3C5145] hover:text-[#1B4332]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Lotes y Liquidación 50% ({filteredLotes.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setSubTab('pesajes')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                  subTab === 'pesajes'
                    ? 'bg-white text-[#1B4332] shadow-xs'
                    : 'text-[#3C5145] hover:text-[#1B4332]'
                }`}
              >
                <Scale className="w-3.5 h-3.5" />
                <span>Control de Pesajes ({linePesajesCount})</span>
              </button>
              <button
                type="button"
                onClick={() => setSubTab('sanidad')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                  subTab === 'sanidad'
                    ? 'bg-white text-[#1B4332] shadow-xs'
                    : 'text-[#3C5145] hover:text-[#1B4332]'
                }`}
              >
                <Stethoscope className="w-3.5 h-3.5" />
                <span>Sanidad y Gastos ({lineSanidadCount})</span>
                {pendingSanidadAlertsCount > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-amber-100 text-amber-900">
                    {pendingSanidadAlertsCount}
                  </span>
                )}
              </button>
            </div>

            {subTab === 'lotes' && (
              <button
                type="button"
                onClick={() => onExportCsv('aumento')}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md border border-[#CBD7CE] bg-white hover:bg-[#EDF7EF] text-[#1B4332] cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-[#40916C]" />
                <span>Exportar CSV</span>
              </button>
            )}
          </div>

          {/* Barra de Filtros Rápidos */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#EAEFEA]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#6B7D72] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  subTab === 'lotes'
                    ? 'Buscar lote, socio, categoría...'
                    : subTab === 'pesajes'
                    ? 'Buscar pesaje o lote...'
                    : 'Buscar producto, lote, detalle...'
                }
                className="pl-8 pr-3 py-1.5 text-xs border border-[#CBD7CE] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#40916C] w-52"
              />
            </div>

            <select
              value={selectedSocioId}
              onChange={(e) => {
                setSelectedSocioId(e.target.value);
                setFilterLoteId('ALL');
              }}
              aria-label="Filtrar por socio"
              className="px-2.5 py-1.5 text-xs border border-[#CBD7CE] rounded-md bg-white text-[#1B4332]"
            >
              <option value="ALL">Socio: Todos</option>
              {socios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id} — {s.nombre}
                </option>
              ))}
            </select>

            <select
              value={filterLoteId}
              onChange={(e) => setFilterLoteId(e.target.value)}
              aria-label="Filtrar por lote al aumento"
              className="px-2.5 py-1.5 text-xs border border-[#CBD7CE] rounded-md bg-white text-[#1B4332]"
            >
              <option value="ALL">Lote: Todos</option>
              {lotesDelSocio.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.id} ({l.cabezas} cab.)
                </option>
              ))}
            </select>

            <select
              value={filterCategoria}
              onChange={(e) => setFilterCategoria(e.target.value)}
              aria-label="Filtrar por categoría"
              className="px-2.5 py-1.5 text-xs border border-[#CBD7CE] rounded-md bg-white text-[#1B4332]"
            >
              <option value="ALL">Categoría: Todas</option>
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-2.5 py-1.5 text-xs font-medium text-[#1B4332] hover:bg-[#D8F3DC] rounded-md transition-colors cursor-pointer"
              >
                Limpiar filtros
              </button>
            )}
          </div>
        </div>

        {/* Vista Lotes al Aumento 50% */}
        {subTab === 'lotes' && (
          <>
            {socios.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm font-medium text-[#2D4236]">
                  Aún no hay socios registrados en Ganado al Aumento.
                </p>
                <p className="text-xs text-[#52665A] max-w-md mx-auto">
                  Crea un socio (SOC-01, SOC-02...) para registrar lotes al 50% de
                  reparto sobre kilos ganados y controlar liquidaciones y abonos.
                </p>
                <button
                  type="button"
                  onClick={openNewSocio}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#40916C] hover:bg-[#2D6A4F] text-white cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Crear primer socio (SOC-01)</span>
                </button>
              </div>
            ) : filteredLotes.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm font-medium text-[#2D4236]">
                  No hay lotes al aumento registrados para este filtro.
                </p>
                <button
                  type="button"
                  onClick={() => openNewLoteAumento()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#40916C] hover:bg-[#2D6A4F] text-white cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Registrar lote al aumento</span>
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#EDF7EF] text-[#1B4332] border-b border-[#D4DFD7]">
                      <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                        Lote / Socio
                      </th>
                      <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                        Categoría
                      </th>
                      <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                        Ingreso
                      </th>
                      <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                        Cab.
                      </th>
                      <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                        P. Inicial
                      </th>
                      <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                        P. Venta
                      </th>
                      <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                        Precio/kg
                      </th>
                      <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                        % Socio
                      </th>
                      <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                        Kg Ganados
                      </th>
                      <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                        Kg Socio
                      </th>
                      <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                        Kg Finca
                      </th>
                      <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                        Bruto Socio
                      </th>
                      <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                        Gastos / Sanidad
                      </th>
                      <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                        Deduc.
                      </th>
                      <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                        Neto Socio
                      </th>
                      <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                        Pagado
                      </th>
                      <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                        Saldo Pend.
                      </th>
                      <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                        Acciones
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8EFEA]">
                    {filteredLotes.map((lote) => {
                      const socio = socioMap.get(lote.socioId);
                      const m = calcMetricasAumento(lote);
                      return (
                        <tr
                          key={lote.id}
                          className="hover:bg-[#F7FAF8] transition-colors"
                        >
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="font-mono font-semibold text-[#1B4332]">
                              {lote.id} · {lote.socioId}
                            </div>
                            <div className="text-[11px] text-[#3C5145]">
                              {socio?.nombre ?? lote.socioId} —{' '}
                              {lote.descripcionLote}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-[#3C5145] whitespace-nowrap">
                            <div>{lote.categoria || 'Novillos Levante'}</div>
                            <div className="text-[11px] text-[#52665A]">
                              {lote.raza || 'Cebú Comercial'}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 tabular-nums text-[#3C5145] whitespace-nowrap">
                            {lote.fechaIngreso}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {lote.cabezas}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {formatKg(lote.pesoInicialKg)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {m.tieneVenta
                              ? formatKg(lote.pesoVentaKg)
                              : 'Pendiente'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {lote.precioVentaKg > 0
                              ? formatCurrency(lote.precioVentaKg)
                              : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {lote.porcentajeSocio}%
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium whitespace-nowrap">
                            {(() => {
                              const latestPesaje = latestPesajeByLot.get(lote.id);
                              if (m.tieneVenta && lote.pesoInicialKg > 0) {
                                const endFecha =
                                  lote.fechaLiquidacion ||
                                  latestPesaje?.fecha ||
                                  getTodayIsoDate();
                                const gdp = calcGdpInfo(
                                  lote.pesoInicialKg,
                                  lote.pesoVentaKg,
                                  lote.fechaIngreso,
                                  endFecha,
                                  lote.cabezas
                                );
                                return (
                                  <div>
                                    <div>{formatKg(m.kilosGanados)}</div>
                                    {gdp.gdpKgDia !== null && (
                                      <div className="text-[11px] font-normal text-[#52665A]">
                                        {gdp.gdpKgDia.toFixed(2)} kg/d
                                        {gdp.rendimientoPct !== null
                                          ? ` · +${gdp.rendimientoPct.toFixed(1)}%`
                                          : ''}
                                      </div>
                                    )}
                                  </div>
                                );
                              }
                              if (latestPesaje) {
                                const gdp = calcGdpInfo(
                                  lote.pesoInicialKg,
                                  latestPesaje.pesoTotalKg,
                                  lote.fechaIngreso,
                                  latestPesaje.fecha,
                                  latestPesaje.cabezasPesadas
                                );
                                return (
                                  <div>
                                    <div className="text-[#52665A]">
                                      {formatKg(gdp.kilosGanados)} (pes.)
                                    </div>
                                    {gdp.gdpKgDia !== null && (
                                      <div className="text-[11px] font-normal text-[#52665A]">
                                        {gdp.gdpKgDia.toFixed(2)} kg/d
                                      </div>
                                    )}
                                  </div>
                                );
                              }
                              return formatKg(m.kilosGanados);
                            })()}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#1B4332]">
                            {formatKg(m.kilosSocio)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#3C5145]">
                            {formatKg(m.kilosFinca)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {formatCurrency(m.valorBrutoSocio)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#3C5145]">
                            {formatCurrency(sanidadPorLoteMap.get(lote.id) ?? 0)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {formatCurrency(m.deducciones)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#1B4332]">
                            {formatCurrency(m.netoPagarSocio)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {formatCurrency(m.pagosRealizados)}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${
                              m.saldoPendiente > 0
                                ? 'text-amber-700'
                                : 'text-[#1B4332]'
                            }`}
                          >
                            {formatCurrency(m.saldoPendiente)}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenReceipt({
                                    kind: 'liquidacion_aumento',
                                    folio: `LIQ-${lote.id}`,
                                    fechaLiquidacion:
                                      lote.fechaLiquidacion || getTodayIsoDate(),
                                    socioId: lote.socioId,
                                    socioNombre: socio?.nombre ?? lote.socioId,
                                    socioContacto: socio?.contacto,
                                    loteId: lote.id,
                                    categoria:
                                      lote.categoria || 'Novillos Levante',
                                    descripcionLote: lote.descripcionLote,
                                    fechaIngreso: lote.fechaIngreso,
                                    cabezas: lote.cabezas,
                                    pesoInicialKg: lote.pesoInicialKg,
                                    pesoVentaKg: lote.pesoVentaKg,
                                    precioVentaKg: lote.precioVentaKg,
                                    porcentajeSocio: lote.porcentajeSocio,
                                    kilosGanados: m.kilosGanados,
                                    kilosSocio: m.kilosSocio,
                                    kilosFinca: m.kilosFinca,
                                    valorBrutoSocio: m.valorBrutoSocio,
                                    deducciones: m.deducciones,
                                    netoPagarSocio: m.netoPagarSocio,
                                    pagosRealizados: m.pagosRealizados,
                                    saldoPendiente: m.saldoPendiente,
                                    gastosLote:
                                      sanidadPorLoteMap.get(lote.id) ?? 0,
                                    observaciones: lote.observaciones,
                                  })
                                }
                                title="Imprimir comprobante de liquidación 50% (PDF)"
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded bg-[#EDF7EF] hover:bg-[#D8F3DC] text-[#1B4332] border border-[#B7E4C7] cursor-pointer"
                              >
                                <Printer className="w-3 h-3" />
                                <span>PDF</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setPagoModal({
                                    lote,
                                    abonoNuevo: Math.max(0, m.saldoPendiente),
                                    pagosTotales: lote.pagosRealizados,
                                    fechaLiquidacion:
                                      lote.fechaLiquidacion ||
                                      getTodayIsoDate(),
                                    observaciones: lote.observaciones || '',
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded bg-[#D8F3DC] hover:bg-[#B7E4C7] text-[#1B4332] cursor-pointer"
                              >
                                <DollarSign className="w-3 h-3" />
                                <span>Pago</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setLoteModal({
                                    isNew: false,
                                    form: {
                                      ...lote,
                                      categoria:
                                        lote.categoria || 'Novillos Levante',
                                      raza: lote.raza || 'Cebú Comercial',
                                    },
                                  })
                                }
                                className="p-1.5 rounded text-[#3C5145] hover:bg-[#EDF7EF] hover:text-[#1B4332] cursor-pointer"
                                aria-label={`Editar ${lote.id}`}
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDelete({
                                    type: 'lote',
                                    id: lote.id,
                                    label: `${lote.id} (${
                                      socio?.nombre ?? lote.socioId
                                    })`,
                                  })
                                }
                                className="p-1.5 rounded text-[#6B7D72] hover:bg-red-50 hover:text-red-700 cursor-pointer"
                                aria-label={`Eliminar ${lote.id}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {/* Vista Control de Pesajes (Línea 2) */}
        {subTab === 'pesajes' && (
          <PesajesSection
            linea="aumento"
            lots={lotOptions}
            allPesajes={pesajes}
            filterOwnerId={selectedSocioId}
            filterLoteId={filterLoteId}
            filterCategoria={filterCategoria}
            searchQuery={searchQuery}
            onSavePesaje={onSavePesaje}
            onDeletePesaje={onDeletePesaje}
            onExportCsv={() => onExportCsv('pesajes')}
          />
        )}

        {/* Vista Sanidad y Gastos (Línea 2) */}
        {subTab === 'sanidad' && (
          <SanidadSection
            linea="aumento"
            lots={lotOptions}
            allSanidadGastos={sanidadGastos}
            filterOwnerId={selectedSocioId}
            filterLoteId={filterLoteId}
            filterCategoria={filterCategoria}
            searchQuery={searchQuery}
            onSaveSanidad={onSaveSanidad}
            onDeleteSanidad={onDeleteSanidad}
            onExportCsv={() => onExportCsv('sanidad')}
          />
        )}
      </div>

      {/* Modal Socio al Aumento */}
      {socioModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white rounded-lg border border-[#D4DFD7] shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#1B4332] text-white">
              <h2 className="text-sm font-semibold">
                {socioModal.isNew
                  ? `Nuevo Socio al Aumento (${socioModal.form.id})`
                  : `Editar Socio (${socioModal.form.id})`}
              </h2>
              <button
                type="button"
                onClick={() => setSocioModal(null)}
                className="p-1 rounded text-[#D8F3DC] hover:bg-[#265A43] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!socioModal.form.nombre.trim()) return;
                onSaveSocio(
                  {
                    ...socioModal.form,
                    nombre: socioModal.form.nombre.trim(),
                  },
                  socioModal.isNew
                );
                setSelectedSocioId(socioModal.form.id);
                setSocioModal(null);
              }}
              className="p-5 space-y-4 text-sm"
            >
              <div>
                <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                  ID Automático de Socio
                </label>
                <input
                  type="text"
                  value={socioModal.form.id}
                  disabled
                  className="w-full px-3 py-2 text-sm font-mono bg-[#F2F6F3] border border-[#D4DFD7] rounded-md text-[#3C5145]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                  Nombre completo del Socio *
                </label>
                <input
                  type="text"
                  required
                  value={socioModal.form.nombre}
                  onChange={(e) =>
                    setSocioModal({
                      ...socioModal,
                      form: { ...socioModal.form, nombre: e.target.value },
                    })
                  }
                  placeholder="Ej. Carlos Eduardo Méndez"
                  className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    % Reparto Socio
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={socioModal.form.porcentajeDefault}
                    onChange={(e) =>
                      setSocioModal({
                        ...socioModal,
                        form: {
                          ...socioModal.form,
                          porcentajeDefault: Math.min(
                            100,
                            Math.max(1, Number(e.target.value) || 50)
                          ),
                        },
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD7CE] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Teléfono / Contacto
                  </label>
                  <input
                    type="text"
                    value={socioModal.form.contacto ?? ''}
                    onChange={(e) =>
                      setSocioModal({
                        ...socioModal,
                        form: { ...socioModal.form, contacto: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                  Notas
                </label>
                <input
                  type="text"
                  value={socioModal.form.notas ?? ''}
                  onChange={(e) =>
                    setSocioModal({
                      ...socioModal,
                      form: { ...socioModal.form, notas: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#E4EBE6]">
                <button
                  type="button"
                  onClick={() => setSocioModal(null)}
                  className="px-4 py-2 text-xs font-medium rounded-md border border-[#CBD7CE] text-[#3C5145] hover:bg-[#F4F7F5] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold rounded-md bg-[#40916C] hover:bg-[#2D6A4F] text-white cursor-pointer"
                >
                  Guardar Socio
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Lote al Aumento con desplegable de Categoría */}
      {loteModal && lotePreviewMetrics && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl bg-white rounded-lg border border-[#D4DFD7] shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#1B4332] text-white">
              <h2 className="text-sm font-semibold">
                {loteModal.isNew
                  ? `Registrar Lote al Aumento (${loteModal.form.id})`
                  : `Editar Lote al Aumento (${loteModal.form.id})`}
              </h2>
              <button
                type="button"
                onClick={() => setLoteModal(null)}
                className="p-1 rounded text-[#D8F3DC] hover:bg-[#265A43] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSaveLoteAumento(
                  {
                    ...loteModal.form,
                    categoria:
                      loteModal.form.categoria.trim() || 'Novillos Levante',
                    raza: (loteModal.form.raza ?? '').trim() || 'Cebú Comercial',
                  },
                  loteModal.isNew
                );
                setLoteModal(null);
              }}
              className="p-5 space-y-4 overflow-y-auto text-sm"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Socio *
                  </label>
                  <select
                    value={loteModal.form.socioId}
                    onChange={(e) => {
                      const s = socioMap.get(e.target.value);
                      setLoteModal({
                        ...loteModal,
                        form: {
                          ...loteModal.form,
                          socioId: e.target.value,
                          porcentajeSocio:
                            s?.porcentajeDefault ??
                            loteModal.form.porcentajeSocio,
                        },
                      });
                    }}
                    className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white"
                  >
                    {socios.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.id} — {s.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Fecha de Ingreso *
                  </label>
                  <input
                    type="date"
                    required
                    value={loteModal.form.fechaIngreso}
                    onChange={(e) =>
                      setLoteModal({
                        ...loteModal,
                        form: { ...loteModal.form, fechaIngreso: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md"
                  />
                </div>

                <div>
                  <label
                    htmlFor="lote-aumento-categoria"
                    className="block text-xs font-semibold text-[#1B4332] mb-1"
                  >
                    Categoría / Tipo de Ganado *
                  </label>
                  <CategorySelect
                    id="lote-aumento-categoria"
                    value={loteModal.form.categoria}
                    onChange={(cat) =>
                      setLoteModal({
                        ...loteModal,
                        form: { ...loteModal.form, categoria: cat },
                      })
                    }
                  />
                </div>

                <div>
                  <label
                    htmlFor="lote-aumento-raza"
                    className="block text-xs font-semibold text-[#1B4332] mb-1"
                  >
                    Raza del Ganado *
                  </label>
                  <RazaGanadoSelect
                    id="lote-aumento-raza"
                    value={loteModal.form.raza || 'Cebú Comercial'}
                    onChange={(raza) =>
                      setLoteModal({
                        ...loteModal,
                        form: { ...loteModal.form, raza },
                      })
                    }
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Descripción / Detalle del Lote *
                  </label>
                  <input
                    type="text"
                    required
                    value={loteModal.form.descripcionLote}
                    onChange={(e) =>
                      setLoteModal({
                        ...loteModal,
                        form: {
                          ...loteModal.form,
                          descripcionLote: e.target.value,
                        },
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Cabezas *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={loteModal.form.cabezas}
                    onChange={(e) =>
                      setLoteModal({
                        ...loteModal,
                        form: {
                          ...loteModal.form,
                          cabezas: Math.max(1, Number(e.target.value) || 0),
                        },
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD7CE] rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    % Reparto Socio (Defecto 50%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    value={loteModal.form.porcentajeSocio}
                    onChange={(e) =>
                      setLoteModal({
                        ...loteModal,
                        form: {
                          ...loteModal.form,
                          porcentajeSocio: Math.min(
                            100,
                            Math.max(0, Number(e.target.value) || 0)
                          ),
                        },
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD7CE] rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Peso Inicial (kg) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.1"
                    required
                    value={loteModal.form.pesoInicialKg}
                    onChange={(e) =>
                      setLoteModal({
                        ...loteModal,
                        form: {
                          ...loteModal.form,
                          pesoInicialKg: Math.max(
                            0,
                            Number(e.target.value) || 0
                          ),
                        },
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD7CE] rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Peso Venta (kg) — 0 si aún no vende
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.1"
                    value={loteModal.form.pesoVentaKg}
                    onChange={(e) =>
                      setLoteModal({
                        ...loteModal,
                        form: {
                          ...loteModal.form,
                          pesoVentaKg: Math.max(0, Number(e.target.value) || 0),
                        },
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD7CE] rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Precio Venta / kg ($)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={loteModal.form.precioVentaKg}
                    onChange={(e) =>
                      setLoteModal({
                        ...loteModal,
                        form: {
                          ...loteModal.form,
                          precioVentaKg: Math.max(
                            0,
                            Number(e.target.value) || 0
                          ),
                        },
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD7CE] rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Deducciones al Socio ($)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={loteModal.form.deducciones}
                    onChange={(e) =>
                      setLoteModal({
                        ...loteModal,
                        form: {
                          ...loteModal.form,
                          deducciones: Math.max(0, Number(e.target.value) || 0),
                        },
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD7CE] rounded-md"
                  />
                  {loteModalSanidadTotal > 0 && (
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#3C5145] tabular-nums">
                      <span>
                        Gastos/sanidad vinculados:{' '}
                        <strong className="font-mono">
                          {formatCurrency(loteModalSanidadTotal)}
                        </strong>
                      </span>
                      {loteModal.form.deducciones !== loteModalSanidadTotal && (
                        <button
                          type="button"
                          onClick={() =>
                            setLoteModal({
                              ...loteModal,
                              form: {
                                ...loteModal.form,
                                deducciones: loteModalSanidadTotal,
                              },
                            })
                          }
                          className="px-2 py-0.5 rounded bg-[#EDF7EF] hover:bg-[#D8F3DC] text-[#1B4332] border border-[#B7E4C7] font-medium cursor-pointer"
                        >
                          Aplicar como deducción
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Pagos Realizados ($)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={loteModal.form.pagosRealizados}
                    onChange={(e) =>
                      setLoteModal({
                        ...loteModal,
                        form: {
                          ...loteModal.form,
                          pagosRealizados: Math.max(
                            0,
                            Number(e.target.value) || 0
                          ),
                        },
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD7CE] rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Observaciones
                  </label>
                  <input
                    type="text"
                    value={loteModal.form.observaciones ?? ''}
                    onChange={(e) =>
                      setLoteModal({
                        ...loteModal,
                        form: {
                          ...loteModal.form,
                          observaciones: e.target.value,
                        },
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md"
                  />
                </div>
              </div>

              {/* Cálculo en vivo del reparto */}
              <div className="p-3.5 rounded-md bg-[#EDF7EF] border border-[#B7E4C7] grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs text-[#1B4332] tabular-nums">
                <div>
                  Kilos ganados:{' '}
                  <strong className="font-mono">
                    {formatKg(lotePreviewMetrics.kilosGanados)}
                  </strong>
                </div>
                <div>
                  Kilos socio:{' '}
                  <strong className="font-mono">
                    {formatKg(lotePreviewMetrics.kilosSocio)}
                  </strong>
                </div>
                <div>
                  Kilos finca:{' '}
                  <strong className="font-mono">
                    {formatKg(lotePreviewMetrics.kilosFinca)}
                  </strong>
                </div>
                <div>
                  Valor bruto:{' '}
                  <strong className="font-mono">
                    {formatCurrency(lotePreviewMetrics.valorBrutoSocio)}
                  </strong>
                </div>
                <div>
                  Neto a pagar:{' '}
                  <strong className="font-mono">
                    {formatCurrency(lotePreviewMetrics.netoPagarSocio)}
                  </strong>
                </div>
                <div>
                  Saldo pendiente:{' '}
                  <strong className="font-mono">
                    {formatCurrency(lotePreviewMetrics.saldoPendiente)}
                  </strong>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E4EBE6]">
                <button
                  type="button"
                  onClick={() => setLoteModal(null)}
                  className="px-4 py-2 text-xs font-medium rounded-md border border-[#CBD7CE] text-[#3C5145] hover:bg-[#F4F7F5] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold rounded-md bg-[#40916C] hover:bg-[#2D6A4F] text-white cursor-pointer"
                >
                  Guardar Lote al Aumento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Registrar Pago al Socio */}
      {pagoModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white rounded-lg border border-[#D4DFD7] shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#1B4332] text-white">
              <h2 className="text-sm font-semibold">
                Registrar Pago — {pagoModal.lote.id}
              </h2>
              <button
                type="button"
                onClick={() => setPagoModal(null)}
                className="p-1 rounded text-[#D8F3DC] hover:bg-[#265A43] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSaveLoteAumento(
                  {
                    ...pagoModal.lote,
                    pagosRealizados:
                      pagoModal.pagosTotales + Math.max(0, pagoModal.abonoNuevo),
                    fechaLiquidacion: pagoModal.fechaLiquidacion || undefined,
                    observaciones: pagoModal.observaciones.trim() || undefined,
                  },
                  false
                );
                setPagoModal(null);
              }}
              className="p-5 space-y-4 text-sm"
            >
              {(() => {
                const m = calcMetricasAumento(pagoModal.lote);
                const nuevoSaldo =
                  m.netoPagarSocio -
                  (pagoModal.pagosTotales + Math.max(0, pagoModal.abonoNuevo));
                return (
                  <>
                    <div className="p-3 rounded-md bg-[#F7FAF8] border border-[#E4EBE6] text-xs space-y-1 tabular-nums">
                      <div className="flex justify-between">
                        <span className="text-[#52665A]">
                          Neto a pagar al socio:
                        </span>
                        <strong className="font-mono text-[#1B4332]">
                          {formatCurrency(m.netoPagarSocio)}
                        </strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#52665A]">
                          Pagos ya registrados:
                        </span>
                        <strong className="font-mono">
                          {formatCurrency(pagoModal.pagosTotales)}
                        </strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#52665A]">Saldo actual:</span>
                        <strong className="font-mono text-amber-700">
                          {formatCurrency(m.saldoPendiente)}
                        </strong>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                        Valor del pago / abono a sumar ($)
                      </label>
                      <input
                        type="number"
                        min={0}
                        required
                        value={pagoModal.abonoNuevo}
                        onChange={(e) =>
                          setPagoModal({
                            ...pagoModal,
                            abonoNuevo: Math.max(
                              0,
                              Number(e.target.value) || 0
                            ),
                          })
                        }
                        className="w-full px-3 py-2 text-sm font-mono font-semibold border border-[#CBD7CE] rounded-md"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                        Fecha de pago / liquidación
                      </label>
                      <input
                        type="date"
                        value={pagoModal.fechaLiquidacion}
                        onChange={(e) =>
                          setPagoModal({
                            ...pagoModal,
                            fechaLiquidacion: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md"
                      />
                    </div>

                    <div className="p-3 rounded-md bg-[#EDF7EF] border border-[#B7E4C7] flex justify-between text-xs tabular-nums">
                      <span className="font-medium text-[#1B4332]">
                        Nuevo saldo pendiente:
                      </span>
                      <strong className="font-mono text-[#1B4332]">
                        {formatCurrency(nuevoSaldo)}
                      </strong>
                    </div>
                  </>
                );
              })()}

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E4EBE6]">
                <button
                  type="button"
                  onClick={() => setPagoModal(null)}
                  className="px-4 py-2 text-xs font-medium rounded-md border border-[#CBD7CE] text-[#3C5145] hover:bg-[#F4F7F5] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold rounded-md bg-[#40916C] hover:bg-[#2D6A4F] text-white cursor-pointer"
                >
                  Registrar Pago
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Confirmar Eliminación */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm bg-white rounded-lg border border-[#D4DFD7] shadow-xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-[#111C16]">
                  Confirmar eliminación
                </h3>
                <p className="text-xs text-[#52665A] mt-1">
                  ¿Deseas eliminar <strong>{confirmDelete.label}</strong>?
                  {confirmDelete.type === 'socio' &&
                    ' También se eliminarán los lotes, pesajes y registros de sanidad asociados a este socio.'}
                  {confirmDelete.type === 'lote' &&
                    ' También se eliminarán los pesajes y registros de sanidad de este lote.'}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-3.5 py-1.5 text-xs font-medium rounded-md border border-[#CBD7CE] text-[#3C5145] hover:bg-[#F4F7F5] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmDelete.type === 'lote') {
                    onDeleteLoteAumento(confirmDelete.id);
                  } else {
                    onDeleteSocio(confirmDelete.id);
                    if (selectedSocioId === confirmDelete.id) {
                      setSelectedSocioId('ALL');
                    }
                  }
                  setConfirmDelete(null);
                }}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-md bg-red-600 hover:bg-red-700 text-white cursor-pointer"
              >
                Sí, eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
