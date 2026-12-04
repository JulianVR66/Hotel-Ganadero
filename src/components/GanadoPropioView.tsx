import React, { useMemo, useState } from 'react';
import {
  Plus,
  Edit3,
  Trash2,
  Search,
  DollarSign,
  Download,
  UserPlus,
  Layers,
  Tag,
  Scale,
  Stethoscope,
  X,
  CheckCircle2,
  AlertCircle,
  Wand2,
} from 'lucide-react';
import {
  AnimalPropio,
  CATEGORIAS_GANADO,
  EstadoAnimal,
  Integrante,
  LotePropio,
  PesajeRecord,
  SanidadGastoRecord,
  SexoAnimal,
  VentaPropioPayload,
} from '../types/cattle';
import {
  calcCostoPuesto,
  calcGastosPorLoteMap,
  calcResumenPorIntegrante,
  calcUtilidadLotePropio,
  formatCurrency,
  formatKg,
  generateNextIntegranteId,
  generateNextLotePropioId,
  hasLotePropioVenta,
} from '../utils/format';
import { CsvSection } from '../utils/excel';
import { CategorySelect } from './CategorySelect';
import { RazaGanadoSelect } from './RazaGanadoSelect';
import { LotOption, PesajesSection } from './PesajesSection';
import { SanidadSection } from './SanidadSection';

interface GanadoPropioViewProps {
  integrantes: Integrante[];
  lotesPropios: LotePropio[];
  animalesPropios: AnimalPropio[];
  pesajes: PesajeRecord[];
  sanidadGastos: SanidadGastoRecord[];
  onSaveIntegrante: (integrante: Integrante, isNew: boolean) => void;
  onDeleteIntegrante: (id: string) => void;
  onSaveLote: (lote: LotePropio, isNew: boolean) => void;
  onDeleteLote: (id: string) => void;
  onSaveAnimal: (animal: AnimalPropio, isNew: boolean, originalId?: string) => void;
  onBulkAddAnimals: (animals: AnimalPropio[]) => void;
  onDeleteAnimal: (id: string) => void;
  onUpdateAnimalEstado: (id: string, estado: EstadoAnimal) => void;
  onUpdateAnimalSexo: (id: string, sexo: SexoAnimal) => void;
  onRegisterVenta: (payload: VentaPropioPayload) => void;
  onSavePesaje: (pesaje: PesajeRecord, isNew: boolean) => void;
  onDeletePesaje: (id: string) => void;
  onSaveSanidad: (record: SanidadGastoRecord, isNew: boolean) => void;
  onDeleteSanidad: (id: string) => void;
  onExportCsv: (section: CsvSection) => void;
}

type PropioSubTab = 'lotes' | 'animales' | 'pesajes' | 'sanidad';

export const GanadoPropioView: React.FC<GanadoPropioViewProps> = ({
  integrantes,
  lotesPropios,
  animalesPropios,
  pesajes,
  sanidadGastos,
  onSaveIntegrante,
  onDeleteIntegrante,
  onSaveLote,
  onDeleteLote,
  onSaveAnimal,
  onBulkAddAnimals,
  onDeleteAnimal,
  onUpdateAnimalEstado,
  onUpdateAnimalSexo,
  onRegisterVenta,
  onSavePesaje,
  onDeletePesaje,
  onSaveSanidad,
  onDeleteSanidad,
  onExportCsv,
}) => {
  const [selectedIntegranteId, setSelectedIntegranteId] = useState<string>('ALL');
  const [subTab, setSubTab] = useState<PropioSubTab>('lotes');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterLoteId, setFilterLoteId] = useState<string>('ALL');
  const [filterCategoria, setFilterCategoria] = useState<string>('ALL');
  const [filterEstado, setFilterEstado] = useState<'ALL' | EstadoAnimal>('ALL');

  // Modales
  const [integranteModal, setIntegranteModal] = useState<{
    open: boolean;
    isNew: boolean;
    form: Integrante;
  } | null>(null);

  const [loteModal, setLoteModal] = useState<{
    open: boolean;
    isNew: boolean;
    manualCosto: boolean;
    form: LotePropio;
  } | null>(null);

  const [ventaModal, setVentaModal] = useState<{
    integranteId: string;
    loteId: string;
    animalMode: 'single' | 'manual' | 'batch';
    selectedAnimalId: string;
    manualAnimalId: string;
    batchSelectedIds: string[];
    crearFichaSiNoExiste: boolean;
    modoAcumulacion: 'sumar' | 'reemplazar';
    cabezasVendidas: number;
    ingresoNetoVenta: number;
    fechaVenta: string;
    comprador: string;
    observaciones: string;
    marcarAnimalesVendidos: boolean;
  } | null>(null);

  const [animalModal, setAnimalModal] = useState<{
    isNew: boolean;
    originalId?: string;
    form: AnimalPropio;
  } | null>(null);

  const [confirmDelete, setConfirmDelete] = useState<{
    type: 'lote' | 'animal' | 'integrante';
    id: string;
    label: string;
  } | null>(null);

  const integranteMap = useMemo(
    () => new Map(integrantes.map((i) => [i.id, i])),
    [integrantes]
  );

  const lotePropioMap = useMemo(
    () => new Map(lotesPropios.map((l) => [l.id, l])),
    [lotesPropios]
  );

  const availableCategories = useMemo(() => {
    const set = new Set<string>(CATEGORIAS_GANADO);
    lotesPropios.forEach((l) => {
      if (l.categoria) set.add(l.categoria);
    });
    return Array.from(set);
  }, [lotesPropios]);

  const lotesDelIntegrante = useMemo(() => {
    return lotesPropios.filter(
      (l) =>
        selectedIntegranteId === 'ALL' ||
        l.integranteId === selectedIntegranteId
    );
  }, [lotesPropios, selectedIntegranteId]);

  const filteredLotes = useMemo(() => {
    return lotesPropios.filter((l) => {
      if (
        selectedIntegranteId !== 'ALL' &&
        l.integranteId !== selectedIntegranteId
      ) {
        return false;
      }
      if (filterLoteId !== 'ALL' && l.id !== filterLoteId) {
        return false;
      }
      if (filterCategoria !== 'ALL' && l.categoria !== filterCategoria) {
        return false;
      }
      if (searchQuery.trim() && subTab === 'lotes') {
        const q = searchQuery.toLowerCase();
        const integName =
          integranteMap.get(l.integranteId)?.nombre.toLowerCase() ?? '';
        return (
          l.id.toLowerCase().includes(q) ||
          l.proveedor.toLowerCase().includes(q) ||
          l.categoria.toLowerCase().includes(q) ||
          integName.includes(q)
        );
      }
      return true;
    });
  }, [
    lotesPropios,
    selectedIntegranteId,
    filterLoteId,
    filterCategoria,
    searchQuery,
    subTab,
    integranteMap,
  ]);

  const filteredAnimales = useMemo(() => {
    return animalesPropios.filter((a) => {
      if (
        selectedIntegranteId !== 'ALL' &&
        a.integranteId !== selectedIntegranteId
      ) {
        return false;
      }
      if (filterLoteId !== 'ALL' && a.loteId !== filterLoteId) {
        return false;
      }
      if (filterCategoria !== 'ALL') {
        const lote = lotePropioMap.get(a.loteId);
        if (lote?.categoria !== filterCategoria) return false;
      }
      if (filterEstado !== 'ALL' && a.estado !== filterEstado) {
        return false;
      }
      if (searchQuery.trim() && subTab === 'animales') {
        const q = searchQuery.toLowerCase();
        return (
          a.id.toLowerCase().includes(q) ||
          a.loteId.toLowerCase().includes(q) ||
          a.raza.toLowerCase().includes(q) ||
          (a.observaciones ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    animalesPropios,
    selectedIntegranteId,
    filterLoteId,
    filterCategoria,
    filterEstado,
    searchQuery,
    subTab,
    lotePropioMap,
  ]);

  const lotOptions = useMemo<LotOption[]>(() => {
    return lotesPropios.map((l) => ({
      id: l.id,
      ownerId: l.integranteId,
      ownerName: integranteMap.get(l.integranteId)?.nombre ?? l.integranteId,
      categoria: l.categoria,
      fechaIngreso: l.fechaCompra,
      cabezas: l.cabezas,
      pesoBaseKg: l.pesoTotalKg,
    }));
  }, [lotesPropios, integranteMap]);

  const linePesajesCount = useMemo(
    () => pesajes.filter((p) => p.linea === 'propio').length,
    [pesajes]
  );

  const lineSanidadCount = useMemo(
    () => sanidadGastos.filter((s) => s.linea === 'propio').length,
    [sanidadGastos]
  );

  const gastosPorLoteMap = useMemo(
    () => calcGastosPorLoteMap(sanidadGastos, 'propio'),
    [sanidadGastos]
  );

  // Resumen KPI calculado estrictamente sobre los integrantes seleccionados
  const kpis = useMemo(() => {
    const targetIntegrantes =
      selectedIntegranteId === 'ALL'
        ? integrantes
        : integrantes.filter((i) => i.id === selectedIntegranteId);
    const rows = calcResumenPorIntegrante(
      targetIntegrantes,
      lotesPropios,
      animalesPropios,
      sanidadGastos
    );
    return rows.reduce(
      (acc, r) => ({
        lotes: acc.lotes + r.lotes,
        cabezasActivas: acc.cabezasActivas + r.cabezasActivas,
        cabezasVendidas: acc.cabezasVendidas + r.cabezasVendidas,
        kilosIngreso: acc.kilosIngreso + r.kilosIngreso,
        costoPuesto: acc.costoPuesto + r.costoPuesto,
        gastosSanidad: acc.gastosSanidad + r.gastosSanidad,
        ingresoVenta: acc.ingresoVenta + r.ingresoVenta,
        utilidadNeta: acc.utilidadNeta + r.utilidadNeta,
      }),
      {
        lotes: 0,
        cabezasActivas: 0,
        cabezasVendidas: 0,
        kilosIngreso: 0,
        costoPuesto: 0,
        gastosSanidad: 0,
        ingresoVenta: 0,
        utilidadNeta: 0,
      }
    );
  }, [integrantes, lotesPropios, animalesPropios, sanidadGastos, selectedIntegranteId]);

  const hasActiveFilters =
    selectedIntegranteId !== 'ALL' ||
    filterLoteId !== 'ALL' ||
    filterCategoria !== 'ALL' ||
    filterEstado !== 'ALL' ||
    searchQuery.trim() !== '';

  const resetFilters = () => {
    setSelectedIntegranteId('ALL');
    setFilterLoteId('ALL');
    setFilterCategoria('ALL');
    setFilterEstado('ALL');
    setSearchQuery('');
  };

  const openNewIntegrante = () => {
    const nextId = generateNextIntegranteId(integrantes);
    setIntegranteModal({
      open: true,
      isNew: true,
      form: {
        id: nextId,
        nombre: '',
        tipoParentesco: 'Familiar',
        notas: '',
        creadoEn: new Date().toISOString().slice(0, 10),
      },
    });
  };

  const openEditIntegrante = (integ: Integrante) => {
    setIntegranteModal({
      open: true,
      isNew: false,
      form: { ...integ },
    });
  };

  const openNewLote = () => {
    const defaultInteg =
      selectedIntegranteId !== 'ALL'
        ? selectedIntegranteId
        : integrantes[0]?.id ?? 'INT-01';
    const nextId = generateNextLotePropioId(lotesPropios);
    setLoteModal({
      open: true,
      isNew: true,
      manualCosto: false,
      form: {
        id: nextId,
        integranteId: defaultInteg,
        fechaCompra: new Date().toISOString().slice(0, 10),
        proveedor: '',
        categoria: 'Novillos Levante',
        cabezas: 10,
        pesoTotalKg: 2200,
        precioKg: 8500,
        fleteComision: 0,
        costoTotalPuesto: calcCostoPuesto(2200, 8500, 0),
        cabezasVendidas: 0,
        ingresoNetoVenta: 0,
        observaciones: '',
      },
    });
  };

  const openEditLote = (lote: LotePropio) => {
    const autoCosto = calcCostoPuesto(
      lote.pesoTotalKg,
      lote.precioKg,
      lote.fleteComision
    );
    setLoteModal({
      open: true,
      isNew: false,
      manualCosto: autoCosto !== lote.costoTotalPuesto,
      form: { ...lote },
    });
  };

  const buildVentaDefaultsForLot = (targetLot: LotePropio) => {
    const lotAnimals = animalesPropios.filter((a) => a.loteId === targetLot.id);
    const available = lotAnimals.filter((a) => a.estado === 'En Hotel');
    const hasAvailable = available.length > 0;
    const disponibles = Math.max(0, targetLot.cabezas - targetLot.cabezasVendidas);
    const fullySold = disponibles === 0 && targetLot.cabezasVendidas > 0;

    return {
      integranteId: targetLot.integranteId,
      loteId: targetLot.id,
      animalMode: hasAvailable ? ('single' as const) : ('batch' as const),
      selectedAnimalId: hasAvailable ? available[0].id : '',
      manualAnimalId: '',
      batchSelectedIds: [] as string[],
      crearFichaSiNoExiste: true,
      modoAcumulacion: fullySold ? ('reemplazar' as const) : ('sumar' as const),
      cabezasVendidas: fullySold
        ? targetLot.cabezasVendidas
        : hasAvailable
        ? 1
        : disponibles,
      ingresoNetoVenta: fullySold ? targetLot.ingresoNetoVenta : 0,
      fechaVenta:
        (fullySold && targetLot.fechaVenta) ||
        new Date().toISOString().slice(0, 10),
      comprador: targetLot.comprador || '',
      observaciones: targetLot.observaciones || '',
      marcarAnimalesVendidos: true,
    };
  };

  const openVentaModal = (lote?: LotePropio) => {
    let targetLot = lote;
    if (!targetLot) {
      const preferredInteg =
        selectedIntegranteId !== 'ALL'
          ? selectedIntegranteId
          : integrantes[0]?.id;
      const lotsByInteg = preferredInteg
        ? lotesPropios.filter((l) => l.integranteId === preferredInteg)
        : lotesPropios;
      if (filterLoteId !== 'ALL') {
        targetLot = lotesPropios.find((l) => l.id === filterLoteId);
      }
      if (!targetLot) {
        targetLot = lotsByInteg[0] ?? lotesPropios[0];
      }
    }
    if (!targetLot) return;
    setVentaModal(buildVentaDefaultsForLot(targetLot));
  };

  const openNewAnimal = () => {
    const defaultInteg =
      selectedIntegranteId !== 'ALL'
        ? selectedIntegranteId
        : integrantes[0]?.id ?? 'INT-01';
    const lotesDelInteg = lotesPropios.filter(
      (l) => l.integranteId === defaultInteg
    );
    const defaultLote =
      filterLoteId !== 'ALL'
        ? filterLoteId
        : lotesDelInteg[0]?.id ?? lotesPropios[0]?.id ?? 'Lote-01';
    const prefix =
      defaultLote.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 5) ||
      'ARE';
    const existingCount = animalesPropios.filter(
      (a) => a.loteId === defaultLote
    ).length;
    const suggestedId = `${prefix}-${String(existingCount + 1).padStart(
      2,
      '0'
    )}`;

    setAnimalModal({
      isNew: true,
      form: {
        id: suggestedId,
        loteId: defaultLote,
        integranteId: defaultInteg,
        fechaIngreso: new Date().toISOString().slice(0, 10),
        raza: 'Cebú Comercial',
        sexo: 'Macho',
        pesoIngresoKg: 230,
        estado: 'En Hotel',
        observaciones: '',
      },
    });
  };

  const handleGenerateAnimalsForLot = (lote: LotePropio) => {
    const existing = animalesPropios.filter((a) => a.loteId === lote.id);
    const faltantes = Math.max(0, lote.cabezas - existing.length);
    if (faltantes <= 0) return;

    const existingWeight = existing.reduce((sum, a) => sum + a.pesoIngresoKg, 0);
    const remainingWeight = Math.max(0, lote.pesoTotalKg - existingWeight);
    const baseWeight = Math.floor(remainingWeight / faltantes);
    let remainder = Math.round(remainingWeight - baseWeight * faltantes);

    const shortCode = lote.id
      .replace(/[^A-Za-z0-9]/g, '')
      .slice(0, 6)
      .toUpperCase();
    const existingIds = new Set(animalesPropios.map((a) => a.id));
    const newAnimals: AnimalPropio[] = [];

    let seq = existing.length + 1;
    for (let i = 0; i < faltantes; i++) {
      let candidateId = `${shortCode}-${String(seq).padStart(2, '0')}`;
      while (existingIds.has(candidateId)) {
        seq++;
        candidateId = `${shortCode}-${String(seq).padStart(2, '0')}`;
      }
      existingIds.add(candidateId);
      const extra = remainder > 0 ? 1 : 0;
      if (remainder > 0) remainder--;

      newAnimals.push({
        id: candidateId,
        loteId: lote.id,
        integranteId: lote.integranteId,
        fechaIngreso: lote.fechaCompra,
        raza: 'Cebú Comercial',
        sexo: 'Macho',
        pesoIngresoKg: baseWeight + extra,
        estado:
          i <
          Math.max(
            0,
            lote.cabezasVendidas -
              existing.filter((a) => a.estado === 'Vendido').length
          )
            ? 'Vendido'
            : 'En Hotel',
        observaciones: `Ficha generada para ${lote.id} (${lote.proveedor})`,
      });
      seq++;
    }

    onBulkAddAnimals(newAnimals);
  };

  return (
    <div className="space-y-6">
      {/* Encabezado y regla estricta de negocio */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white border border-[#D4DFD7] rounded-lg p-5">
        <div>
          <h1 className="text-xl font-bold text-[#1B4332]">
            Línea 1 — Ganado Propio y de Familia
          </h1>
          <p className="text-sm text-[#3C5145] mt-1">
            Cada integrante opera con contabilidad 100% independiente. Esta línea nunca
            genera deuda al dueño, abonos de hotel ni reparto de kilos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openNewIntegrante}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md border border-[#1B4332] text-[#1B4332] hover:bg-[#D8F3DC] transition-colors whitespace-nowrap cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Nuevo Integrante</span>
          </button>

          <button
            type="button"
            onClick={openNewLote}
            disabled={integrantes.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#40916C] hover:bg-[#2D6A4F] disabled:opacity-50 text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Registrar Lote Propio</span>
          </button>
        </div>
      </div>

      {/* Selector de Integrantes */}
      <div className="bg-white border border-[#D4DFD7] rounded-lg p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSelectedIntegranteId('ALL');
                setFilterLoteId('ALL');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                selectedIntegranteId === 'ALL'
                  ? 'bg-[#1B4332] text-white'
                  : 'bg-[#F2F6F3] text-[#2D4236] hover:bg-[#D8F3DC]'
              }`}
            >
              Todos los integrantes ({integrantes.length})
            </button>

            {integrantes.map((integ) => {
              const active = selectedIntegranteId === integ.id;
              return (
                <button
                  key={integ.id}
                  type="button"
                  onClick={() => {
                    setSelectedIntegranteId(integ.id);
                    setFilterLoteId('ALL');
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#1B4332] text-white'
                      : 'bg-[#F2F6F3] text-[#2D4236] hover:bg-[#D8F3DC]'
                  }`}
                >
                  <span className="font-mono mr-1.5">{integ.id}</span>
                  <span>{integ.nombre}</span>
                </button>
              );
            })}
          </div>

          {selectedIntegranteId !== 'ALL' &&
            integranteMap.get(selectedIntegranteId) && (
              <div className="flex items-center gap-2 text-xs text-[#3C5145]">
                <span>
                  Tipo:{' '}
                  <strong className="text-[#1B4332]">
                    {integranteMap.get(selectedIntegranteId)?.tipoParentesco}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    openEditIntegrante(integranteMap.get(selectedIntegranteId)!)
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#CBD7CE] hover:bg-[#EDF7EF] text-[#1B4332] font-medium cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Editar</span>
                </button>
                {integrantes.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      const integ = integranteMap.get(selectedIntegranteId)!;
                      setConfirmDelete({
                        type: 'integrante',
                        id: integ.id,
                        label: `${integ.id} — ${integ.nombre}`,
                      });
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-red-200 hover:bg-red-50 text-red-700 font-medium cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Eliminar</span>
                  </button>
                )}
              </div>
            )}
        </div>
      </div>

      {/* KPIs de Ganado Propio / Familia */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-[#D4DFD7] rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-[#E4EBE6]">
        <div className="p-4">
          <p className="text-xs font-medium text-[#52665A]">
            Inventario Activo y Lotes
          </p>
          <p className="text-2xl font-bold text-[#1B4332] mt-1 tabular-nums">
            {kpis.cabezasActivas} cab.
          </p>
          <p className="text-xs text-[#52665A] mt-1 tabular-nums">
            {kpis.lotes} lotes · {kpis.cabezasVendidas} vendidas
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs font-medium text-[#52665A]">Kilos de Ingreso</p>
          <p className="text-2xl font-bold text-[#1B4332] mt-1 tabular-nums">
            {formatKg(kpis.kilosIngreso)}
          </p>
          <p className="text-xs text-[#52665A] mt-1 tabular-nums">
            Promedio:{' '}
            {kpis.cabezasActivas + kpis.cabezasVendidas > 0
              ? formatKg(
                  kpis.kilosIngreso / (kpis.cabezasActivas + kpis.cabezasVendidas)
                )
              : '0 kg'}
            /cab
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs font-medium text-[#52665A]">Costo Total Puesto</p>
          <p className="text-2xl font-bold text-[#1B4332] mt-1 tabular-nums">
            {formatCurrency(kpis.costoPuesto)}
          </p>
          <p className="text-xs text-[#52665A] mt-1 tabular-nums">
            {kpis.gastosSanidad > 0
              ? `Gastos y sanidad vinculados: ${formatCurrency(kpis.gastosSanidad)}`
              : 'Compra + fletes/comisiones (sin deuda hotel)'}
          </p>
        </div>

        <div className="p-4 bg-[#F7FBF8]">
          <p className="text-xs font-medium text-[#52665A]">
            Ingreso Venta / Utilidad Neta
          </p>
          <p
            className={`text-2xl font-bold mt-1 tabular-nums ${
              kpis.utilidadNeta >= 0 ? 'text-[#1B4332]' : 'text-red-700'
            }`}
          >
            {formatCurrency(kpis.utilidadNeta)}
          </p>
          <p className="text-xs text-[#52665A] mt-1 tabular-nums">
            Ingreso neto: {formatCurrency(kpis.ingresoVenta)}
            {kpis.gastosSanidad > 0 && kpis.ingresoVenta > 0
              ? ` · Tras gastos: ${formatCurrency(
                  kpis.utilidadNeta - kpis.gastosSanidad
                )}`
              : ''}
          </p>
        </div>
      </div>

      {/* Sub-pestañas y barra de filtros rápidos */}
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
                <span>Lotes y Ventas ({filteredLotes.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setSubTab('animales')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                  subTab === 'animales'
                    ? 'bg-white text-[#1B4332] shadow-xs'
                    : 'text-[#3C5145] hover:text-[#1B4332]'
                }`}
              >
                <Tag className="w-3.5 h-3.5" />
                <span>Inventario Individual ({filteredAnimales.length})</span>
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
              </button>
            </div>

            {(subTab === 'lotes' || subTab === 'animales') && (
              <div className="flex flex-wrap items-center gap-2">
                {subTab === 'lotes' && (
                  <button
                    type="button"
                    onClick={() => openVentaModal()}
                    disabled={lotesPropios.length === 0}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#40916C] hover:bg-[#2D6A4F] disabled:opacity-50 text-white cursor-pointer whitespace-nowrap"
                  >
                    <DollarSign className="w-3.5 h-3.5" />
                    <span>Registrar Venta</span>
                  </button>
                )}

                {subTab === 'animales' && (
                  <button
                    type="button"
                    onClick={openNewAnimal}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#40916C] hover:bg-[#2D6A4F] text-white cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Registrar Animal</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    onExportCsv(subTab === 'lotes' ? 'propio' : 'animales')
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md border border-[#CBD7CE] bg-white hover:bg-[#EDF7EF] text-[#1B4332] cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-[#40916C]" />
                  <span>Exportar CSV</span>
                </button>
              </div>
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
                    ? 'Buscar lote, proveedor...'
                    : subTab === 'animales'
                    ? 'Buscar arete, raza, notas...'
                    : subTab === 'pesajes'
                    ? 'Buscar pesaje, lote, arete...'
                    : 'Buscar producto, lote, detalle...'
                }
                className="pl-8 pr-3 py-1.5 text-xs border border-[#CBD7CE] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#40916C] w-52"
              />
            </div>

            <select
              value={selectedIntegranteId}
              onChange={(e) => {
                setSelectedIntegranteId(e.target.value);
                setFilterLoteId('ALL');
              }}
              aria-label="Filtrar por integrante"
              className="px-2.5 py-1.5 text-xs border border-[#CBD7CE] rounded-md bg-white text-[#1B4332]"
            >
              <option value="ALL">Integrante: Todos</option>
              {integrantes.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.id} — {i.nombre}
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
              {lotesDelIntegrante.map((l) => (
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

            {subTab === 'animales' && (
              <select
                value={filterEstado}
                onChange={(e) =>
                  setFilterEstado(e.target.value as 'ALL' | EstadoAnimal)
                }
                aria-label="Filtrar por estado"
                className="px-2.5 py-1.5 text-xs border border-[#CBD7CE] rounded-md bg-white text-[#1B4332]"
              >
                <option value="ALL">Estado: Todos</option>
                <option value="En Hotel">En Hotel</option>
                <option value="Vendido">Vendido</option>
                <option value="Baja">Baja</option>
              </select>
            )}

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

        {/* Vista Lotes y Ventas */}
        {subTab === 'lotes' && (
          <div className="overflow-x-auto">
            {filteredLotes.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm font-medium text-[#2D4236]">
                  No hay lotes registrados para este criterio.
                </p>
                <button
                  type="button"
                  onClick={openNewLote}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#40916C] text-white hover:bg-[#2D6A4F] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Registrar primer lote</span>
                </button>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#EDF7EF] text-[#1B4332] border-b border-[#D4DFD7]">
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Lote</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                      Integrante
                    </th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                      Fecha Compra
                    </th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                      Proveedor
                    </th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                      Categoría
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                      Cab.
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                      Peso Total
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                      Precio/kg
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                      Flete/Com.
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                      Costo Puesto
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                      Gastos / Sanidad
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                      Vendidas
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                      Ingreso Venta
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                      Utilidad Neta
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8EFEA]">
                  {filteredLotes.map((lote) => {
                    const integ = integranteMap.get(lote.integranteId);
                    const vendio = hasLotePropioVenta(lote);
                    const utilidad = calcUtilidadLotePropio(lote);
                    const gastosLote = gastosPorLoteMap.get(lote.id) ?? 0;
                    const animalCount = animalesPropios.filter(
                      (a) => a.loteId === lote.id
                    ).length;

                    return (
                      <tr
                        key={lote.id}
                        className="hover:bg-[#F7FAF8] transition-colors"
                      >
                        <td className="py-2.5 px-3 font-mono font-semibold text-[#1B4332] whitespace-nowrap">
                          <div>{lote.id}</div>
                          <div className="text-[11px] font-sans font-normal text-[#52665A]">
                            {animalCount}/{lote.cabezas} fichas
                          </div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-medium text-[#111C16]">
                            {integ?.nombre ?? lote.integranteId}
                          </div>
                          <div className="text-[11px] text-[#52665A] font-mono">
                            {lote.integranteId} · {integ?.tipoParentesco ?? 'Propio'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 tabular-nums text-[#3C5145] whitespace-nowrap">
                          {lote.fechaCompra}
                        </td>
                        <td className="py-2.5 px-3 text-[#111C16] whitespace-nowrap">
                          {lote.proveedor}
                        </td>
                        <td className="py-2.5 px-3 text-[#3C5145] whitespace-nowrap">
                          {lote.categoria}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium">
                          {lote.cabezas}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {formatKg(lote.pesoTotalKg)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {formatCurrency(lote.precioKg)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {formatCurrency(lote.fleteComision)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#1B4332]">
                          {formatCurrency(lote.costoTotalPuesto)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#3C5145]">
                          {formatCurrency(gastosLote)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {lote.cabezasVendidas}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {vendio ? formatCurrency(lote.ingresoNetoVenta) : '—'}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                            !vendio
                              ? 'text-[#6B7D72]'
                              : utilidad >= 0
                              ? 'text-[#1B4332]'
                              : 'text-red-700'
                          }`}
                        >
                          {vendio ? (
                            <div>
                              <div>{formatCurrency(utilidad)}</div>
                              {gastosLote > 0 && (
                                <div className="text-[11px] font-normal text-[#52665A]">
                                  Tras gastos:{' '}
                                  {formatCurrency(utilidad - gastosLote)}
                                </div>
                              )}
                            </div>
                          ) : (
                            'Sin venta'
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openVentaModal(lote)}
                              title="Registrar o editar venta del lote"
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded bg-[#D8F3DC] hover:bg-[#B7E4C7] text-[#1B4332] cursor-pointer"
                            >
                              <DollarSign className="w-3 h-3" />
                              <span>Venta</span>
                            </button>

                            {animalCount < lote.cabezas && (
                              <button
                                type="button"
                                onClick={() => handleGenerateAnimalsForLot(lote)}
                                title={`Generar ${
                                  lote.cabezas - animalCount
                                } fichas individuales faltantes`}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-[#B7E4C7] bg-[#EDF7EF] hover:bg-[#D8F3DC] text-[#1B4332] cursor-pointer"
                              >
                                <Wand2 className="w-3 h-3" />
                                <span>Fichas</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => openEditLote(lote)}
                              title="Editar lote"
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
                                  label: `${lote.id} (${lote.cabezas} cab. — ${lote.proveedor})`,
                                })
                              }
                              title="Eliminar lote"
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
            )}
          </div>
        )}

        {/* Vista Inventario Individual de Animales */}
        {subTab === 'animales' && (
          <div className="overflow-x-auto">
            {filteredAnimales.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm font-medium text-[#2D4236]">
                  No hay animales individuales registrados con los filtros actuales.
                </p>
                <button
                  type="button"
                  onClick={openNewAnimal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#40916C] text-white hover:bg-[#2D6A4F] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Registrar animal individual</span>
                </button>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#EDF7EF] text-[#1B4332] border-b border-[#D4DFD7]">
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                      ID / Arete
                    </th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Lote</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                      Integrante
                    </th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                      Fecha Ingreso
                    </th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Raza</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Sexo</th>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                      Peso Ingreso
                    </th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                      Estado
                    </th>
                    <th className="py-2.5 px-3 font-semibold">Observaciones</th>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8EFEA]">
                  {filteredAnimales.map((animal) => {
                    const integ = integranteMap.get(animal.integranteId);
                    return (
                      <tr
                        key={animal.id}
                        className="hover:bg-[#F7FAF8] transition-colors"
                      >
                        <td className="py-2 px-3 font-mono font-semibold text-[#1B4332] whitespace-nowrap">
                          {animal.id}
                        </td>
                        <td className="py-2 px-3 font-mono text-[#3C5145] whitespace-nowrap">
                          {animal.loteId}
                        </td>
                        <td className="py-2 px-3 text-[#111C16] whitespace-nowrap">
                          {integ?.nombre ?? animal.integranteId}
                        </td>
                        <td className="py-2 px-3 tabular-nums text-[#3C5145] whitespace-nowrap">
                          {animal.fechaIngreso}
                        </td>
                        <td className="py-2 px-3 text-[#111C16] whitespace-nowrap">
                          {animal.raza}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          <select
                            value={animal.sexo}
                            onChange={(e) =>
                              onUpdateAnimalSexo(
                                animal.id,
                                e.target.value as SexoAnimal
                              )
                            }
                            aria-label={`Sexo del animal ${animal.id}`}
                            className="px-2 py-1 text-xs border border-[#CBD7CE] rounded bg-white text-[#111C16] cursor-pointer"
                          >
                            <option value="Macho">Macho</option>
                            <option value="Hembra">Hembra</option>
                            <option value="Mixto">Mixto</option>
                          </select>
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-medium">
                          {formatKg(animal.pesoIngresoKg)}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          <select
                            value={animal.estado}
                            onChange={(e) =>
                              onUpdateAnimalEstado(
                                animal.id,
                                e.target.value as EstadoAnimal
                              )
                            }
                            aria-label={`Estado del animal ${animal.id}`}
                            className={`px-2 py-1 text-xs font-medium rounded border cursor-pointer ${
                              animal.estado === 'En Hotel'
                                ? 'bg-[#EDF7EF] border-[#B7E4C7] text-[#1B4332]'
                                : animal.estado === 'Vendido'
                                ? 'bg-slate-100 border-slate-300 text-slate-800'
                                : 'bg-red-50 border-red-200 text-red-800'
                            }`}
                          >
                            <option value="En Hotel">En Hotel</option>
                            <option value="Vendido">Vendido</option>
                            <option value="Baja">Baja</option>
                          </select>
                        </td>
                        <td className="py-2 px-3 text-[#52665A] max-w-xs truncate">
                          {animal.observaciones || '—'}
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                setAnimalModal({
                                  isNew: false,
                                  originalId: animal.id,
                                  form: { ...animal },
                                })
                              }
                              className="p-1.5 rounded text-[#3C5145] hover:bg-[#EDF7EF] hover:text-[#1B4332] cursor-pointer"
                              aria-label={`Editar animal ${animal.id}`}
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDelete({
                                  type: 'animal',
                                  id: animal.id,
                                  label: `Arete ${animal.id} (${animal.loteId})`,
                                })
                              }
                              className="p-1.5 rounded text-[#6B7D72] hover:bg-red-50 hover:text-red-700 cursor-pointer"
                              aria-label={`Eliminar animal ${animal.id}`}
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
            )}
          </div>
        )}

        {/* Vista Control de Pesajes (Línea 1) */}
        {subTab === 'pesajes' && (
          <PesajesSection
            linea="propio"
            lots={lotOptions}
            animales={animalesPropios}
            allPesajes={pesajes}
            filterOwnerId={selectedIntegranteId}
            filterLoteId={filterLoteId}
            filterCategoria={filterCategoria}
            searchQuery={searchQuery}
            onSavePesaje={onSavePesaje}
            onDeletePesaje={onDeletePesaje}
            onExportCsv={() => onExportCsv('pesajes')}
          />
        )}

        {/* Vista Sanidad y Gastos por Lote (Línea 1) */}
        {subTab === 'sanidad' && (
          <SanidadSection
            linea="propio"
            lots={lotOptions}
            animales={animalesPropios}
            allSanidadGastos={sanidadGastos}
            filterOwnerId={selectedIntegranteId}
            filterLoteId={filterLoteId}
            filterCategoria={filterCategoria}
            searchQuery={searchQuery}
            onSaveSanidad={onSaveSanidad}
            onDeleteSanidad={onDeleteSanidad}
            onExportCsv={() => onExportCsv('sanidad')}
          />
        )}
      </div>

      {/* Modal Integrante */}
      {integranteModal?.open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white rounded-lg border border-[#D4DFD7] shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#1B4332] text-white">
              <h2 className="text-sm font-semibold">
                {integranteModal.isNew
                  ? `Nuevo Integrante (${integranteModal.form.id})`
                  : `Editar Integrante (${integranteModal.form.id})`}
              </h2>
              <button
                type="button"
                onClick={() => setIntegranteModal(null)}
                className="p-1 rounded text-[#D8F3DC] hover:bg-[#265A43] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!integranteModal.form.nombre.trim()) return;
                onSaveIntegrante(
                  {
                    ...integranteModal.form,
                    nombre: integranteModal.form.nombre.trim(),
                    tipoParentesco:
                      integranteModal.form.tipoParentesco.trim() || 'Propio',
                  },
                  integranteModal.isNew
                );
                setSelectedIntegranteId(integranteModal.form.id);
                setIntegranteModal(null);
              }}
              className="p-5 space-y-4 text-sm"
            >
              <div>
                <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                  ID Automático
                </label>
                <input
                  type="text"
                  value={integranteModal.form.id}
                  disabled
                  className="w-full px-3 py-2 text-sm font-mono bg-[#F2F6F3] border border-[#D4DFD7] rounded-md text-[#3C5145]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                  Nombre completo *
                </label>
                <input
                  type="text"
                  required
                  value={integranteModal.form.nombre}
                  onChange={(e) =>
                    setIntegranteModal({
                      ...integranteModal,
                      form: { ...integranteModal.form, nombre: e.target.value },
                    })
                  }
                  placeholder="Ej. María Camila Velasco"
                  className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md focus:outline-none focus:ring-2 focus:ring-[#40916C]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                  Tipo / Parentesco
                </label>
                <select
                  value={integranteModal.form.tipoParentesco}
                  onChange={(e) =>
                    setIntegranteModal({
                      ...integranteModal,
                      form: {
                        ...integranteModal.form,
                        tipoParentesco: e.target.value,
                      },
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#40916C]"
                >
                  <option value="Propio">Propio</option>
                  <option value="Familiar">Familiar</option>
                  <option value="Cónyuge">Cónyuge</option>
                  <option value="Hijo / Hija">Hijo / Hija</option>
                  <option value="Padre / Madre">Padre / Madre</option>
                  <option value="Hermano / Hermana">Hermano / Hermana</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                  Notas (opcional)
                </label>
                <input
                  type="text"
                  value={integranteModal.form.notas ?? ''}
                  onChange={(e) =>
                    setIntegranteModal({
                      ...integranteModal,
                      form: { ...integranteModal.form, notas: e.target.value },
                    })
                  }
                  placeholder="Observaciones de la cuenta independiente"
                  className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md focus:outline-none focus:ring-2 focus:ring-[#40916C]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#E4EBE6]">
                <button
                  type="button"
                  onClick={() => setIntegranteModal(null)}
                  className="px-4 py-2 text-xs font-medium rounded-md border border-[#CBD7CE] text-[#3C5145] hover:bg-[#F4F7F5] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold rounded-md bg-[#40916C] hover:bg-[#2D6A4F] text-white cursor-pointer"
                >
                  Guardar Integrante
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Lote Propio con desplegable de Categoría */}
      {loteModal?.open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl bg-white rounded-lg border border-[#D4DFD7] shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#1B4332] text-white">
              <h2 className="text-sm font-semibold">
                {loteModal.isNew
                  ? 'Registrar Nuevo Lote Propio'
                  : `Editar Lote ${loteModal.form.id}`}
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
                if (!loteModal.form.id.trim()) return;
                onSaveLote(
                  {
                    ...loteModal.form,
                    categoria:
                      loteModal.form.categoria.trim() || 'Novillos Levante',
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
                    Código de Lote *
                  </label>
                  <input
                    type="text"
                    required
                    value={loteModal.form.id}
                    disabled={!loteModal.isNew}
                    onChange={(e) =>
                      setLoteModal({
                        ...loteModal,
                        form: { ...loteModal.form, id: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD7CE] rounded-md disabled:bg-[#F2F6F3]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Integrante Propietario *
                  </label>
                  <select
                    value={loteModal.form.integranteId}
                    onChange={(e) =>
                      setLoteModal({
                        ...loteModal,
                        form: {
                          ...loteModal.form,
                          integranteId: e.target.value,
                        },
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white"
                  >
                    {integrantes.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.id} — {i.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Fecha de Compra *
                  </label>
                  <input
                    type="date"
                    required
                    value={loteModal.form.fechaCompra}
                    onChange={(e) =>
                      setLoteModal({
                        ...loteModal,
                        form: { ...loteModal.form, fechaCompra: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Proveedor *
                  </label>
                  <input
                    type="text"
                    required
                    value={loteModal.form.proveedor}
                    onChange={(e) =>
                      setLoteModal({
                        ...loteModal,
                        form: { ...loteModal.form, proveedor: e.target.value },
                      })
                    }
                    placeholder="Ej. Gerardo Arisa"
                    className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="lote-propio-categoria"
                    className="block text-xs font-semibold text-[#1B4332] mb-1"
                  >
                    Categoría / Tipo de Ganado *
                  </label>
                  <CategorySelect
                    id="lote-propio-categoria"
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
                    Peso Total (kg) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.1"
                    required
                    value={loteModal.form.pesoTotalKg}
                    onChange={(e) => {
                      const peso = Math.max(0, Number(e.target.value) || 0);
                      setLoteModal((prev) => {
                        if (!prev) return null;
                        const nextForm = { ...prev.form, pesoTotalKg: peso };
                        if (!prev.manualCosto) {
                          nextForm.costoTotalPuesto = calcCostoPuesto(
                            peso,
                            nextForm.precioKg,
                            nextForm.fleteComision
                          );
                        }
                        return { ...prev, form: nextForm };
                      });
                    }}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD7CE] rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Precio / kg ($) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={loteModal.form.precioKg}
                    onChange={(e) => {
                      const precio = Math.max(0, Number(e.target.value) || 0);
                      setLoteModal((prev) => {
                        if (!prev) return null;
                        const nextForm = { ...prev.form, precioKg: precio };
                        if (!prev.manualCosto) {
                          nextForm.costoTotalPuesto = calcCostoPuesto(
                            nextForm.pesoTotalKg,
                            precio,
                            nextForm.fleteComision
                          );
                        }
                        return { ...prev, form: nextForm };
                      });
                    }}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD7CE] rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Flete / Comisión ($)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={loteModal.form.fleteComision}
                    onChange={(e) => {
                      const flete = Math.max(0, Number(e.target.value) || 0);
                      setLoteModal((prev) => {
                        if (!prev) return null;
                        const nextForm = { ...prev.form, fleteComision: flete };
                        if (!prev.manualCosto) {
                          nextForm.costoTotalPuesto = calcCostoPuesto(
                            nextForm.pesoTotalKg,
                            nextForm.precioKg,
                            flete
                          );
                        }
                        return { ...prev, form: nextForm };
                      });
                    }}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD7CE] rounded-md"
                  />
                </div>

                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-[#1B4332]">
                      Costo Total Puesto ($)
                    </label>
                    <label className="inline-flex items-center gap-1 text-[11px] text-[#52665A] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={loteModal.manualCosto}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setLoteModal((prev) => {
                            if (!prev) return null;
                            return {
                              ...prev,
                              manualCosto: checked,
                              form: {
                                ...prev.form,
                                costoTotalPuesto: checked
                                  ? prev.form.costoTotalPuesto
                                  : calcCostoPuesto(
                                      prev.form.pesoTotalKg,
                                      prev.form.precioKg,
                                      prev.form.fleteComision
                                    ),
                              },
                            };
                          });
                        }}
                      />
                      <span>Editar manual</span>
                    </label>
                  </div>
                  <input
                    type="number"
                    min={0}
                    disabled={!loteModal.manualCosto}
                    value={loteModal.form.costoTotalPuesto}
                    onChange={(e) =>
                      setLoteModal({
                        ...loteModal,
                        form: {
                          ...loteModal.form,
                          costoTotalPuesto: Math.max(
                            0,
                            Number(e.target.value) || 0
                          ),
                        },
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono font-semibold border border-[#CBD7CE] rounded-md disabled:bg-[#EDF7EF] disabled:text-[#1B4332]"
                  />
                </div>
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
                      form: { ...loteModal.form, observaciones: e.target.value },
                    })
                  }
                  placeholder="Notas del lote"
                  className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md"
                />
              </div>

              <div className="p-3 rounded-md bg-[#EDF7EF] border border-[#B7E4C7] text-xs text-[#1B4332] space-y-1 tabular-nums">
                <div className="flex items-center justify-between">
                  <span>Fórmula: (Peso × Precio/kg) + Flete/Comisión</span>
                  <strong className="font-mono text-sm">
                    {formatCurrency(loteModal.form.costoTotalPuesto)}
                  </strong>
                </div>
                {(gastosPorLoteMap.get(loteModal.form.id) ?? 0) > 0 && (
                  <div className="flex items-center justify-between text-[11px] text-[#3C5145]">
                    <span>Gastos y sanidad vinculados a este lote:</span>
                    <strong className="font-mono">
                      {formatCurrency(gastosPorLoteMap.get(loteModal.form.id) ?? 0)}
                    </strong>
                  </div>
                )}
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
                  Guardar Lote
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Registrar Venta Lote Propio con desplegables dinámicos (Persona -> Lote -> ID/Arete) */}
      {ventaModal && (() => {
        const lotsForSelectedInteg = lotesPropios.filter(
          (l) => l.integranteId === ventaModal.integranteId
        );
        const currentLot =
          lotsForSelectedInteg.find((l) => l.id === ventaModal.loteId) ??
          lotsForSelectedInteg[0] ??
          lotesPropios[0];

        if (!currentLot) return null;

        const lotAnimals = animalesPropios.filter(
          (a) => a.loteId === currentLot.id
        );
        const enHotelAnimals = lotAnimals.filter(
          (a) => a.estado === 'En Hotel'
        );
        const soldOrBajaAnimals = lotAnimals.filter(
          (a) => a.estado !== 'En Hotel'
        );

        const selectAnimalValue =
          ventaModal.animalMode === 'batch'
            ? '__BATCH__'
            : ventaModal.animalMode === 'manual'
            ? '__MANUAL__'
            : ventaModal.selectedAnimalId || '__BATCH__';

        const matchedSingleAnimal =
          ventaModal.animalMode === 'single'
            ? lotAnimals.find((a) => a.id === ventaModal.selectedAnimalId)
            : ventaModal.animalMode === 'manual' && ventaModal.manualAnimalId.trim()
            ? lotAnimals.find(
                (a) =>
                  a.id.toLowerCase() ===
                  ventaModal.manualAnimalId.trim().toLowerCase()
              )
            : undefined;

        const projectedCabezas =
          ventaModal.modoAcumulacion === 'sumar'
            ? Math.min(
                currentLot.cabezas,
                currentLot.cabezasVendidas + ventaModal.cabezasVendidas
              )
            : Math.min(currentLot.cabezas, ventaModal.cabezasVendidas);

        const projectedIngreso =
          ventaModal.modoAcumulacion === 'sumar'
            ? currentLot.ingresoNetoVenta + ventaModal.ingresoNetoVenta
            : ventaModal.ingresoNetoVenta;

        const projectedUtilidad = projectedIngreso - currentLot.costoTotalPuesto;
        const disponiblesLote = Math.max(
          0,
          currentLot.cabezas - currentLot.cabezasVendidas
        );

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-lg bg-white rounded-lg border border-[#D4DFD7] shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
              <div className="flex items-center justify-between px-5 py-3.5 bg-[#1B4332] text-white shrink-0">
                <h2 className="text-sm font-semibold">
                  Registrar Venta — {currentLot.id}
                </h2>
                <button
                  type="button"
                  onClick={() => setVentaModal(null)}
                  className="p-1 rounded text-[#D8F3DC] hover:bg-[#265A43] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const selectedIds: string[] = [];
                  if (
                    ventaModal.animalMode === 'single' &&
                    ventaModal.selectedAnimalId.trim()
                  ) {
                    selectedIds.push(ventaModal.selectedAnimalId.trim());
                  } else if (
                    ventaModal.animalMode === 'manual' &&
                    ventaModal.manualAnimalId.trim()
                  ) {
                    selectedIds.push(ventaModal.manualAnimalId.trim());
                  } else if (
                    ventaModal.animalMode === 'batch' &&
                    ventaModal.batchSelectedIds.length > 0
                  ) {
                    selectedIds.push(...ventaModal.batchSelectedIds);
                  }

                  onRegisterVenta({
                    loteId: currentLot.id,
                    modoAcumulacion: ventaModal.modoAcumulacion,
                    cabezasVendidas: Math.max(0, ventaModal.cabezasVendidas),
                    ingresoNetoVenta: Math.max(0, ventaModal.ingresoNetoVenta),
                    fechaVenta: ventaModal.fechaVenta || undefined,
                    comprador: ventaModal.comprador.trim() || undefined,
                    observaciones: ventaModal.observaciones.trim() || undefined,
                    selectedAnimalIds: selectedIds,
                    autoMarcarCantidad:
                      ventaModal.animalMode === 'batch' &&
                      ventaModal.marcarAnimalesVendidos,
                    crearFichaSiNoExiste:
                      ventaModal.animalMode === 'manual' &&
                      ventaModal.crearFichaSiNoExiste,
                  });
                  setVentaModal(null);
                }}
                className="p-5 space-y-4 text-sm overflow-y-auto"
              >
                {/* Selector de Persona / Integrante */}
                <div>
                  <label
                    htmlFor="venta-integrante-select"
                    className="block text-xs font-semibold text-[#1B4332] mb-1"
                  >
                    Persona / Integrante Registrado *
                  </label>
                  <select
                    id="venta-integrante-select"
                    value={ventaModal.integranteId}
                    onChange={(e) => {
                      const nextIntegId = e.target.value;
                      const nextLots = lotesPropios.filter(
                        (l) => l.integranteId === nextIntegId
                      );
                      const nextLot = nextLots[0];
                      if (nextLot) {
                        const defaults = buildVentaDefaultsForLot(nextLot);
                        setVentaModal({
                          ...ventaModal,
                          ...defaults,
                          fechaVenta: ventaModal.fechaVenta,
                          ingresoNetoVenta: ventaModal.ingresoNetoVenta,
                        });
                      } else {
                        setVentaModal({
                          ...ventaModal,
                          integranteId: nextIntegId,
                          loteId: '',
                          selectedAnimalId: '',
                          batchSelectedIds: [],
                        });
                      }
                    }}
                    className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#40916C]"
                  >
                    {integrantes.map((integ) => {
                      const countLots = lotesPropios.filter(
                        (l) => l.integranteId === integ.id
                      ).length;
                      return (
                        <option
                          key={integ.id}
                          value={integ.id}
                          disabled={countLots === 0}
                        >
                          {integ.id} — {integ.nombre} ({countLots}{' '}
                          {countLots === 1 ? 'lote' : 'lotes'})
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Dos casillas dinámicas desplegables: Lote de la persona + ID / Arete */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="venta-lote-select"
                      className="block text-xs font-semibold text-[#1B4332] mb-1"
                    >
                      1. Lote de la persona *
                    </label>
                    <select
                      id="venta-lote-select"
                      value={currentLot.id}
                      onChange={(e) => {
                        const chosenLot = lotsForSelectedInteg.find(
                          (l) => l.id === e.target.value
                        );
                        if (!chosenLot) return;
                        const defaults = buildVentaDefaultsForLot(chosenLot);
                        setVentaModal({
                          ...ventaModal,
                          ...defaults,
                          fechaVenta: ventaModal.fechaVenta,
                          ingresoNetoVenta: ventaModal.ingresoNetoVenta,
                        });
                      }}
                      className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#40916C]"
                    >
                      {lotsForSelectedInteg.map((l) => {
                        const disp = Math.max(0, l.cabezas - l.cabezasVendidas);
                        return (
                          <option key={l.id} value={l.id}>
                            {l.id} · {l.categoria} ({disp}/{l.cabezas} disp.)
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="venta-animal-select"
                      className="block text-xs font-semibold text-[#1B4332] mb-1"
                    >
                      2. ID / Arete del animal *
                    </label>
                    <select
                      id="venta-animal-select"
                      value={selectAnimalValue}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '__BATCH__') {
                          setVentaModal({
                            ...ventaModal,
                            animalMode: 'batch',
                            selectedAnimalId: '',
                            manualAnimalId: '',
                            cabezasVendidas: Math.max(
                              1,
                              currentLot.cabezas - currentLot.cabezasVendidas
                            ),
                          });
                        } else if (val === '__MANUAL__') {
                          setVentaModal({
                            ...ventaModal,
                            animalMode: 'manual',
                            selectedAnimalId: '',
                            batchSelectedIds: [],
                            cabezasVendidas: 1,
                            modoAcumulacion: 'sumar',
                          });
                        } else {
                          setVentaModal({
                            ...ventaModal,
                            animalMode: 'single',
                            selectedAnimalId: val,
                            manualAnimalId: '',
                            batchSelectedIds: [],
                            cabezasVendidas: 1,
                            modoAcumulacion: 'sumar',
                          });
                        }
                      }}
                      className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#40916C]"
                    >
                      {enHotelAnimals.length > 0 && (
                        <optgroup
                          label={`Disponibles En Hotel (${enHotelAnimals.length})`}
                        >
                          {enHotelAnimals.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.id} · {a.raza} · {a.pesoIngresoKg} kg
                            </option>
                          ))}
                        </optgroup>
                      )}
                      <optgroup label="Otras opciones de venta">
                        <option value="__MANUAL__">
                          Escribir ID / Arete manualmente...
                        </option>
                        <option value="__BATCH__">
                          Todo el lote / Varios por cantidad
                        </option>
                      </optgroup>
                      {soldOrBajaAnimals.length > 0 && (
                        <optgroup
                          label={`Ya vendidos / Baja (${soldOrBajaAnimals.length})`}
                        >
                          {soldOrBajaAnimals.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.id} · {a.raza} [{a.estado}]
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </div>
                </div>

                {/* Campo libre cuando elige escribir ID / Arete manualmente */}
                {ventaModal.animalMode === 'manual' && (
                  <div className="p-3 rounded-md bg-[#F7FBF8] border border-[#B7E4C7] space-y-2">
                    <label
                      htmlFor="venta-manual-arete"
                      className="block text-xs font-semibold text-[#1B4332]"
                    >
                      Escribe el ID o Arete del animal vendido *
                    </label>
                    <input
                      id="venta-manual-arete"
                      type="text"
                      required
                      list="venta-aretes-sugeridos"
                      value={ventaModal.manualAnimalId}
                      onChange={(e) =>
                        setVentaModal({
                          ...ventaModal,
                          manualAnimalId: e.target.value,
                        })
                      }
                      placeholder={`Ej: ${currentLot.id.replace(/[^A-Za-z0-9]/g, '').slice(0, 4)}-01`}
                      className="w-full px-3 py-2 text-sm font-mono border border-[#40916C] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#40916C]"
                    />
                    <datalist id="venta-aretes-sugeridos">
                      {lotAnimals.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.raza} ({a.estado})
                        </option>
                      ))}
                    </datalist>
                    {!matchedSingleAnimal &&
                      ventaModal.manualAnimalId.trim() !== '' && (
                        <label className="flex items-center gap-2 text-xs text-[#3C5145] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={ventaModal.crearFichaSiNoExiste}
                            onChange={(e) =>
                              setVentaModal({
                                ...ventaModal,
                                crearFichaSiNoExiste: e.target.checked,
                              })
                            }
                          />
                          <span>
                            Si este arete no tiene ficha en Inventario Individual,
                            crearlo automáticamente como <strong>Vendido</strong>.
                          </span>
                        </label>
                      )}
                  </div>
                )}

                {/* Confirmación visual del animal individual que quedará Vendido */}
                {(ventaModal.animalMode === 'single' ||
                  ventaModal.animalMode === 'manual') &&
                  matchedSingleAnimal && (
                    <div
                      className={`p-2.5 rounded-md border text-xs ${
                        matchedSingleAnimal.estado === 'Vendido'
                          ? 'bg-amber-50 border-amber-200 text-amber-800'
                          : 'bg-[#EDF7EF] border-[#B7E4C7] text-[#1B4332]'
                      }`}
                    >
                      {matchedSingleAnimal.estado === 'Vendido' ? (
                        <span>
                          Nota: el animal{' '}
                          <strong className="font-mono">
                            {matchedSingleAnimal.id}
                          </strong>{' '}
                          ya figura como <strong>Vendido</strong> en Inventario
                          Individual.
                        </span>
                      ) : (
                        <span>
                          Al guardar, el animal{' '}
                          <strong className="font-mono">
                            {matchedSingleAnimal.id}
                          </strong>{' '}
                          ({matchedSingleAnimal.raza},{' '}
                          {matchedSingleAnimal.pesoIngresoKg} kg) pasará
                          automáticamente a estado <strong>Vendido</strong> en
                          Inventario Individual.
                        </span>
                      )}
                    </div>
                  )}

                {/* Resumen actual del lote */}
                <div className="p-3 rounded-md bg-[#F7FAF8] border border-[#E4EBE6] text-xs space-y-1 tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-[#52665A]">
                      Lote ({currentLot.cabezas} cab. totales):
                    </span>
                    <strong className="text-[#111C16]">
                      {currentLot.cabezasVendidas} vendidas · {disponiblesLote}{' '}
                      disponibles
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#52665A]">Costo Puesto del lote:</span>
                    <strong className="text-[#1B4332] font-mono">
                      {formatCurrency(currentLot.costoTotalPuesto)}
                    </strong>
                  </div>
                  {currentLot.ingresoNetoVenta > 0 && (
                    <div className="flex justify-between">
                      <span className="text-[#52665A]">
                        Ingreso ya acumulado en el lote:
                      </span>
                      <strong className="text-[#1B4332] font-mono">
                        {formatCurrency(currentLot.ingresoNetoVenta)}
                      </strong>
                    </div>
                  )}
                </div>

                {/* Modo de registro si el lote ya tiene ventas previas */}
                {(currentLot.cabezasVendidas > 0 ||
                  currentLot.ingresoNetoVenta > 0) && (
                  <div className="flex flex-wrap items-center gap-3 text-xs bg-[#FAFBF9] border border-[#E4EBE6] rounded-md px-3 py-2">
                    <span className="font-semibold text-[#1B4332]">
                      Modo de venta:
                    </span>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#3C5145]">
                      <input
                        type="radio"
                        name="modoAcumulacionVenta"
                        checked={ventaModal.modoAcumulacion === 'sumar'}
                        onChange={() =>
                          setVentaModal({
                            ...ventaModal,
                            modoAcumulacion: 'sumar',
                          })
                        }
                      />
                      <span>Sumar al acumulado del lote</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#3C5145]">
                      <input
                        type="radio"
                        name="modoAcumulacionVenta"
                        checked={ventaModal.modoAcumulacion === 'reemplazar'}
                        onChange={() =>
                          setVentaModal({
                            ...ventaModal,
                            modoAcumulacion: 'reemplazar',
                          })
                        }
                      />
                      <span>Reemplazar total del lote</span>
                    </label>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                      Cabezas en esta venta *
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={currentLot.cabezas}
                      required
                      value={ventaModal.cabezasVendidas}
                      onChange={(e) =>
                        setVentaModal({
                          ...ventaModal,
                          cabezasVendidas: Math.min(
                            currentLot.cabezas,
                            Math.max(0, Number(e.target.value) || 0)
                          ),
                        })
                      }
                      className="w-full px-3 py-2 text-sm font-mono border border-[#CBD7CE] rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                      Fecha de Venta
                    </label>
                    <input
                      type="date"
                      value={ventaModal.fechaVenta}
                      onChange={(e) =>
                        setVentaModal({
                          ...ventaModal,
                          fechaVenta: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Ingreso Neto de esta Venta ($) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={ventaModal.ingresoNetoVenta}
                    onChange={(e) =>
                      setVentaModal({
                        ...ventaModal,
                        ingresoNetoVenta: Math.max(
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
                    Comprador (opcional)
                  </label>
                  <input
                    type="text"
                    value={ventaModal.comprador}
                    onChange={(e) =>
                      setVentaModal({
                        ...ventaModal,
                        comprador: e.target.value,
                      })
                    }
                    placeholder="Nombre del comprador o subasta"
                    className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md"
                  />
                </div>

                {/* Selección múltiple o automática en venta por cantidad */}
                {ventaModal.animalMode === 'batch' && enHotelAnimals.length > 0 && (
                  <div className="space-y-2 p-3 rounded-md bg-[#FAFBF9] border border-[#E4EBE6]">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#1B4332]">
                        Marcar aretes en Inventario Individual
                      </span>
                      {ventaModal.batchSelectedIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setVentaModal({
                              ...ventaModal,
                              batchSelectedIds: [],
                            })
                          }
                          className="text-[11px] text-[#40916C] hover:underline cursor-pointer"
                        >
                          Limpiar selección ({ventaModal.batchSelectedIds.length})
                        </button>
                      )}
                    </div>

                    <div className="max-h-28 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-xs">
                      {enHotelAnimals.map((a) => {
                        const checked = ventaModal.batchSelectedIds.includes(a.id);
                        return (
                          <label
                            key={a.id}
                            className={`flex items-center gap-1.5 px-2 py-1 rounded border cursor-pointer ${
                              checked
                                ? 'bg-[#D8F3DC] border-[#40916C] text-[#1B4332] font-semibold'
                                : 'bg-white border-[#CBD7CE] text-[#3C5145]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                const nextIds = e.target.checked
                                  ? [...ventaModal.batchSelectedIds, a.id]
                                  : ventaModal.batchSelectedIds.filter(
                                      (id) => id !== a.id
                                    );
                                setVentaModal({
                                  ...ventaModal,
                                  batchSelectedIds: nextIds,
                                  cabezasVendidas:
                                    nextIds.length > 0
                                      ? nextIds.length
                                      : ventaModal.cabezasVendidas,
                                });
                              }}
                            />
                            <span className="font-mono truncate">{a.id}</span>
                          </label>
                        );
                      })}
                    </div>

                    {ventaModal.batchSelectedIds.length === 0 && (
                      <label className="flex items-center gap-2 text-xs text-[#3C5145] cursor-pointer pt-1">
                        <input
                          type="checkbox"
                          checked={ventaModal.marcarAnimalesVendidos}
                          onChange={(e) =>
                            setVentaModal({
                              ...ventaModal,
                              marcarAnimalesVendidos: e.target.checked,
                            })
                          }
                        />
                        <span>
                          Marcar automáticamente {ventaModal.cabezasVendidas}{' '}
                          animal(es) &quot;En Hotel&quot; como &quot;Vendido&quot;
                        </span>
                      </label>
                    )}
                  </div>
                )}

                <div className="p-3 rounded-md bg-[#EDF7EF] border border-[#B7E4C7] space-y-1 text-xs tabular-nums">
                  <div className="flex items-center justify-between">
                    <span className="text-[#3C5145]">
                      Total acumulado del lote tras guardar:
                    </span>
                    <strong className="font-mono text-[#1B4332]">
                      {projectedCabezas}/{currentLot.cabezas} cab. ·{' '}
                      {formatCurrency(projectedIngreso)}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-[#1B4332]">
                      Utilidad Neta proyectada (Ingreso - Costo Puesto):
                    </span>
                    <strong
                      className={`font-mono text-sm ${
                        projectedUtilidad >= 0
                          ? 'text-[#1B4332]'
                          : 'text-red-700'
                      }`}
                    >
                      {projectedCabezas > 0 || projectedIngreso > 0
                        ? formatCurrency(projectedUtilidad)
                        : '$0'}
                    </strong>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-[#E4EBE6]">
                  <button
                    type="button"
                    onClick={() => setVentaModal(null)}
                    className="px-4 py-2 text-xs font-medium rounded-md border border-[#CBD7CE] text-[#3C5145] hover:bg-[#F4F7F5] cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold rounded-md bg-[#40916C] hover:bg-[#2D6A4F] text-white cursor-pointer"
                  >
                    Guardar Venta
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Modal Animal Individual con desplegables Sexo (Macho/Hembra/Mixto) y Estado */}
      {animalModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white rounded-lg border border-[#D4DFD7] shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#1B4332] text-white">
              <h2 className="text-sm font-semibold">
                {animalModal.isNew
                  ? 'Registrar Animal Individual'
                  : `Editar Animal ${animalModal.form.id}`}
              </h2>
              <button
                type="button"
                onClick={() => setAnimalModal(null)}
                className="p-1 rounded text-[#D8F3DC] hover:bg-[#265A43] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!animalModal.form.id.trim()) return;
                onSaveAnimal(
                  {
                    ...animalModal.form,
                    id: animalModal.form.id.trim(),
                    raza: animalModal.form.raza.trim() || 'Cebú Comercial',
                  },
                  animalModal.isNew,
                  animalModal.originalId
                );
                setAnimalModal(null);
              }}
              className="p-5 space-y-3.5 text-sm"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    ID / Arete *
                  </label>
                  <input
                    type="text"
                    required
                    value={animalModal.form.id}
                    onChange={(e) =>
                      setAnimalModal({
                        ...animalModal,
                        form: { ...animalModal.form, id: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD7CE] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Lote *
                  </label>
                  <select
                    value={animalModal.form.loteId}
                    onChange={(e) => {
                      const chosenLot = lotesPropios.find(
                        (l) => l.id === e.target.value
                      );
                      setAnimalModal({
                        ...animalModal,
                        form: {
                          ...animalModal.form,
                          loteId: e.target.value,
                          integranteId:
                            chosenLot?.integranteId ??
                            animalModal.form.integranteId,
                        },
                      });
                    }}
                    className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white"
                  >
                    {lotesPropios.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.id}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Integrante
                  </label>
                  <select
                    value={animalModal.form.integranteId}
                    onChange={(e) =>
                      setAnimalModal({
                        ...animalModal,
                        form: {
                          ...animalModal.form,
                          integranteId: e.target.value,
                        },
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white"
                  >
                    {integrantes.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.id} — {i.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Fecha de Ingreso
                  </label>
                  <input
                    type="date"
                    value={animalModal.form.fechaIngreso}
                    onChange={(e) =>
                      setAnimalModal({
                        ...animalModal,
                        form: {
                          ...animalModal.form,
                          fechaIngreso: e.target.value,
                        },
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md"
                  />
                </div>

                <div>
                  <label
                    htmlFor="animal-raza-select"
                    className="block text-xs font-semibold text-[#1B4332] mb-1"
                  >
                    Raza *
                  </label>
                  <RazaGanadoSelect
                    id="animal-raza-select"
                    value={animalModal.form.raza}
                    onChange={(raza) =>
                      setAnimalModal({
                        ...animalModal,
                        form: { ...animalModal.form, raza },
                      })
                    }
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Sexo *
                  </label>
                  <select
                    value={animalModal.form.sexo}
                    onChange={(e) =>
                      setAnimalModal({
                        ...animalModal,
                        form: {
                          ...animalModal.form,
                          sexo: e.target.value as SexoAnimal,
                        },
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white"
                  >
                    <option value="Macho">Macho</option>
                    <option value="Hembra">Hembra</option>
                    <option value="Mixto">Mixto</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                    Peso de Ingreso (kg)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.1"
                    value={animalModal.form.pesoIngresoKg}
                    onChange={(e) =>
                      setAnimalModal({
                        ...animalModal,
                        form: {
                          ...animalModal.form,
                          pesoIngresoKg: Math.max(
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
                    Estado *
                  </label>
                  <select
                    value={animalModal.form.estado}
                    onChange={(e) =>
                      setAnimalModal({
                        ...animalModal,
                        form: {
                          ...animalModal.form,
                          estado: e.target.value as EstadoAnimal,
                        },
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white"
                  >
                    <option value="En Hotel">En Hotel</option>
                    <option value="Vendido">Vendido</option>
                    <option value="Baja">Baja</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                  Observaciones
                </label>
                <input
                  type="text"
                  value={animalModal.form.observaciones ?? ''}
                  onChange={(e) =>
                    setAnimalModal({
                      ...animalModal,
                      form: {
                        ...animalModal.form,
                        observaciones: e.target.value,
                      },
                    })
                  }
                  placeholder="Novedades sanitarias, marcas o notas"
                  className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E4EBE6]">
                <button
                  type="button"
                  onClick={() => setAnimalModal(null)}
                  className="px-4 py-2 text-xs font-medium rounded-md border border-[#CBD7CE] text-[#3C5145] hover:bg-[#F4F7F5] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold rounded-md bg-[#40916C] hover:bg-[#2D6A4F] text-white cursor-pointer"
                >
                  Guardar Animal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Confirmación de Eliminación */}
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
                  {confirmDelete.type === 'lote' &&
                    ' También se eliminarán las fichas individuales, pesajes y registros de sanidad de este lote.'}
                  {confirmDelete.type === 'integrante' &&
                    ' También se eliminarán sus lotes, animales y registros asociados.'}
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
                    onDeleteLote(confirmDelete.id);
                  } else if (confirmDelete.type === 'animal') {
                    onDeleteAnimal(confirmDelete.id);
                  } else {
                    onDeleteIntegrante(confirmDelete.id);
                    if (selectedIntegranteId === confirmDelete.id) {
                      setSelectedIntegranteId('ALL');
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

      {/* Nota informativa discreta al pie */}
      <div className="flex items-center gap-2 text-xs text-[#52665A]">
        <CheckCircle2 className="w-3.5 h-3.5 text-[#40916C] shrink-0" />
        <span>
          Regla de separación activa: Los lotes de Ganado Propio y de Familia nunca
          acumulan cargos de hotel ni reparto con socios.
        </span>
      </div>
    </div>
  );
};
