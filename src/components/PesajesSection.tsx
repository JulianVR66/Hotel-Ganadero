import React, { useMemo, useState } from 'react';
import {
  Plus,
  Edit3,
  Trash2,
  Download,
  Scale,
  X,
  AlertCircle,
} from 'lucide-react';
import {
  AnimalPropio,
  LineaNegocio,
  PesajeRecord,
} from '../types/cattle';
import {
  diffDaysBetween,
  formatKg,
  generateNextPesajeId,
} from '../utils/format';

export interface LotOption {
  id: string;
  ownerId: string;
  ownerName: string;
  categoria: string;
  fechaIngreso: string;
  cabezas: number;
  pesoBaseKg: number;
}

interface PesajesSectionProps {
  linea: LineaNegocio;
  lots: LotOption[];
  animales?: AnimalPropio[];
  allPesajes: PesajeRecord[];
  filterOwnerId: string;
  filterLoteId: string;
  filterCategoria: string;
  searchQuery: string;
  onSavePesaje: (pesaje: PesajeRecord, isNew: boolean) => void;
  onDeletePesaje: (id: string) => void;
  onExportCsv: () => void;
}

export const PesajesSection: React.FC<PesajesSectionProps> = ({
  linea,
  lots,
  animales = [],
  allPesajes,
  filterOwnerId,
  filterLoteId,
  filterCategoria,
  searchQuery,
  onSavePesaje,
  onDeletePesaje,
  onExportCsv,
}) => {
  const [modal, setModal] = useState<{
    isNew: boolean;
    form: PesajeRecord;
  } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<PesajeRecord | null>(null);

  const lotMap = useMemo(() => new Map(lots.map((l) => [l.id, l])), [lots]);
  const animalMap = useMemo(
    () => new Map(animales.map((a) => [a.id, a])),
    [animales]
  );

  // Pesajes de esta línea ordenados cronológicamente para calcular variación entre pesajes
  const linePesajesSorted = useMemo(() => {
    return allPesajes
      .filter((p) => p.linea === linea)
      .slice()
      .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id));
  }, [allPesajes, linea]);

  const enrichedRows = useMemo(() => {
    const prevByKey = new Map<string, PesajeRecord>();
    return linePesajesSorted
      .map((p) => {
        const lot = lotMap.get(p.loteId);
        const animal = p.animalId ? animalMap.get(p.animalId) : undefined;
        const key = `${p.loteId}::${p.animalId || 'LOTE'}`;
        const prev = prevByKey.get(key);
        prevByKey.set(key, p);

        const pesoBase = animal ? animal.pesoIngresoKg : lot?.pesoBaseKg ?? 0;
        const fechaBase = animal ? animal.fechaIngreso : lot?.fechaIngreso ?? '';
        const kilosGanadosAcum = p.pesoTotalKg - pesoBase;
        const variacionAnterior = prev ? p.pesoTotalKg - prev.pesoTotalKg : null;
        const promedioCab =
          p.cabezasPesadas > 0 ? p.pesoTotalKg / p.cabezasPesadas : 0;
        const dias = diffDaysBetween(fechaBase, p.fecha);
        const gdpTotal =
          dias > 0 && p.cabezasPesadas > 0
            ? kilosGanadosAcum / (dias * p.cabezasPesadas)
            : null;

        return {
          pesaje: p,
          lot,
          animal,
          pesoBase,
          kilosGanadosAcum,
          variacionAnterior,
          promedioCab,
          dias,
          gdpTotal,
        };
      })
      .reverse();
  }, [linePesajesSorted, lotMap, animalMap]);

  const filteredRows = useMemo(() => {
    return enrichedRows.filter(({ pesaje, lot, animal }) => {
      if (filterOwnerId !== 'ALL' && lot?.ownerId !== filterOwnerId) {
        return false;
      }
      if (filterLoteId !== 'ALL' && pesaje.loteId !== filterLoteId) {
        return false;
      }
      if (filterCategoria !== 'ALL' && lot?.categoria !== filterCategoria) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          pesaje.id.toLowerCase().includes(q) ||
          pesaje.loteId.toLowerCase().includes(q) ||
          (pesaje.animalId ?? '').toLowerCase().includes(q) ||
          (lot?.ownerName ?? '').toLowerCase().includes(q) ||
          (animal?.raza ?? '').toLowerCase().includes(q) ||
          (pesaje.observaciones ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    enrichedRows,
    filterOwnerId,
    filterLoteId,
    filterCategoria,
    searchQuery,
  ]);

  const openNewPesaje = () => {
    const defaultLot =
      (filterLoteId !== 'ALL' ? lotMap.get(filterLoteId) : undefined) ??
      lots.find((l) => filterOwnerId === 'ALL' || l.ownerId === filterOwnerId) ??
      lots[0];
    if (!defaultLot) return;

    setModal({
      isNew: true,
      form: {
        id: generateNextPesajeId(allPesajes),
        linea,
        loteId: defaultLot.id,
        animalId: undefined,
        fecha: new Date().toISOString().slice(0, 10),
        cabezasPesadas: defaultLot.cabezas,
        pesoTotalKg: defaultLot.pesoBaseKg,
        observaciones: '',
      },
    });
  };

  const selectedModalLot = modal ? lotMap.get(modal.form.loteId) : undefined;
  const selectedModalAnimals = useMemo(() => {
    if (!modal || linea !== 'propio') return [];
    return animales.filter((a) => a.loteId === modal.form.loteId);
  }, [modal, linea, animales]);

  const modalPreview = useMemo(() => {
    if (!modal) return null;
    const animal = modal.form.animalId
      ? animalMap.get(modal.form.animalId)
      : undefined;
    const pesoBase = animal
      ? animal.pesoIngresoKg
      : selectedModalLot?.pesoBaseKg ?? 0;
    const ganancia = modal.form.pesoTotalKg - pesoBase;
    const prom =
      modal.form.cabezasPesadas > 0
        ? modal.form.pesoTotalKg / modal.form.cabezasPesadas
        : 0;
    return { pesoBase, ganancia, prom };
  }, [modal, animalMap, selectedModalLot]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[#FAFBF9] border-b border-[#E4EBE6]">
        <div className="flex items-center gap-2 text-xs text-[#3C5145]">
          <Scale className="w-4 h-4 text-[#40916C] shrink-0" />
          <span>
            Control de pesajes de{' '}
            <strong>
              {linea === 'propio' ? 'Ganado Propio / Familia' : 'Ganado al Aumento'}
            </strong>
            : calcula kilos ganados acumulados y ganancia entre pesajes.
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openNewPesaje}
            disabled={lots.length === 0}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#40916C] hover:bg-[#2D6A4F] disabled:opacity-50 text-white cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Registrar Pesaje</span>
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

      {lots.length === 0 ? (
        <div className="p-10 text-center text-xs text-[#52665A]">
          Primero registra al menos un lote en esta línea para poder llevar su control de
          pesajes.
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="p-10 text-center space-y-3">
          <p className="text-sm font-medium text-[#2D4236]">
            No hay pesajes registrados para este filtro.
          </p>
          <button
            type="button"
            onClick={openNewPesaje}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#40916C] text-white hover:bg-[#2D6A4F] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Registrar primer pesaje</span>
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
                  Lote / Categoría
                </th>
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                  {linea === 'propio' ? 'Integrante / Alcance' : 'Socio'}
                </th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                  Cab.
                </th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                  Peso Base
                </th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                  Peso Registrado
                </th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                  Prom./Cab
                </th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                  Ganancia Acum.
                </th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                  Vs. Anterior
                </th>
                <th className="py-2.5 px-3 font-semibold">Observaciones</th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                  Acciones
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EFEA]">
              {filteredRows.map(
                ({
                  pesaje,
                  lot,
                  pesoBase,
                  kilosGanadosAcum,
                  variacionAnterior,
                  promedioCab,
                  gdpTotal,
                }) => (
                  <tr key={pesaje.id} className="hover:bg-[#F7FAF8]">
                    <td className="py-2.5 px-3 font-mono font-semibold text-[#1B4332] whitespace-nowrap">
                      {pesaje.id}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums text-[#3C5145] whitespace-nowrap">
                      {pesaje.fecha}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-mono font-medium text-[#111C16]">
                        {pesaje.loteId}
                        {pesaje.animalId ? ` · Arete ${pesaje.animalId}` : ''}
                      </div>
                      <div className="text-[11px] text-[#52665A]">
                        {lot?.categoria ?? '—'}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="text-[#111C16]">
                        {lot?.ownerName ?? '—'}
                      </div>
                      <div className="text-[11px] text-[#52665A]">
                        {pesaje.animalId ? 'Pesaje individual' : 'Pesaje de lote completo'}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {pesaje.cabezasPesadas}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#52665A]">
                      {formatKg(pesoBase)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#1B4332]">
                      {formatKg(pesaje.pesoTotalKg)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {formatKg(promedioCab)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                        kilosGanadosAcum >= 0 ? 'text-[#1B4332]' : 'text-red-700'
                      }`}
                    >
                      <div>
                        {kilosGanadosAcum > 0 ? '+' : ''}
                        {formatKg(kilosGanadosAcum)}
                      </div>
                      {gdpTotal !== null && (
                        <div className="text-[11px] font-normal text-[#52665A]">
                          {gdpTotal.toFixed(2)} kg/cab/día
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {variacionAnterior === null ? (
                        <span className="text-[#6B7D72]">1er pesaje</span>
                      ) : (
                        <span
                          className={
                            variacionAnterior >= 0
                              ? 'text-[#1B4332] font-medium'
                              : 'text-red-700 font-medium'
                          }
                        >
                          {variacionAnterior > 0 ? '+' : ''}
                          {formatKg(variacionAnterior)}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-[#52665A] max-w-xs truncate">
                      {pesaje.observaciones || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setModal({ isNew: false, form: { ...pesaje } })
                          }
                          className="p-1.5 rounded text-[#3C5145] hover:bg-[#EDF7EF] hover:text-[#1B4332] cursor-pointer"
                          aria-label={`Editar pesaje ${pesaje.id}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(pesaje)}
                          className="p-1.5 rounded text-[#6B7D72] hover:bg-red-50 hover:text-red-700 cursor-pointer"
                          aria-label={`Eliminar pesaje ${pesaje.id}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal Crear/Editar Pesaje */}
      {modal && modalPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white rounded-lg border border-[#D4DFD7] shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#1B4332] text-white">
              <h2 className="text-sm font-semibold">
                {modal.isNew
                  ? `Registrar Pesaje (${modal.form.id})`
                  : `Editar Pesaje (${modal.form.id})`}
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
                onSavePesaje(modal.form, modal.isNew);
                setModal(null);
              }}
              className="p-5 space-y-3.5 text-sm"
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
                          animalId: undefined,
                          cabezasPesadas: nextLot?.cabezas ?? 1,
                        },
                      });
                    }}
                    className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white"
                  >
                    {lots.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.id} — {l.ownerName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Fecha del Pesaje *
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

              {linea === 'propio' && selectedModalAnimals.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Alcance del Pesaje (Lote completo o Arete individual)
                  </label>
                  <select
                    value={modal.form.animalId ?? ''}
                    onChange={(e) => {
                      const animalId = e.target.value || undefined;
                      const animal = animalId
                        ? animalMap.get(animalId)
                        : undefined;
                      setModal({
                        ...modal,
                        form: {
                          ...modal.form,
                          animalId,
                          cabezasPesadas: animal
                            ? 1
                            : selectedModalLot?.cabezas ?? 1,
                        },
                      });
                    }}
                    className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white"
                  >
                    <option value="">
                      Todo el lote ({selectedModalLot?.cabezas ?? 0} cabezas)
                    </option>
                    {selectedModalAnimals.map((a) => (
                      <option key={a.id} value={a.id}>
                        Arete {a.id} ({formatKg(a.pesoIngresoKg)} ingreso ·{' '}
                        {a.estado})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Cabezas Pesadas *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    disabled={Boolean(modal.form.animalId)}
                    value={modal.form.cabezasPesadas}
                    onChange={(e) =>
                      setModal({
                        ...modal,
                        form: {
                          ...modal.form,
                          cabezasPesadas: Math.max(
                            1,
                            Number(e.target.value) || 1
                          ),
                        },
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD7CE] rounded-md disabled:bg-[#F2F6F3]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Peso Registrado (kg) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.1"
                    required
                    value={modal.form.pesoTotalKg}
                    onChange={(e) =>
                      setModal({
                        ...modal,
                        form: {
                          ...modal.form,
                          pesoTotalKg: Math.max(
                            0,
                            Number(e.target.value) || 0
                          ),
                        },
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono font-semibold border border-[#CBD7CE] rounded-md"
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
                  placeholder="Potrero, báscula o novedades del pesaje"
                  className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md"
                />
              </div>

              <div className="p-3 rounded-md bg-[#EDF7EF] border border-[#B7E4C7] grid grid-cols-3 gap-2 text-xs text-[#1B4332] tabular-nums">
                <div>
                  Base: <strong className="font-mono">{formatKg(modalPreview.pesoBase)}</strong>
                </div>
                <div>
                  Prom/cab: <strong className="font-mono">{formatKg(modalPreview.prom)}</strong>
                </div>
                <div>
                  Ganancia:{' '}
                  <strong className="font-mono">
                    {modalPreview.ganancia > 0 ? '+' : ''}
                    {formatKg(modalPreview.ganancia)}
                  </strong>
                </div>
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
                  Guardar Pesaje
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
                  Eliminar registro de pesaje
                </h3>
                <p className="text-xs text-[#52665A] mt-1">
                  ¿Deseas eliminar el pesaje <strong>{confirmDelete.id}</strong> (
                  {confirmDelete.loteId} — {formatKg(confirmDelete.pesoTotalKg)})?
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
                  onDeletePesaje(confirmDelete.id);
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
