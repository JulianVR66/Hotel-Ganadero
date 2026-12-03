import React, { useMemo, useState } from 'react';
import {
  Plus,
  Edit3,
  Trash2,
  Search,
  Download,
  FileSpreadsheet,
  CalendarClock,
  X,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import {
  AnimalPropio,
  Integrante,
  LineaGasto,
  LoteAumento,
  LotePropio,
  MEDIOS_PAGO_GASTO,
  RUBROS_GASTO_SANIDAD,
  SIN_LOTE_ID,
  SanidadGastoRecord,
  SocioAumento,
} from '../types/cattle';
import {
  formatCurrency,
  generateNextSanidadId,
  getLineaGastoLabel,
  resolveSanidadOwnerId,
} from '../utils/format';
import { CsvSection } from '../utils/excel';
import { RubroGastoSelect } from './RubroGastoSelect';

interface GastosSanidadViewProps {
  integrantes: Integrante[];
  lotesPropios: LotePropio[];
  animalesPropios: AnimalPropio[];
  sociosAumento: SocioAumento[];
  lotesAumento: LoteAumento[];
  sanidadGastos: SanidadGastoRecord[];
  onSaveSanidad: (record: SanidadGastoRecord, isNew: boolean) => void;
  onDeleteSanidad: (id: string) => void;
  onExportCsv: (section: CsvSection) => void;
  onExportXlsx: () => void;
}

export const GastosSanidadView: React.FC<GastosSanidadViewProps> = ({
  integrantes,
  lotesPropios,
  animalesPropios,
  sociosAumento,
  lotesAumento,
  sanidadGastos,
  onSaveSanidad,
  onDeleteSanidad,
  onExportCsv,
  onExportXlsx,
}) => {
  const [filterLinea, setFilterLinea] = useState<'ALL' | LineaGasto>('ALL');
  const [filterOwnerId, setFilterOwnerId] = useState<string>('ALL');
  const [filterLoteId, setFilterLoteId] = useState<string>('ALL');
  const [filterRubro, setFilterRubro] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [modal, setModal] = useState<{
    isNew: boolean;
    form: SanidadGastoRecord;
  } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<SanidadGastoRecord | null>(
    null
  );

  const integranteMap = useMemo(
    () => new Map(integrantes.map((i) => [i.id, i])),
    [integrantes]
  );
  const socioMap = useMemo(
    () => new Map(sociosAumento.map((s) => [s.id, s])),
    [sociosAumento]
  );
  const lotePropioMap = useMemo(
    () => new Map(lotesPropios.map((l) => [l.id, l])),
    [lotesPropios]
  );
  const loteAumentoMap = useMemo(
    () => new Map(lotesAumento.map((l) => [l.id, l])),
    [lotesAumento]
  );

  const availableRubros = useMemo(() => {
    const set = new Set<string>(RUBROS_GASTO_SANIDAD);
    sanidadGastos.forEach((g) => {
      if (g.tipo) set.add(g.tipo);
    });
    return Array.from(set);
  }, [sanidadGastos]);

  // Opciones de Integrante / Socio para filtro
  const ownerFilterOptions = useMemo(() => {
    const opts: Array<{ id: string; label: string; linea: LineaGasto }> = [];
    if (filterLinea === 'ALL' || filterLinea === 'propio') {
      integrantes.forEach((i) =>
        opts.push({
          id: i.id,
          label: `${i.id} — ${i.nombre} (Propio/Familia)`,
          linea: 'propio',
        })
      );
    }
    if (filterLinea === 'ALL' || filterLinea === 'aumento') {
      sociosAumento.forEach((s) =>
        opts.push({
          id: s.id,
          label: `${s.id} — ${s.nombre} (Socio Aumento)`,
          linea: 'aumento',
        })
      );
    }
    return opts;
  }, [integrantes, sociosAumento, filterLinea]);

  // Opciones de Lotes para filtro
  const lotFilterOptions = useMemo(() => {
    const list: Array<{ id: string; label: string }> = [];
    if (filterLinea === 'ALL' || filterLinea === 'propio') {
      lotesPropios
        .filter((l) => filterOwnerId === 'ALL' || l.integranteId === filterOwnerId)
        .forEach((l) =>
          list.push({
            id: l.id,
            label: `${l.id} — ${
              integranteMap.get(l.integranteId)?.nombre ?? l.integranteId
            } (Propio)`,
          })
        );
    }
    if (filterLinea === 'ALL' || filterLinea === 'aumento') {
      lotesAumento
        .filter((l) => filterOwnerId === 'ALL' || l.socioId === filterOwnerId)
        .forEach((l) =>
          list.push({
            id: l.id,
            label: `${l.id} — ${
              socioMap.get(l.socioId)?.nombre ?? l.socioId
            } (Aumento)`,
          })
        );
    }
    return list;
  }, [
    filterLinea,
    filterOwnerId,
    lotesPropios,
    lotesAumento,
    integranteMap,
    socioMap,
  ]);

  const enrichedRecords = useMemo(() => {
    return sanidadGastos.map((r) => {
      const resolvedOwnerId = resolveSanidadOwnerId(
        r,
        lotesPropios,
        lotesAumento
      );
      let ownerName = 'General / Finca';
      if (r.linea === 'propio') {
        ownerName = resolvedOwnerId
          ? `${resolvedOwnerId} · ${
              integranteMap.get(resolvedOwnerId)?.nombre ?? resolvedOwnerId
            }`
          : 'Ganado Propio / Sin asignar';
      } else if (r.linea === 'aumento') {
        ownerName = resolvedOwnerId
          ? `${resolvedOwnerId} · ${
              socioMap.get(resolvedOwnerId)?.nombre ?? resolvedOwnerId
            }`
          : 'Ganado al Aumento / Sin asignar';
      }
      return {
        record: r,
        resolvedOwnerId,
        ownerName,
      };
    });
  }, [sanidadGastos, lotesPropios, lotesAumento, integranteMap, socioMap]);

  const filteredRecords = useMemo(() => {
    return enrichedRecords
      .filter(({ record, resolvedOwnerId, ownerName }) => {
        if (filterLinea !== 'ALL' && record.linea !== filterLinea) return false;
        if (filterOwnerId !== 'ALL' && resolvedOwnerId !== filterOwnerId) {
          return false;
        }
        if (filterLoteId !== 'ALL' && record.loteId !== filterLoteId) {
          return false;
        }
        if (filterRubro !== 'ALL' && record.tipo !== filterRubro) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          return (
            record.id.toLowerCase().includes(q) ||
            record.productoDetalle.toLowerCase().includes(q) ||
            record.tipo.toLowerCase().includes(q) ||
            record.loteId.toLowerCase().includes(q) ||
            (record.animalId ?? '').toLowerCase().includes(q) ||
            ownerName.toLowerCase().includes(q) ||
            (record.medioPago ?? '').toLowerCase().includes(q) ||
            (record.observaciones ?? '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort(
        (a, b) =>
          b.record.fecha.localeCompare(a.record.fecha) ||
          b.record.id.localeCompare(a.record.id)
      );
  }, [
    enrichedRecords,
    filterLinea,
    filterOwnerId,
    filterLoteId,
    filterRubro,
    searchQuery,
  ]);

  const kpis = useMemo(() => {
    const totalFiltrado = filteredRecords.reduce(
      (sum, item) => sum + (item.record.costoTotal || 0),
      0
    );
    const totalPropio = sanidadGastos
      .filter((g) => g.linea === 'propio')
      .reduce((sum, g) => sum + (g.costoTotal || 0), 0);
    const totalAumento = sanidadGastos
      .filter((g) => g.linea === 'aumento')
      .reduce((sum, g) => sum + (g.costoTotal || 0), 0);
    const totalGeneral = sanidadGastos
      .filter((g) => g.linea === 'general')
      .reduce((sum, g) => sum + (g.costoTotal || 0), 0);

    const today = new Date().toISOString().slice(0, 10);
    const proximosRefuerzos = sanidadGastos
      .filter((g) => g.proximaAplicacion && g.proximaAplicacion >= today)
      .sort((a, b) =>
        (a.proximaAplicacion ?? '').localeCompare(b.proximaAplicacion ?? '')
      );

    return {
      totalFiltrado,
      totalPropio,
      totalAumento,
      totalGeneral,
      totalGlobal: totalPropio + totalAumento + totalGeneral,
      proximosRefuerzos,
    };
  }, [filteredRecords, sanidadGastos]);

  const hasActiveFilters =
    filterLinea !== 'ALL' ||
    filterOwnerId !== 'ALL' ||
    filterLoteId !== 'ALL' ||
    filterRubro !== 'ALL' ||
    searchQuery.trim() !== '';

  const resetFilters = () => {
    setFilterLinea('ALL');
    setFilterOwnerId('ALL');
    setFilterLoteId('ALL');
    setFilterRubro('ALL');
    setSearchQuery('');
  };

  const openNewModal = () => {
    const defaultLinea: LineaGasto =
      filterLinea !== 'ALL'
        ? filterLinea
        : lotesPropios.length > 0
        ? 'propio'
        : lotesAumento.length > 0
        ? 'aumento'
        : 'general';

    let defaultOwnerId: string | undefined;
    let defaultLoteId = SIN_LOTE_ID;
    let defaultCabezas = 0;

    if (defaultLinea === 'propio') {
      const lot =
        (filterLoteId !== 'ALL' && filterLoteId !== SIN_LOTE_ID
          ? lotePropioMap.get(filterLoteId)
          : undefined) ??
        lotesPropios.find(
          (l) => filterOwnerId === 'ALL' || l.integranteId === filterOwnerId
        ) ??
        lotesPropios[0];
      defaultOwnerId = lot?.integranteId ?? integrantes[0]?.id;
      defaultLoteId = lot?.id ?? SIN_LOTE_ID;
      defaultCabezas = lot?.cabezas ?? 0;
    } else if (defaultLinea === 'aumento') {
      const lot =
        (filterLoteId !== 'ALL' && filterLoteId !== SIN_LOTE_ID
          ? loteAumentoMap.get(filterLoteId)
          : undefined) ??
        lotesAumento.find(
          (l) => filterOwnerId === 'ALL' || l.socioId === filterOwnerId
        ) ??
        lotesAumento[0];
      defaultOwnerId = lot?.socioId ?? sociosAumento[0]?.id;
      defaultLoteId = lot?.id ?? SIN_LOTE_ID;
      defaultCabezas = lot?.cabezas ?? 0;
    }

    setModal({
      isNew: true,
      form: {
        id: generateNextSanidadId(sanidadGastos),
        linea: defaultLinea,
        ownerId: defaultOwnerId,
        loteId: defaultLoteId,
        animalId: '',
        fecha: new Date().toISOString().slice(0, 10),
        tipo:
          filterRubro !== 'ALL' ? filterRubro : 'Sanidad / Vacunas',
        productoDetalle: '',
        cabezasTratadas: defaultCabezas,
        proximaAplicacion: '',
        costoTotal: 0,
        medioPago: 'Efectivo / Caja',
        observaciones: '',
      },
    });
  };

  // Opciones dinámicas dentro del modal según línea y lote elegidos
  const modalOwnerOptions = useMemo(() => {
    if (!modal) return [];
    if (modal.form.linea === 'propio') {
      return integrantes.map((i) => ({
        id: i.id,
        label: `${i.id} — ${i.nombre}`,
      }));
    }
    if (modal.form.linea === 'aumento') {
      return sociosAumento.map((s) => ({
        id: s.id,
        label: `${s.id} — ${s.nombre}`,
      }));
    }
    return [];
  }, [modal, integrantes, sociosAumento]);

  const modalLotOptions = useMemo(() => {
    if (!modal) return [];
    if (modal.form.linea === 'propio') {
      return lotesPropios
        .filter((l) => !modal.form.ownerId || l.integranteId === modal.form.ownerId)
        .map((l) => ({
          id: l.id,
          label: `${l.id} (${l.cabezas} cab. · ${l.categoria})`,
          cabezas: l.cabezas,
        }));
    }
    if (modal.form.linea === 'aumento') {
      return lotesAumento
        .filter((l) => !modal.form.ownerId || l.socioId === modal.form.ownerId)
        .map((l) => ({
          id: l.id,
          label: `${l.id} (${l.cabezas} cab. · ${l.descripcionLote})`,
          cabezas: l.cabezas,
        }));
    }
    return [];
  }, [modal, lotesPropios, lotesAumento]);

  const modalAnimalOptions = useMemo(() => {
    if (!modal || modal.form.linea !== 'propio') return [];
    if (!modal.form.loteId || modal.form.loteId === SIN_LOTE_ID) return [];
    return animalesPropios.filter((a) => a.loteId === modal.form.loteId);
  }, [modal, animalesPropios]);

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white border border-[#D4DFD7] rounded-lg p-5">
        <div>
          <h1 className="text-xl font-bold text-[#1B4332]">
            4. Gastos y Sanidad (Vinculado por Línea y Lote)
          </h1>
          <p className="text-sm text-[#3C5145] mt-1">
            Control unificado de vacunas, purgas, baños, sal mineral, concentrados,
            fletes y operaciones por lote o animal puntual, respetando la
            separación entre Ganado Propio / Familia, Ganado al Aumento (50%) y
            Gastos Generales.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onExportCsv('sanidad')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md border border-[#1B4332] text-[#1B4332] hover:bg-[#D8F3DC] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Exportar Gastos_Sanidad .csv</span>
          </button>

          <button
            type="button"
            onClick={onExportXlsx}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md border border-[#CBD7CE] bg-white hover:bg-[#EDF7EF] text-[#1B4332] transition-colors whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#40916C]" />
            <span>Excel Completo (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={openNewModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#40916C] hover:bg-[#2D6A4F] text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Registrar Gasto / Sanidad</span>
          </button>
        </div>
      </div>

      {/* KPIs de Gastos y Sanidad */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-[#D4DFD7] rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-[#E4EBE6]">
        <div className="p-4 bg-[#F7FBF8]">
          <p className="text-xs font-medium text-[#52665A]">
            Subtotal Filtrado ({filteredRecords.length} reg.)
          </p>
          <p className="text-2xl font-bold text-[#1B4332] mt-1 tabular-nums">
            {formatCurrency(kpis.totalFiltrado)}
          </p>
          <p className="text-xs text-[#52665A] mt-1 tabular-nums">
            Total acumulado histórico: {formatCurrency(kpis.totalGlobal)}
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs font-medium text-[#52665A]">
            Línea 1 — Ganado Propio / Familia
          </p>
          <p className="text-2xl font-bold text-[#1B4332] mt-1 tabular-nums">
            {formatCurrency(kpis.totalPropio)}
          </p>
          <p className="text-xs text-[#52665A] mt-1">
            Visible en lotes y Resumen (sin deuda hotel)
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs font-medium text-[#52665A]">
            Línea 2 — Ganado al Aumento (50%)
          </p>
          <p className="text-2xl font-bold text-[#1B4332] mt-1 tabular-nums">
            {formatCurrency(kpis.totalAumento)}
          </p>
          <p className="text-xs text-[#52665A] mt-1">
            Aplicable como deducción solo si se elige
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs font-medium text-[#52665A]">
            General / Finca y Refuerzos
          </p>
          <p className="text-2xl font-bold text-[#1B4332] mt-1 tabular-nums">
            {formatCurrency(kpis.totalGeneral)}
          </p>
          <p className="text-xs text-[#52665A] mt-1 tabular-nums">
            {kpis.proximosRefuerzos.length > 0
              ? `Próximo refuerzo: ${kpis.proximosRefuerzos[0].proximaAplicacion}`
              : 'Sin refuerzos sanitarios pendientes'}
          </p>
        </div>
      </div>

      {/* Recordatorio discreto de próximas aplicaciones si existen */}
      {kpis.proximosRefuerzos.length > 0 && (
        <div className="bg-[#EDF7EF] border border-[#B7E4C7] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#1B4332]">
          <div className="flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-[#40916C] shrink-0" />
            <span>
              <strong>Próximos refuerzos programados:</strong>{' '}
              {kpis.proximosRefuerzos
                .slice(0, 3)
                .map(
                  (r) =>
                    `${r.proximaAplicacion} (${r.productoDetalle} · ${
                      r.loteId === SIN_LOTE_ID ? 'Sin lote' : r.loteId
                    })`
                )
                .join('  |  ')}
            </span>
          </div>
          <span className="font-mono text-[#2D6A4F] tabular-nums">
            {kpis.proximosRefuerzos.length} recordatorio(s)
          </span>
        </div>
      )}

      {/* Filtros y Tabla */}
      <div className="bg-white border border-[#D4DFD7] rounded-lg overflow-hidden">
        <div className="flex flex-col gap-3 px-4 py-3.5 border-b border-[#E4EBE6] bg-[#FAFBF9]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#6B7D72] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar producto, lote, arete, cuenta..."
                  className="pl-8 pr-3 py-1.5 text-xs border border-[#CBD7CE] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#40916C] w-56"
                />
              </div>

              <select
                value={filterLinea}
                onChange={(e) => {
                  const val = e.target.value as 'ALL' | LineaGasto;
                  setFilterLinea(val);
                  setFilterOwnerId('ALL');
                  setFilterLoteId('ALL');
                }}
                aria-label="Filtrar por línea de ganado"
                className="px-2.5 py-1.5 text-xs border border-[#CBD7CE] rounded-md bg-white text-[#1B4332]"
              >
                <option value="ALL">Línea: Todas</option>
                <option value="propio">Ganado Propio / Familia</option>
                <option value="aumento">Ganado al Aumento (50%)</option>
                <option value="general">General / Finca</option>
              </select>

              <select
                value={filterOwnerId}
                onChange={(e) => {
                  setFilterOwnerId(e.target.value);
                  setFilterLoteId('ALL');
                }}
                aria-label="Filtrar por integrante o socio"
                className="px-2.5 py-1.5 text-xs border border-[#CBD7CE] rounded-md bg-white text-[#1B4332]"
              >
                <option value="ALL">Integrante / Socio: Todos</option>
                {ownerFilterOptions.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>

              <select
                value={filterLoteId}
                onChange={(e) => setFilterLoteId(e.target.value)}
                aria-label="Filtrar por lote"
                className="px-2.5 py-1.5 text-xs border border-[#CBD7CE] rounded-md bg-white text-[#1B4332]"
              >
                <option value="ALL">Lote: Todos</option>
                <option value={SIN_LOTE_ID}>
                  Todo el lote / Sin lote específico
                </option>
                {lotFilterOptions.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>

              <select
                value={filterRubro}
                onChange={(e) => setFilterRubro(e.target.value)}
                aria-label="Filtrar por rubro o categoría del gasto"
                className="px-2.5 py-1.5 text-xs border border-[#CBD7CE] rounded-md bg-white text-[#1B4332]"
              >
                <option value="ALL">Rubro: Todos</option>
                {availableRubros.map((rubro) => (
                  <option key={rubro} value={rubro}>
                    {rubro}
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

            <div className="text-xs font-semibold text-[#1B4332] bg-[#EDF7EF] border border-[#B7E4C7] px-3 py-1.5 rounded-md tabular-nums whitespace-nowrap">
              Subtotal filtrado: {formatCurrency(kpis.totalFiltrado)}
            </div>
          </div>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm font-medium text-[#2D4236]">
              No hay registros de gastos o sanidad para este filtro.
            </p>
            <p className="text-xs text-[#52665A] max-w-md mx-auto">
              Registra vacunas, purgas, baños, sal mineral, fletes u otros gastos
              vinculados a un lote o animal específico, o como gasto general de finca.
            </p>
            <button
              type="button"
              onClick={openNewModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#40916C] text-white hover:bg-[#2D6A4F] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Registrar primer gasto o aplicación</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#EDF7EF] text-[#1B4332] border-b border-[#D4DFD7]">
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap">ID</th>
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Fecha</th>
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                    Línea / Titular
                  </th>
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                    Lote / Animal
                  </th>
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                    Rubro / Categoría
                  </th>
                  <th className="py-2.5 px-3 font-semibold">Producto / Detalle</th>
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                    Próx. Refuerzo
                  </th>
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                    Medio de Pago
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                    Valor ($)
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EFEA]">
                {filteredRecords.map(({ record, ownerName }) => (
                  <tr
                    key={record.id}
                    className="hover:bg-[#F7FAF8] transition-colors"
                  >
                    <td className="py-2.5 px-3 font-mono font-semibold text-[#1B4332] whitespace-nowrap">
                      {record.id}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums text-[#3C5145] whitespace-nowrap">
                      {record.fecha}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-medium text-[#111C16]">
                        {getLineaGastoLabel(record.linea)}
                      </div>
                      <div className="text-[11px] text-[#52665A]">{ownerName}</div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-mono font-medium text-[#1B4332]">
                        {record.loteId === SIN_LOTE_ID
                          ? 'Sin lote específico'
                          : record.loteId}
                      </div>
                      <div className="text-[11px] text-[#52665A]">
                        {record.animalId
                          ? `Arete: ${record.animalId}`
                          : record.cabezasTratadas > 0
                          ? `${record.cabezasTratadas} cab.`
                          : 'General'}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-medium text-[#1B4332] whitespace-nowrap">
                      {record.tipo}
                    </td>
                    <td className="py-2.5 px-3 text-[#111C16] max-w-xs">
                      <div className="truncate">{record.productoDetalle}</div>
                      {record.observaciones && (
                        <div className="text-[11px] text-[#52665A] truncate">
                          {record.observaciones}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums text-[#3C5145] whitespace-nowrap">
                      {record.proximaAplicacion || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-[#3C5145] whitespace-nowrap">
                      {record.medioPago || 'Efectivo / Caja'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#1B4332] whitespace-nowrap">
                      {formatCurrency(record.costoTotal)}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setModal({
                              isNew: false,
                              form: {
                                ...record,
                                ownerId: resolveSanidadOwnerId(
                                  record,
                                  lotesPropios,
                                  lotesAumento
                                ),
                                medioPago: record.medioPago || 'Efectivo / Caja',
                              },
                            })
                          }
                          className="p-1.5 rounded text-[#3C5145] hover:bg-[#EDF7EF] hover:text-[#1B4332] cursor-pointer"
                          aria-label={`Editar gasto ${record.id}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(record)}
                          className="p-1.5 rounded text-[#6B7D72] hover:bg-red-50 hover:text-red-700 cursor-pointer"
                          aria-label={`Eliminar gasto ${record.id}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#1B4332] text-white font-semibold">
                  <td colSpan={8} className="py-3 px-3 text-right">
                    Subtotal Filtrado ({filteredRecords.length} registros):
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">
                    {formatCurrency(kpis.totalFiltrado)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* Nota de separación */}
      <div className="flex items-center gap-2 text-xs text-[#52665A]">
        <CheckCircle2 className="w-3.5 h-3.5 text-[#40916C] shrink-0" />
        <span>
          Cada gasto registrado aquí queda vinculado automáticamente al lote e
          integrante/socio correspondiente y se exporta en la hoja{' '}
          <strong>Gastos_Sanidad</strong> de Excel, sin generar deudas de hotel ni
          mezclar líneas de negocio.
        </span>
      </div>

      {/* Modal Crear / Editar Gasto y Sanidad */}
      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl bg-white rounded-lg border border-[#D4DFD7] shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#1B4332] text-white">
              <h2 className="text-sm font-semibold">
                {modal.isNew
                  ? `Registrar Gasto o Aplicación Sanitaria (${modal.form.id})`
                  : `Editar Registro (${modal.form.id})`}
              </h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="p-1 rounded text-[#D8F3DC] hover:bg-[#265A43] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!modal.form.productoDetalle.trim()) return;
                const cleanTipo = modal.form.tipo.trim() || 'Otros Gastos';
                onSaveSanidad(
                  {
                    ...modal.form,
                    tipo: cleanTipo,
                    productoDetalle: modal.form.productoDetalle.trim(),
                    ownerId:
                      modal.form.linea === 'general'
                        ? undefined
                        : modal.form.ownerId,
                    loteId:
                      modal.form.linea === 'general'
                        ? SIN_LOTE_ID
                        : modal.form.loteId || SIN_LOTE_ID,
                    animalId: modal.form.animalId?.trim() || undefined,
                    proximaAplicacion:
                      modal.form.proximaAplicacion?.trim() || undefined,
                    medioPago: modal.form.medioPago || 'Efectivo / Caja',
                    observaciones: modal.form.observaciones?.trim() || undefined,
                  },
                  modal.isNew
                );
                setModal(null);
              }}
              className="p-5 space-y-4 overflow-y-auto text-sm"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Fecha del gasto / aplicación *
                  </label>
                  <input
                    type="date"
                    required
                    value={modal.form.fecha}
                    onChange={(e) =>
                      setModal({
                        ...modal,
                        form: { ...modal.form, fecha: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Línea / Tipo de ganado *
                  </label>
                  <select
                    value={modal.form.linea}
                    onChange={(e) => {
                      const nextLinea = e.target.value as LineaGasto;
                      if (nextLinea === 'propio') {
                        const firstLot = lotesPropios[0];
                        setModal({
                          ...modal,
                          form: {
                            ...modal.form,
                            linea: 'propio',
                            ownerId:
                              firstLot?.integranteId ?? integrantes[0]?.id,
                            loteId: firstLot?.id ?? SIN_LOTE_ID,
                            animalId: '',
                            cabezasTratadas: firstLot?.cabezas ?? 0,
                          },
                        });
                      } else if (nextLinea === 'aumento') {
                        const firstLot = lotesAumento[0];
                        setModal({
                          ...modal,
                          form: {
                            ...modal.form,
                            linea: 'aumento',
                            ownerId:
                              firstLot?.socioId ?? sociosAumento[0]?.id,
                            loteId: firstLot?.id ?? SIN_LOTE_ID,
                            animalId: '',
                            cabezasTratadas: firstLot?.cabezas ?? 0,
                          },
                        });
                      } else {
                        setModal({
                          ...modal,
                          form: {
                            ...modal.form,
                            linea: 'general',
                            ownerId: undefined,
                            loteId: SIN_LOTE_ID,
                            animalId: '',
                            cabezasTratadas: 0,
                          },
                        });
                      }
                    }}
                    className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white"
                  >
                    <option value="propio">Ganado Propio / Familia</option>
                    <option value="aumento">Ganado al Aumento (50%)</option>
                    <option value="general">General / Finca</option>
                  </select>
                </div>

                {modal.form.linea !== 'general' && (
                  <div>
                    <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                      {modal.form.linea === 'propio'
                        ? 'Integrante (INT-xx)'
                        : 'Socio (SOC-xx)'}
                    </label>
                    <select
                      value={modal.form.ownerId ?? ''}
                      onChange={(e) => {
                        const nextOwner = e.target.value;
                        const matchingLot =
                          modal.form.linea === 'propio'
                            ? lotesPropios.find(
                                (l) => l.integranteId === nextOwner
                              )
                            : lotesAumento.find((l) => l.socioId === nextOwner);
                        setModal({
                          ...modal,
                          form: {
                            ...modal.form,
                            ownerId: nextOwner,
                            loteId: matchingLot?.id ?? SIN_LOTE_ID,
                            animalId: '',
                            cabezasTratadas: matchingLot?.cabezas ?? 0,
                          },
                        });
                      }}
                      className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white"
                    >
                      {modalOwnerOptions.length === 0 ? (
                        <option value="">Sin titulares registrados</option>
                      ) : (
                        modalOwnerOptions.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.label}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                )}

                {modal.form.linea !== 'general' && (
                  <div>
                    <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                      Lote vinculado
                    </label>
                    <select
                      value={modal.form.loteId}
                      onChange={(e) => {
                        const chosenLotId = e.target.value;
                        const lotInfo = modalLotOptions.find(
                          (l) => l.id === chosenLotId
                        );
                        setModal({
                          ...modal,
                          form: {
                            ...modal.form,
                            loteId: chosenLotId,
                            animalId: '',
                            cabezasTratadas: lotInfo?.cabezas ?? 0,
                          },
                        });
                      }}
                      className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white"
                    >
                      <option value={SIN_LOTE_ID}>
                        Todo el lote / Sin lote específico
                      </option>
                      {modalLotOptions.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {modal.form.linea === 'propio' &&
                  modal.form.loteId !== SIN_LOTE_ID && (
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                        Animal específico (opcional)
                      </label>
                      <select
                        value={modal.form.animalId ?? ''}
                        onChange={(e) => {
                          const nextAnimalId = e.target.value;
                          const lotCab =
                            lotePropioMap.get(modal.form.loteId)?.cabezas ?? 0;
                          setModal({
                            ...modal,
                            form: {
                              ...modal.form,
                              animalId: nextAnimalId,
                              cabezasTratadas: nextAnimalId ? 1 : lotCab,
                            },
                          });
                        }}
                        className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white"
                      >
                        <option value="">
                          Todo el lote / No aplica a un animal puntual
                        </option>
                        {modalAnimalOptions.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.id} · {a.raza} ({a.pesoIngresoKg} kg · {a.estado})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                <div className="sm:col-span-2">
                  <label
                    htmlFor="gasto-rubro-select"
                    className="block text-xs font-semibold text-[#1B4332] mb-1"
                  >
                    Rubro / Categoría del gasto *
                  </label>
                  <RubroGastoSelect
                    id="gasto-rubro-select"
                    value={modal.form.tipo}
                    onChange={(rubro) =>
                      setModal({
                        ...modal,
                        form: { ...modal.form, tipo: rubro },
                      })
                    }
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Producto / Detalle *
                  </label>
                  <input
                    type="text"
                    required
                    value={modal.form.productoDetalle}
                    onChange={(e) =>
                      setModal({
                        ...modal,
                        form: { ...modal.form, productoDetalle: e.target.value },
                      })
                    }
                    placeholder="Ej. Vacuna Aftosa + Ivermectina 1% / 4 bultos Sal Mineral"
                    className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Valor / Monto ($) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={modal.form.costoTotal}
                    onChange={(e) =>
                      setModal({
                        ...modal,
                        form: {
                          ...modal.form,
                          costoTotal: Math.max(0, Number(e.target.value) || 0),
                        },
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono font-semibold border border-[#CBD7CE] rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Medio de pago / Cuenta *
                  </label>
                  <select
                    value={modal.form.medioPago || 'Efectivo / Caja'}
                    onChange={(e) =>
                      setModal({
                        ...modal,
                        form: { ...modal.form, medioPago: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white"
                  >
                    {MEDIOS_PAGO_GASTO.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Próxima aplicación / Refuerzo (opcional)
                  </label>
                  <input
                    type="date"
                    value={modal.form.proximaAplicacion ?? ''}
                    onChange={(e) =>
                      setModal({
                        ...modal,
                        form: {
                          ...modal.form,
                          proximaAplicacion: e.target.value,
                        },
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Cabezas tratadas / cubiertas
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={modal.form.cabezasTratadas}
                    onChange={(e) =>
                      setModal({
                        ...modal,
                        form: {
                          ...modal.form,
                          cabezasTratadas: Math.max(
                            0,
                            Number(e.target.value) || 0
                          ),
                        },
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD7CE] rounded-md"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Observaciones / Factura
                  </label>
                  <input
                    type="text"
                    value={modal.form.observaciones ?? ''}
                    onChange={(e) =>
                      setModal({
                        ...modal,
                        form: { ...modal.form, observaciones: e.target.value },
                      })
                    }
                    placeholder="Proveedor veterinario, dosis o número de factura"
                    className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E4EBE6]">
                <button
                  type="button"
                  onClick={() => setModal(null)}
                  className="px-4 py-2 text-xs font-medium rounded-md border border-[#CBD7CE] text-[#3C5145] hover:bg-[#F4F7F5] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold rounded-md bg-[#40916C] hover:bg-[#2D6A4F] text-white cursor-pointer"
                >
                  Guardar Gasto / Sanidad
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
                  Eliminar registro de gasto / sanidad
                </h3>
                <p className="text-xs text-[#52665A] mt-1">
                  ¿Deseas eliminar <strong>{confirmDelete.id}</strong> (
                  {confirmDelete.productoDetalle} —{' '}
                  {formatCurrency(confirmDelete.costoTotal)})? Se guardará respaldo
                  automático previo en el equipo.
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
                  onDeleteSanidad(confirmDelete.id);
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
