import React, { useMemo, useState } from 'react';
import {
  Plus,
  Edit3,
  Trash2,
  Download,
  Stethoscope,
  X,
  AlertCircle,
  GripVertical,
} from 'lucide-react';
import {
  AnimalIndividualBase,
  LineaNegocio,
  MEDIOS_PAGO_GASTO,
  RUBROS_GASTO_SANIDAD,
  SIN_LOTE_ID,
  SanidadGastoRecord,
} from '../types/cattle';
import {
  formatCurrency,
  generateNextSanidadId,
  getRefuerzoAlertInfo,
  getTodayIsoDate,
} from '../utils/format';
import { LotOption } from './PesajesSection';
import { RubroGastoSelect } from './RubroGastoSelect';
import { SanidadAlertsBanner } from './SanidadAlertsBanner';
import { applyTabOrder } from '../utils/reorder';
import { useScopedDragReorder } from '../hooks/useScopedDragReorder';

interface SanidadSectionProps {
  linea: LineaNegocio;
  lots: LotOption[];
  animales?: AnimalIndividualBase[];
  allSanidadGastos: SanidadGastoRecord[];
  filterOwnerId: string;
  filterLoteId: string;
  filterCategoria: string;
  searchQuery: string;
  customOrder?: string[];
  onReorder?: (orderedIds: string[]) => void;
  onSaveSanidad: (record: SanidadGastoRecord, isNew: boolean) => void;
  onDeleteSanidad: (id: string) => void;
  onExportCsv: () => void;
}

export const SanidadSection: React.FC<SanidadSectionProps> = ({
  linea,
  lots,
  animales = [],
  allSanidadGastos,
  filterOwnerId,
  filterLoteId,
  filterCategoria,
  searchQuery,
  customOrder,
  onReorder,
  onSaveSanidad,
  onDeleteSanidad,
  onExportCsv,
}) => {
  const [filterTipo, setFilterTipo] = useState<string>('ALL');
  const [modal, setModal] = useState<{
    isNew: boolean;
    form: SanidadGastoRecord;
  } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<SanidadGastoRecord | null>(
    null
  );

  const lotMap = useMemo(() => new Map(lots.map((l) => [l.id, l])), [lots]);
  const lotNameMap = useMemo(
    () => new Map(lots.map((l) => [l.id, l.ownerName])),
    [lots]
  );

  const availableRubros = useMemo(() => {
    const set = new Set<string>(RUBROS_GASTO_SANIDAD);
    allSanidadGastos.forEach((g) => {
      if (g.linea === linea && g.tipo) set.add(g.tipo);
    });
    return Array.from(set);
  }, [allSanidadGastos, linea]);

  const orderedRecords = useMemo(() => {
    const sorted = allSanidadGastos
      .filter((r) => r.linea === linea)
      .slice()
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id.localeCompare(a.id));
    return applyTabOrder(sorted, (r) => r.id, customOrder, 'start');
  }, [allSanidadGastos, linea, customOrder]);

  const filteredRecords = useMemo(() => {
    return orderedRecords.filter((r) => {
      const lot = lotMap.get(r.loteId);
      const ownerId = r.ownerId ?? lot?.ownerId;
      if (filterOwnerId !== 'ALL' && ownerId !== filterOwnerId) {
        return false;
      }
      if (filterLoteId !== 'ALL' && r.loteId !== filterLoteId) {
        return false;
      }
      if (filterCategoria !== 'ALL' && lot?.categoria !== filterCategoria) {
        return false;
      }
      if (filterTipo !== 'ALL' && r.tipo !== filterTipo) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          r.id.toLowerCase().includes(q) ||
          r.loteId.toLowerCase().includes(q) ||
          (r.animalId ?? '').toLowerCase().includes(q) ||
          r.tipo.toLowerCase().includes(q) ||
          r.productoDetalle.toLowerCase().includes(q) ||
          (r.medioPago ?? '').toLowerCase().includes(q) ||
          (r.observaciones ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    orderedRecords,
    lotMap,
    filterOwnerId,
    filterLoteId,
    filterCategoria,
    filterTipo,
    searchQuery,
  ]);

  const sanidadDrag = useScopedDragReorder({
    groupKey: linea === 'propio' ? 'propio:sanidad' : 'aumento:sanidad',
    allDisplayIds: orderedRecords.map((r) => r.id),
    visibleIds: filteredRecords.map((r) => r.id),
    onReorder: (_groupKey, ids) => onReorder?.(ids),
  });

  const totalCosto = useMemo(
    () => filteredRecords.reduce((acc, r) => acc + (r.costoTotal || 0), 0),
    [filteredRecords]
  );

  const openNewSanidad = () => {
    const defaultLot =
      (filterLoteId !== 'ALL' ? lotMap.get(filterLoteId) : undefined) ??
      lots.find((l) => filterOwnerId === 'ALL' || l.ownerId === filterOwnerId) ??
      lots[0];
    if (!defaultLot) return;

    setModal({
      isNew: true,
      form: {
        id: generateNextSanidadId(allSanidadGastos),
        linea,
        ownerId: defaultLot.ownerId,
        loteId: defaultLot.id,
        animalId: '',
        fecha: getTodayIsoDate(),
        tipo: 'Sanidad / Vacunas',
        productoDetalle: '',
        cabezasTratadas: defaultLot.cabezas,
        proximaAplicacion: '',
        costoTotal: 0,
        medioPago: 'Efectivo / Caja',
        observaciones: '',
      },
    });
  };

  const handleRegisterRefuerzo = (rec: SanidadGastoRecord) => {
    const lot = lotMap.get(rec.loteId);
    setModal({
      isNew: true,
      form: {
        id: generateNextSanidadId(allSanidadGastos),
        linea,
        ownerId: rec.ownerId ?? lot?.ownerId,
        loteId: rec.loteId,
        animalId: rec.animalId ?? '',
        fecha: getTodayIsoDate(),
        tipo: rec.tipo,
        productoDetalle: rec.productoDetalle,
        cabezasTratadas: rec.cabezasTratadas || lot?.cabezas || 0,
        proximaAplicacion: '',
        costoTotal: rec.costoTotal,
        medioPago: rec.medioPago || 'Efectivo / Caja',
        observaciones: `Refuerzo de ${rec.id}`,
      },
    });
  };

  const handleEditRecordFromBanner = (rec: SanidadGastoRecord) => {
    setModal({
      isNew: false,
      form: {
        ...rec,
        medioPago: rec.medioPago || 'Efectivo / Caja',
      },
    });
  };

  const modalAnimals = useMemo(() => {
    if (!modal) return [];
    if (!modal.form.loteId || modal.form.loteId === SIN_LOTE_ID) return [];
    return animales.filter((a) => a.loteId === modal.form.loteId);
  }, [modal, animales]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[#FAFBF9] border-b border-[#E4EBE6]">
        <div className="flex items-center gap-2 text-xs text-[#3C5145]">
          <Stethoscope className="w-4 h-4 text-[#40916C] shrink-0" />
          <span>
            {linea === 'propio'
              ? 'Sanidad y gastos puntuales vinculados a Ganado Propio / Familia (100% independientes, sin deudas de hotel).'
              : 'Sanidad y gastos de lotes al Aumento (referencia separada para liquidación y deducciones del 50%).'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterTipo}
            onChange={(e) => setFilterTipo(e.target.value)}
            aria-label="Filtrar por rubro de sanidad o gasto"
            className="px-2.5 py-1.5 text-xs border border-[#CBD7CE] rounded-md bg-white text-[#1B4332]"
          >
            <option value="ALL">Todos los rubros</option>
            {availableRubros.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={openNewSanidad}
            disabled={lots.length === 0}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#40916C] hover:bg-[#2D6A4F] disabled:opacity-50 text-white cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Registrar Sanidad / Gasto</span>
          </button>

          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md border border-[#CBD7CE] bg-white hover:bg-[#EDF7EF] text-[#1B4332] cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#40916C]" />
            <span>Exportar CSV</span>
          </button>
        </div>
      </div>

      <div className="px-4">
        <SanidadAlertsBanner
          linea={linea}
          sanidadGastos={allSanidadGastos}
          lotNameMap={lotNameMap}
          onRegisterRefuerzo={handleRegisterRefuerzo}
          onEditRecord={handleEditRecordFromBanner}
        />
      </div>

      {lots.length === 0 ? (
        <div className="p-10 text-center text-xs text-[#52665A]">
          Primero registra al menos un lote en esta línea para anotar aplicaciones
          sanitarias o gastos por lote.
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="p-10 text-center space-y-3">
          <p className="text-sm font-medium text-[#2D4236]">
            No hay registros de sanidad o gastos para este filtro.
          </p>
          <button
            type="button"
            onClick={openNewSanidad}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#40916C] text-white hover:bg-[#2D6A4F] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Registrar primera aplicación o gasto</span>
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
                  Lote / Animal
                </th>
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                  {linea === 'propio' ? 'Integrante' : 'Socio'}
                </th>
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Rubro</th>
                <th className="py-2.5 px-3 font-semibold">Producto / Detalle</th>
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                  Refuerzo
                </th>
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                  Medio Pago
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
              {filteredRecords.map((rec) => {
                const lot = lotMap.get(rec.loteId);
                const rowDrag = sanidadDrag.getItemDragProps(rec.id);
                return (
                  <tr
                    key={rec.id}
                    draggable={rowDrag.draggable}
                    onDragStart={rowDrag.onDragStart}
                    onDragOver={rowDrag.onDragOver}
                    onDragLeave={rowDrag.onDragLeave}
                    onDrop={rowDrag.onDrop}
                    onDragEnd={rowDrag.onDragEnd}
                    className={`hover:bg-[#F7FAF8] transition-colors ${rowDrag.indicatorClassName}`}
                  >
                    <td className="py-2.5 px-3 font-mono font-semibold text-[#1B4332] whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        {sanidadDrag.canDrag && (
                          <span
                            title="Arrastra para mover arriba o abajo"
                            className="text-[#7A8F82] hover:text-[#1B4332] cursor-grab active:cursor-grabbing shrink-0"
                          >
                            <GripVertical className="w-3.5 h-3.5" />
                          </span>
                        )}
                        <span>{rec.id}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 tabular-nums text-[#3C5145] whitespace-nowrap">
                      {rec.fecha}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-mono font-medium text-[#111C16]">
                        {rec.loteId === SIN_LOTE_ID ? 'Sin lote' : rec.loteId}
                      </div>
                      <div className="text-[11px] text-[#52665A]">
                        {rec.animalId
                          ? `Arete: ${rec.animalId}`
                          : lot?.categoria ?? '—'}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-[#111C16] whitespace-nowrap">
                      {lot?.ownerName ?? rec.ownerId ?? '—'}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-[#1B4332] whitespace-nowrap">
                      {rec.tipo}
                    </td>
                    <td className="py-2.5 px-3 text-[#111C16]">
                      <div>{rec.productoDetalle}</div>
                      {rec.observaciones && (
                        <div className="text-[11px] text-[#52665A] truncate max-w-xs">
                          {rec.observaciones}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">
                      {(() => {
                        const alertInfo = getRefuerzoAlertInfo(
                          rec.proximaAplicacion
                        );
                        if (!alertInfo || !rec.proximaAplicacion) {
                          return <span className="text-[#6B7D72]">—</span>;
                        }
                        return (
                          <div className="space-y-0.5">
                            <div className="text-[#111C16]">
                              {rec.proximaAplicacion}
                            </div>
                            <span
                              className={`inline-block px-1.5 py-0.5 text-[10px] font-semibold rounded-full ${
                                alertInfo.status === 'vencido'
                                  ? 'bg-red-100 text-red-800'
                                  : alertInfo.status === 'hoy'
                                  ? 'bg-amber-200 text-amber-900'
                                  : alertInfo.status === 'proximo'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-[#EDF7EF] text-[#1B4332]'
                              }`}
                            >
                              {alertInfo.badgeText}
                            </span>
                          </div>
                        );
                      })()}
                    </td>
                    <td className="py-2.5 px-3 text-[#3C5145] whitespace-nowrap">
                      {rec.medioPago || 'Efectivo / Caja'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#1B4332] whitespace-nowrap">
                      {formatCurrency(rec.costoTotal)}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setModal({
                              isNew: false,
                              form: {
                                ...rec,
                                medioPago: rec.medioPago || 'Efectivo / Caja',
                              },
                            })
                          }
                          className="p-1.5 rounded text-[#3C5145] hover:bg-[#EDF7EF] hover:text-[#1B4332] cursor-pointer"
                          aria-label={`Editar registro ${rec.id}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(rec)}
                          className="p-1.5 rounded text-[#6B7D72] hover:bg-red-50 hover:text-red-700 cursor-pointer"
                          aria-label={`Eliminar registro ${rec.id}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-[#F2F6F3] border-t border-[#D4DFD7] text-xs font-semibold text-[#1B4332]">
                <td colSpan={8} className="py-2.5 px-3 text-right">
                  Total Sanidad y Gastos ({filteredRecords.length} registros):
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                  {formatCurrency(totalCosto)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {/* Modal Crear/Editar Sanidad / Gasto */}
      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white rounded-lg border border-[#D4DFD7] shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#1B4332] text-white">
              <h2 className="text-sm font-semibold">
                {modal.isNew
                  ? `Registrar Sanidad / Gasto (${modal.form.id})`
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
                const lot = lotMap.get(modal.form.loteId);
                onSaveSanidad(
                  {
                    ...modal.form,
                    ownerId: modal.form.ownerId ?? lot?.ownerId,
                    tipo: modal.form.tipo.trim() || 'Otros Gastos',
                    productoDetalle: modal.form.productoDetalle.trim(),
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
              className="p-5 space-y-3.5 text-sm overflow-y-auto"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Lote *
                  </label>
                  <select
                    value={modal.form.loteId}
                    onChange={(e) => {
                      const nextLot = lotMap.get(e.target.value);
                      setModal({
                        ...modal,
                        form: {
                          ...modal.form,
                          loteId: e.target.value,
                          ownerId: nextLot?.ownerId ?? modal.form.ownerId,
                          animalId: '',
                          cabezasTratadas: nextLot?.cabezas ?? 0,
                        },
                      });
                    }}
                    className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white"
                  >
                    <option value={SIN_LOTE_ID}>
                      Todo el lote / Sin lote específico
                    </option>
                    {lots.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.id} — {l.ownerName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Fecha *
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
              </div>

              {modal.form.loteId !== SIN_LOTE_ID && modalAnimals.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Animal específico (opcional)
                  </label>
                  <select
                    value={modal.form.animalId ?? ''}
                    onChange={(e) => {
                      const nextAnimal = e.target.value;
                      const lot = lotMap.get(modal.form.loteId);
                      setModal({
                        ...modal,
                        form: {
                          ...modal.form,
                          animalId: nextAnimal,
                          cabezasTratadas: nextAnimal
                            ? 1
                            : lot?.cabezas ?? modal.form.cabezasTratadas,
                        },
                      });
                    }}
                    className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white"
                  >
                    <option value="">
                      Todo el lote / No aplica a un animal puntual
                    </option>
                    {modalAnimals.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.id} · {a.raza} ({a.pesoIngresoKg} kg)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                  Rubro / Categoría del gasto *
                </label>
                <RubroGastoSelect
                  value={modal.form.tipo}
                  onChange={(rubro) =>
                    setModal({
                      ...modal,
                      form: { ...modal.form, tipo: rubro },
                    })
                  }
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                  Producto o Detalle del Gasto *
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
                  placeholder="Ej. Vacuna Aftosa + Ivermectina 1%"
                  className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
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
                    Medio de pago / Cuenta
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
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Cabezas Tratadas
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
                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Próxima aplicación (opcional)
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
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                  Observaciones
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
                  placeholder="Dosis, proveedor o factura"
                  className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E4EBE6]">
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
                  Guardar Registro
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
                  Eliminar registro sanitario / gasto
                </h3>
                <p className="text-xs text-[#52665A] mt-1">
                  ¿Deseas eliminar <strong>{confirmDelete.id}</strong> (
                  {confirmDelete.productoDetalle} —{' '}
                  {formatCurrency(confirmDelete.costoTotal)})?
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
