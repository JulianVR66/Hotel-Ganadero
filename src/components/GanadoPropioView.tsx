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
  FileSpreadsheet,
  Printer,
  GripVertical,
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
  VentaParcialPropio,
  VentaPropioPayload,
} from '../types/cattle';
import {
  calcCostoPuesto,
  calcFleteTotal,
  calcGastosPorLoteMap,
  calcGdpInfo,
  calcResumenPorIntegrante,
  calcUtilidadLotePropio,
  formatCurrency,
  formatKg,
  generateNextIntegranteId,
  generateNextLotePropioId,
  getFletePorCabeza,
  getRefuerzoAlertInfo,
  getTodayIsoDate,
  hasLotePropioVenta,
} from '../utils/format';
import { CsvSection } from '../utils/excel';
import { CategorySelect } from './CategorySelect';
import { RazaGanadoSelect } from './RazaGanadoSelect';
import { LotOption, PesajesSection } from './PesajesSection';
import { SanidadSection } from './SanidadSection';
import { SanidadAlertsBanner } from './SanidadAlertsBanner';
import { ReceiptModalData } from './VentaReceiptModal';
import { applyTabOrder } from '../utils/reorder';
import { useScopedDragReorder } from '../hooks/useScopedDragReorder';

interface GanadoPropioViewProps {
  integrantes: Integrante[];
  lotesPropios: LotePropio[];
  animalesPropios: AnimalPropio[];
  ventasPropios: VentaParcialPropio[];
  pesajes: PesajeRecord[];
  sanidadGastos: SanidadGastoRecord[];
  onSaveIntegrante: (integrante: Integrante, isNew: boolean) => void;
  onDeleteIntegrante: (id: string) => void;
  onSaveLote: (lote: LotePropio, isNew: boolean) => void;
  onDeleteLote: (id: string) => void;
  onSaveAnimal: (animal: AnimalPropio, isNew: boolean, originalId?: string) => void;
  onDeleteAnimal: (id: string) => void;
  onUpdateAnimalEstado: (id: string, estado: EstadoAnimal) => void;
  onUpdateAnimalSexo: (id: string, sexo: SexoAnimal) => void;
  onRegisterVenta: (payload: VentaPropioPayload) => void;
  onDeleteVenta: (id: string) => void;
  onSavePesaje: (pesaje: PesajeRecord, isNew: boolean) => void;
  onDeletePesaje: (id: string) => void;
  onSaveSanidad: (record: SanidadGastoRecord, isNew: boolean) => void;
  onDeleteSanidad: (id: string) => void;
  onExportCsv: (section: CsvSection) => void;
  onExportXlsx: () => void;
  onOpenReceipt: (receipt: ReceiptModalData) => void;
  tabOrders?: Record<string, string[]>;
  onReorderTab: (orderKey: string, orderedIds: string[]) => void;
}

type PropioSubTab = 'lotes' | 'animales' | 'pesajes' | 'sanidad' | 'ventas';

interface VentaFormState {
  integranteId: string;
  loteId: string;
  animalMode: 'single' | 'manual' | 'batch';
  selectedAnimalId: string;
  manualAnimalId: string;
  batchSelectedIds: string[];
  crearFichaSiNoExiste: boolean;
  modoAcumulacion: 'sumar' | 'reemplazar';
  cabezasVendidas: number;
  pesoSalidaKg: number;
  precioVentaKg: number;
  manualIngreso: boolean;
  ingresoNetoVenta: number;
  fechaVenta: string;
  comprador: string;
  observaciones: string;
  marcarAnimalesVendidos: boolean;
}

function createVentaFormForLot(
  targetLot: LotePropio,
  animales: AnimalPropio[]
): VentaFormState {
  const lotAnimals = animales.filter((a) => a.loteId === targetLot.id);
  const available = lotAnimals.filter((a) => a.estado === 'En Hotel');
  const hasAvailable = available.length > 0;
  const disponibles = Math.max(0, targetLot.cabezas - targetLot.cabezasVendidas);
  const fullySold = disponibles === 0 && targetLot.cabezasVendidas > 0;

  return {
    integranteId: targetLot.integranteId,
    loteId: targetLot.id,
    animalMode: hasAvailable ? 'single' : 'batch',
    selectedAnimalId: hasAvailable ? available[0].id : '',
    manualAnimalId: '',
    batchSelectedIds: [],
    crearFichaSiNoExiste: true,
    modoAcumulacion: fullySold ? 'reemplazar' : 'sumar',
    cabezasVendidas: fullySold
      ? targetLot.cabezasVendidas
      : hasAvailable
      ? 1
      : disponibles,
    pesoSalidaKg: 0,
    precioVentaKg: 0,
    manualIngreso: fullySold && targetLot.ingresoNetoVenta > 0,
    ingresoNetoVenta: fullySold ? targetLot.ingresoNetoVenta : 0,
    fechaVenta:
      (fullySold && targetLot.fechaVenta) ||
      new Date().toISOString().slice(0, 10),
    comprador: targetLot.comprador || '',
    observaciones: '',
    marcarAnimalesVendidos: true,
  };
}

export const GanadoPropioView: React.FC<GanadoPropioViewProps> = ({
  integrantes,
  lotesPropios,
  animalesPropios,
  ventasPropios,
  pesajes,
  sanidadGastos,
  onSaveIntegrante,
  onDeleteIntegrante,
  onSaveLote,
  onDeleteLote,
  onSaveAnimal,
  onDeleteAnimal,
  onUpdateAnimalEstado,
  onUpdateAnimalSexo,
  onRegisterVenta,
  onDeleteVenta,
  onSavePesaje,
  onDeletePesaje,
  onSaveSanidad,
  onDeleteSanidad,
  onExportCsv,
  onExportXlsx,
  onOpenReceipt,
  tabOrders,
  onReorderTab,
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

  const [ventaForm, setVentaForm] = useState<VentaFormState>(() => {
    const firstLot = lotesPropios[0];
    if (firstLot) {
      return createVentaFormForLot(firstLot, animalesPropios);
    }
    return {
      integranteId: integrantes[0]?.id ?? 'INT-01',
      loteId: '',
      animalMode: 'batch',
      selectedAnimalId: '',
      manualAnimalId: '',
      batchSelectedIds: [],
      crearFichaSiNoExiste: true,
      modoAcumulacion: 'sumar',
      cabezasVendidas: 1,
      pesoSalidaKg: 0,
      precioVentaKg: 0,
      manualIngreso: false,
      ingresoNetoVenta: 0,
      fechaVenta: new Date().toISOString().slice(0, 10),
      comprador: '',
      observaciones: '',
      marcarAnimalesVendidos: true,
    };
  });

  const [animalModal, setAnimalModal] = useState<{
    isNew: boolean;
    originalId?: string;
    syncPesoLote: boolean;
    form: AnimalPropio;
  } | null>(null);

  const [confirmDelete, setConfirmDelete] = useState<{
    type: 'lote' | 'animal' | 'integrante' | 'venta';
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

  const orderedIntegrantes = useMemo(
    () =>
      applyTabOrder(
        integrantes,
        (i) => i.id,
        tabOrders?.['propio:integrantes'],
        'end'
      ),
    [integrantes, tabOrders]
  );

  const orderedLotesTab = useMemo(
    () =>
      applyTabOrder(
        lotesPropios,
        (l) => l.id,
        tabOrders?.['propio:lotes'],
        'end'
      ),
    [lotesPropios, tabOrders]
  );

  const orderedLotesVentas = useMemo(
    () =>
      applyTabOrder(
        lotesPropios,
        (l) => l.id,
        tabOrders?.['propio:ventas_resumen_lotes'],
        'end'
      ),
    [lotesPropios, tabOrders]
  );

  const orderedAnimales = useMemo(
    () =>
      applyTabOrder(
        animalesPropios,
        (a) => a.id,
        tabOrders?.['propio:animales'],
        'end'
      ),
    [animalesPropios, tabOrders]
  );

  const filterLotePredicate = (l: LotePropio) => {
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
    if (searchQuery.trim() && (subTab === 'lotes' || subTab === 'ventas')) {
      const q = searchQuery.toLowerCase();
      const integName =
        integranteMap.get(l.integranteId)?.nombre.toLowerCase() ?? '';
      return (
        l.id.toLowerCase().includes(q) ||
        l.proveedor.toLowerCase().includes(q) ||
        l.categoria.toLowerCase().includes(q) ||
        (l.raza ?? '').toLowerCase().includes(q) ||
        (l.comprador ?? '').toLowerCase().includes(q) ||
        integName.includes(q)
      );
    }
    return true;
  };

  const filteredLotes = useMemo(
    () => orderedLotesTab.filter(filterLotePredicate),
    [
      orderedLotesTab,
      selectedIntegranteId,
      filterLoteId,
      filterCategoria,
      searchQuery,
      subTab,
      integranteMap,
    ]
  );

  const filteredLotesVentas = useMemo(
    () => orderedLotesVentas.filter(filterLotePredicate),
    [
      orderedLotesVentas,
      selectedIntegranteId,
      filterLoteId,
      filterCategoria,
      searchQuery,
      subTab,
      integranteMap,
    ]
  );

  const filteredAnimales = useMemo(() => {
    return orderedAnimales.filter((a) => {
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
    orderedAnimales,
    selectedIntegranteId,
    filterLoteId,
    filterCategoria,
    filterEstado,
    searchQuery,
    subTab,
    lotePropioMap,
  ]);

  const animalesByLoteStats = useMemo(() => {
    const map = new Map<string, { count: number; totalKg: number }>();
    for (const a of animalesPropios) {
      const prev = map.get(a.loteId) ?? { count: 0, totalKg: 0 };
      map.set(a.loteId, {
        count: prev.count + 1,
        totalKg: Math.round((prev.totalKg + (a.pesoIngresoKg || 0)) * 10) / 10,
      });
    }
    return map;
  }, [animalesPropios]);

  const reconciliacionLotes = useMemo(() => {
    return lotesPropios
      .filter((l) => {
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
        return true;
      })
      .map((lote) => {
        const stats = animalesByLoteStats.get(lote.id) ?? {
          count: 0,
          totalKg: 0,
        };
        const diffKg =
          Math.round((stats.totalKg - lote.pesoTotalKg) * 10) / 10;
        const conciliado =
          stats.count > 0 && Math.abs(diffKg) < 0.05;
        return {
          lote,
          fichasCount: stats.count,
          sumAnimalesKg: stats.totalKg,
          pesoLoteKg: lote.pesoTotalKg,
          diffKg,
          conciliado,
        };
      });
  }, [
    lotesPropios,
    selectedIntegranteId,
    filterLoteId,
    filterCategoria,
    animalesByLoteStats,
  ]);

  const filteredAnimalesTotalKg = useMemo(
    () =>
      Math.round(
        filteredAnimales.reduce((s, a) => s + (a.pesoIngresoKg || 0), 0) * 10
      ) / 10,
    [filteredAnimales]
  );

  const syncLotWeightFromAnimals = (lote: LotePropio, totalKg: number) => {
    const cleanKg = Math.round(Math.max(0, totalKg) * 10) / 10;
    const fleteTotal =
      typeof lote.fletePorCabeza === 'number'
        ? calcFleteTotal(lote.cabezas, lote.fletePorCabeza)
        : lote.fleteComision;
    onSaveLote(
      {
        ...lote,
        pesoTotalKg: cleanKg,
        fleteComision: fleteTotal,
        costoTotalPuesto: calcCostoPuesto(cleanKg, lote.precioKg, fleteTotal),
      },
      false
    );
  };

  const orderedVentas = useMemo(() => {
    const sorted = [...ventasPropios].sort((a, b) => {
      const cmpDate = b.fecha.localeCompare(a.fecha);
      return cmpDate !== 0 ? cmpDate : b.id.localeCompare(a.id);
    });
    return applyTabOrder(
      sorted,
      (v) => v.id,
      tabOrders?.['propio:ventas_historial'],
      'start'
    );
  }, [ventasPropios, tabOrders]);

  const filteredVentas = useMemo(() => {
    return orderedVentas.filter((v) => {
      if (
        selectedIntegranteId !== 'ALL' &&
        v.integranteId !== selectedIntegranteId
      ) {
        return false;
      }
      if (filterLoteId !== 'ALL' && v.loteId !== filterLoteId) {
        return false;
      }
      if (filterCategoria !== 'ALL') {
        const lote = lotePropioMap.get(v.loteId);
        if (lote?.categoria !== filterCategoria) return false;
      }
      if (searchQuery.trim() && subTab === 'ventas') {
        const q = searchQuery.toLowerCase();
        const integName =
          integranteMap.get(v.integranteId)?.nombre.toLowerCase() ?? '';
        return (
          v.id.toLowerCase().includes(q) ||
          v.loteId.toLowerCase().includes(q) ||
          v.areteDetalle.toLowerCase().includes(q) ||
          (v.comprador ?? '').toLowerCase().includes(q) ||
          integName.includes(q)
        );
      }
      return true;
    });
  }, [
    orderedVentas,
    selectedIntegranteId,
    filterLoteId,
    filterCategoria,
    searchQuery,
    subTab,
    lotePropioMap,
    integranteMap,
  ]);

  const integrantesDrag = useScopedDragReorder({
    groupKey: 'propio:integrantes',
    allDisplayIds: orderedIntegrantes.map((i) => i.id),
    visibleIds: orderedIntegrantes.map((i) => i.id),
    axis: 'horizontal',
    allowInteractiveDrag: true,
    onReorder: onReorderTab,
  });

  const lotesDrag = useScopedDragReorder({
    groupKey: 'propio:lotes',
    allDisplayIds: orderedLotesTab.map((l) => l.id),
    visibleIds: filteredLotes.map((l) => l.id),
    onReorder: onReorderTab,
  });

  const animalesDrag = useScopedDragReorder({
    groupKey: 'propio:animales',
    allDisplayIds: orderedAnimales.map((a) => a.id),
    visibleIds: filteredAnimales.map((a) => a.id),
    onReorder: onReorderTab,
  });

  const ventasDrag = useScopedDragReorder({
    groupKey: 'propio:ventas_historial',
    allDisplayIds: orderedVentas.map((v) => v.id),
    visibleIds: filteredVentas.map((v) => v.id),
    onReorder: onReorderTab,
  });

  const ventasLotesDrag = useScopedDragReorder({
    groupKey: 'propio:ventas_resumen_lotes',
    allDisplayIds: orderedLotesVentas.map((l) => l.id),
    visibleIds: filteredLotesVentas.map((l) => l.id),
    onReorder: onReorderTab,
  });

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

  const lotNameMap = useMemo(
    () => new Map(lotOptions.map((l) => [l.id, l.ownerName])),
    [lotOptions]
  );

  const pendingSanidadAlertsCount = useMemo(() => {
    const today = getTodayIsoDate();
    return sanidadGastos.filter(
      (r) =>
        r.linea === 'propio' &&
        Boolean(getRefuerzoAlertInfo(r.proximaAplicacion, today)?.isPendingAlert)
    ).length;
  }, [sanidadGastos]);

  const animalPerfMap = useMemo(() => {
    const map = new Map<
      string,
      {
        pesoActualKg: number;
        fechaRef: string;
        origen: 'Venta' | 'Pesaje';
        gdp: ReturnType<typeof calcGdpInfo>;
      }
    >();

    const latestPesajeByAnimal = new Map<string, PesajeRecord>();
    for (const p of pesajes) {
      if (p.linea !== 'propio' || !p.animalId) continue;
      const key = p.animalId.toLowerCase();
      const prev = latestPesajeByAnimal.get(key);
      if (
        !prev ||
        p.fecha.localeCompare(prev.fecha) > 0 ||
        (p.fecha === prev.fecha && p.id.localeCompare(prev.id) > 0)
      ) {
        latestPesajeByAnimal.set(key, p);
      }
    }

    const latestVentaByAnimal = new Map<string, VentaParcialPropio>();
    for (const v of ventasPropios) {
      if (v.pesoSalidaKg <= 0 || v.animalIds.length === 0) continue;
      for (const rawId of v.animalIds) {
        const key = rawId.toLowerCase();
        const prev = latestVentaByAnimal.get(key);
        if (
          !prev ||
          v.fecha.localeCompare(prev.fecha) > 0 ||
          (v.fecha === prev.fecha && v.id.localeCompare(prev.id) > 0)
        ) {
          latestVentaByAnimal.set(key, v);
        }
      }
    }

    for (const a of animalesPropios) {
      const key = a.id.toLowerCase();
      const venta = latestVentaByAnimal.get(key);
      const pesaje = latestPesajeByAnimal.get(key);

      if (
        venta &&
        (!pesaje || venta.fecha.localeCompare(pesaje.fecha) >= 0)
      ) {
        const pesoCab = venta.pesoSalidaKg / Math.max(1, venta.cabezas);
        map.set(a.id, {
          pesoActualKg: pesoCab,
          fechaRef: venta.fecha,
          origen: 'Venta',
          gdp: calcGdpInfo(
            a.pesoIngresoKg,
            pesoCab,
            a.fechaIngreso,
            venta.fecha,
            1
          ),
        });
      } else if (pesaje) {
        const pesoCab =
          pesaje.pesoTotalKg / Math.max(1, pesaje.cabezasPesadas);
        map.set(a.id, {
          pesoActualKg: pesoCab,
          fechaRef: pesaje.fecha,
          origen: 'Pesaje',
          gdp: calcGdpInfo(
            a.pesoIngresoKg,
            pesoCab,
            a.fechaIngreso,
            pesaje.fecha,
            1
          ),
        });
      }
    }

    return map;
  }, [animalesPropios, pesajes, ventasPropios]);

  const lotPerfMap = useMemo(() => {
    const map = new Map<
      string,
      {
        origen: 'Venta' | 'Pesaje';
        gdp: ReturnType<typeof calcGdpInfo>;
      }
    >();

    const latestPesajeByLot = new Map<string, PesajeRecord>();
    for (const p of pesajes) {
      if (p.linea !== 'propio' || p.animalId) continue;
      const prev = latestPesajeByLot.get(p.loteId);
      if (
        !prev ||
        p.fecha.localeCompare(prev.fecha) > 0 ||
        (p.fecha === prev.fecha && p.id.localeCompare(prev.id) > 0)
      ) {
        latestPesajeByLot.set(p.loteId, p);
      }
    }

    for (const lote of lotesPropios) {
      const ventasConPeso = ventasPropios.filter(
        (v) => v.loteId === lote.id && v.pesoSalidaKg > 0 && v.cabezas > 0
      );
      const totalCabVendidasPeso = ventasConPeso.reduce(
        (s, v) => s + v.cabezas,
        0
      );
      const totalKgSalida = ventasConPeso.reduce(
        (s, v) => s + v.pesoSalidaKg,
        0
      );
      const latestVentaFecha = ventasConPeso.reduce(
        (max, v) => (v.fecha.localeCompare(max) > 0 ? v.fecha : max),
        ''
      );
      const pesaje = latestPesajeByLot.get(lote.id);

      if (
        totalCabVendidasPeso > 0 &&
        (!pesaje || latestVentaFecha.localeCompare(pesaje.fecha) >= 0)
      ) {
        const basePropKg =
          lote.cabezas > 0
            ? (lote.pesoTotalKg / lote.cabezas) * totalCabVendidasPeso
            : 0;
        map.set(lote.id, {
          origen: 'Venta',
          gdp: calcGdpInfo(
            basePropKg,
            totalKgSalida,
            lote.fechaCompra,
            latestVentaFecha,
            totalCabVendidasPeso
          ),
        });
      } else if (pesaje) {
        map.set(lote.id, {
          origen: 'Pesaje',
          gdp: calcGdpInfo(
            lote.pesoTotalKg,
            pesaje.pesoTotalKg,
            lote.fechaCompra,
            pesaje.fecha,
            pesaje.cabezasPesadas
          ),
        });
      }
    }

    return map;
  }, [lotesPropios, pesajes, ventasPropios]);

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
        raza: 'Cebú Comercial',
        cabezas: 10,
        pesoTotalKg: 2200,
        precioKg: 8500,
        fletePorCabeza: 0,
        fleteComision: 0,
        costoTotalPuesto: calcCostoPuesto(2200, 8500, 0),
        cabezasVendidas: 0,
        ingresoNetoVenta: 0,
        observaciones: '',
      },
    });
  };

  const openEditLote = (lote: LotePropio) => {
    const fletePorCab = getFletePorCabeza(lote);
    const autoCosto = calcCostoPuesto(
      lote.pesoTotalKg,
      lote.precioKg,
      lote.fleteComision
    );
    setLoteModal({
      open: true,
      isNew: false,
      manualCosto: autoCosto !== lote.costoTotalPuesto,
      form: {
        ...lote,
        raza: lote.raza || 'Cebú Comercial',
        fletePorCabeza: fletePorCab,
      },
    });
  };

  const openVentasTab = () => {
    const preferredInteg =
      selectedIntegranteId !== 'ALL'
        ? selectedIntegranteId
        : integrantes[0]?.id;
    const lotsByInteg = preferredInteg
      ? lotesPropios.filter((l) => l.integranteId === preferredInteg)
      : lotesPropios;
    let targetLot =
      filterLoteId !== 'ALL'
        ? lotesPropios.find((l) => l.id === filterLoteId)
        : undefined;
    if (!targetLot && !lotesPropios.some((l) => l.id === ventaForm.loteId)) {
      targetLot = lotsByInteg[0] ?? lotesPropios[0];
    }
    if (targetLot) {
      setVentaForm(createVentaFormForLot(targetLot, animalesPropios));
    }
    setSubTab('ventas');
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
    const defaultLotObj = lotesPropios.find((l) => l.id === defaultLote);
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
    const avgWeight =
      defaultLotObj && defaultLotObj.cabezas > 0
        ? Math.round(defaultLotObj.pesoTotalKg / defaultLotObj.cabezas)
        : 230;

    setAnimalModal({
      isNew: true,
      syncPesoLote: Boolean(
        defaultLotObj && existingCount + 1 === defaultLotObj.cabezas
      ),
      form: {
        id: suggestedId,
        loteId: defaultLote,
        integranteId: defaultLotObj?.integranteId ?? defaultInteg,
        fechaIngreso: new Date().toISOString().slice(0, 10),
        raza: defaultLotObj?.raza || 'Cebú Comercial',
        sexo: 'Macho',
        pesoIngresoKg: avgWeight,
        estado: 'En Hotel',
        observaciones: '',
      },
    });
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

            {orderedIntegrantes.map((integ) => {
              const active = selectedIntegranteId === integ.id;
              const dragProps = integrantesDrag.getItemDragProps(integ.id);
              return (
                <div
                  key={integ.id}
                  role="button"
                  tabIndex={0}
                  draggable={dragProps.draggable}
                  onDragStart={dragProps.onDragStart}
                  onDragOver={dragProps.onDragOver}
                  onDragLeave={dragProps.onDragLeave}
                  onDrop={dragProps.onDrop}
                  onDragEnd={dragProps.onDragEnd}
                  onClick={() => {
                    setSelectedIntegranteId(integ.id);
                    setFilterLoteId('ALL');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedIntegranteId(integ.id);
                      setFilterLoteId('ALL');
                    }
                  }}
                  title={
                    integrantesDrag.canDrag
                      ? 'Clic para filtrar · Arrastra para mover'
                      : undefined
                  }
                  className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer select-none ${
                    active
                      ? 'bg-[#1B4332] text-white'
                      : 'bg-[#F2F6F3] text-[#2D4236] hover:bg-[#D8F3DC]'
                  } ${dragProps.indicatorClassName}`}
                >
                  {integrantesDrag.canDrag && (
                    <GripVertical className="w-3 h-3 opacity-60 cursor-grab active:cursor-grabbing shrink-0" />
                  )}
                  <span className="font-mono mr-1">{integ.id}</span>
                  <span>{integ.nombre}</span>
                </div>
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

      {/* Alertas visuales de refuerzos sanitarios pendientes */}
      <SanidadAlertsBanner
        compact
        linea="propio"
        sanidadGastos={sanidadGastos}
        lotNameMap={lotNameMap}
        onGoToSanidad={() => setSubTab('sanidad')}
      />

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
                <span>Lotes ({filteredLotes.length})</span>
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
                {pendingSanidadAlertsCount > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-amber-100 text-amber-900">
                    {pendingSanidadAlertsCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={openVentasTab}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                  subTab === 'ventas'
                    ? 'bg-white text-[#1B4332] shadow-xs'
                    : 'text-[#3C5145] hover:text-[#1B4332]'
                }`}
              >
                <DollarSign className="w-3.5 h-3.5" />
                <span>Ventas ({filteredVentas.length})</span>
              </button>
            </div>

            {(subTab === 'lotes' || subTab === 'ventas' || subTab === 'animales') && (
              <div className="flex flex-wrap items-center gap-2">
                {subTab === 'ventas' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setSubTab('animales')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md border border-[#1B4332] text-[#1B4332] hover:bg-[#D8F3DC] cursor-pointer whitespace-nowrap"
                    >
                      <Tag className="w-3.5 h-3.5" />
                      <span>Ver Inventario Individual</span>
                    </button>
                    <button
                      type="button"
                      onClick={onExportXlsx}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#40916C] hover:bg-[#2D6A4F] text-white cursor-pointer whitespace-nowrap"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>Exportar Excel (.xlsx)</span>
                    </button>
                  </>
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
                    onExportCsv(
                      subTab === 'animales'
                        ? 'animales'
                        : subTab === 'ventas'
                        ? 'ventas'
                        : 'propio'
                    )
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
                    : subTab === 'ventas'
                    ? 'Buscar lote, comprador...'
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
                      Categoría / Raza
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                      Cab.
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                      Peso Total
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                      GDP / Rend.
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                      Precio/kg
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                      Flete (Total / Cab.)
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
                    const lotAnimStats = animalesByLoteStats.get(lote.id) ?? {
                      count: 0,
                      totalKg: 0,
                    };
                    const animalCount = lotAnimStats.count;
                    const lotWeightMatches =
                      animalCount > 0 &&
                      Math.abs(lotAnimStats.totalKg - lote.pesoTotalKg) < 0.05;
                    const fletePorCab = getFletePorCabeza(lote);
                    const lotPerf = lotPerfMap.get(lote.id);
                    const rowDrag = lotesDrag.getItemDragProps(lote.id);

                    return (
                      <tr
                        key={lote.id}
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
                            {lotesDrag.canDrag && (
                              <span
                                title="Arrastra para mover arriba o abajo"
                                className="text-[#7A8F82] hover:text-[#1B4332] cursor-grab active:cursor-grabbing shrink-0"
                              >
                                <GripVertical className="w-3.5 h-3.5" />
                              </span>
                            )}
                            <div>
                              <div>{lote.id}</div>
                              <div className="text-[11px] font-sans font-normal text-[#52665A]">
                                {animalCount}/{lote.cabezas} fichas
                              </div>
                            </div>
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
                          <div className="font-medium text-[#111C16]">
                            {lote.categoria}
                          </div>
                          <div className="text-[11px] text-[#52665A]">
                            {lote.raza || 'Cebú Comercial'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium">
                          {lote.cabezas}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          <div>{formatKg(lote.pesoTotalKg)}</div>
                          {animalCount > 0 && (
                            <div className="text-[11px] font-sans font-normal">
                              {lotWeightMatches ? (
                                <span className="text-[#40916C]">
                                  ✓ Fichas: {formatKg(lotAnimStats.totalKg)}
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    syncLotWeightFromAnimals(
                                      lote,
                                      lotAnimStats.totalKg
                                    )
                                  }
                                  title="Sincronizar peso del lote con la sumatoria de fichas individuales"
                                  className="text-amber-700 hover:underline cursor-pointer"
                                >
                                  Fichas: {formatKg(lotAnimStats.totalKg)} · Sincronizar
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          {lotPerf && lotPerf.gdp.gdpKgDia !== null ? (
                            <div>
                              <div
                                className={`font-semibold ${
                                  lotPerf.gdp.gdpKgDia >= 0
                                    ? 'text-[#1B4332]'
                                    : 'text-red-700'
                                }`}
                              >
                                {lotPerf.gdp.gdpKgDia.toFixed(2)} kg/d
                              </div>
                              <div className="text-[11px] text-[#52665A]">
                                {lotPerf.gdp.rendimientoPct !== null
                                  ? `${lotPerf.gdp.rendimientoPct >= 0 ? '+' : ''}${lotPerf.gdp.rendimientoPct.toFixed(1)}%`
                                  : ''}{' '}
                                · {lotPerf.origen}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[#6B7D72]">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {formatCurrency(lote.precioKg)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          <div>{formatCurrency(lote.fleteComision)}</div>
                          <div className="text-[11px] font-sans font-normal text-[#52665A]">
                            {formatCurrency(fletePorCab)} / cab.
                          </div>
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

        {/* Vista Nueva Pestaña Ventas (Menús dinámicos Persona -> Lote -> ID/Arete + Dashboard en vivo) */}
        {subTab === 'ventas' && (() => {
          const activeIntegranteId =
            integrantes.some((i) => i.id === ventaForm.integranteId)
              ? ventaForm.integranteId
              : integrantes[0]?.id ?? '';
          const lotsForSelectedInteg = lotesPropios.filter(
            (l) => l.integranteId === activeIntegranteId
          );
          const currentLot =
            lotsForSelectedInteg.find((l) => l.id === ventaForm.loteId) ??
            lotsForSelectedInteg[0];

          const lotAnimals = currentLot
            ? animalesPropios.filter((a) => a.loteId === currentLot.id)
            : [];
          const enHotelAnimals = lotAnimals.filter(
            (a) => a.estado === 'En Hotel'
          );
          const soldOrBajaAnimals = lotAnimals.filter(
            (a) => a.estado !== 'En Hotel'
          );

          const effectiveAnimalMode: 'single' | 'manual' | 'batch' =
            ventaForm.animalMode === 'single' &&
            !lotAnimals.some((a) => a.id === ventaForm.selectedAnimalId)
              ? enHotelAnimals.length > 0
                ? 'single'
                : 'batch'
              : ventaForm.animalMode;

          const effectiveSelectedAnimalId =
            effectiveAnimalMode === 'single'
              ? lotAnimals.some((a) => a.id === ventaForm.selectedAnimalId)
                ? ventaForm.selectedAnimalId
                : enHotelAnimals[0]?.id ?? ''
              : '';

          const selectAnimalValue =
            effectiveAnimalMode === 'batch'
              ? '__BATCH__'
              : effectiveAnimalMode === 'manual'
              ? '__MANUAL__'
              : effectiveSelectedAnimalId || '__BATCH__';

          const matchedSingleAnimal =
            effectiveAnimalMode === 'single'
              ? lotAnimals.find((a) => a.id === effectiveSelectedAnimalId)
              : effectiveAnimalMode === 'manual' &&
                ventaForm.manualAnimalId.trim()
              ? lotAnimals.find(
                  (a) =>
                    a.id.toLowerCase() ===
                    ventaForm.manualAnimalId.trim().toLowerCase()
                )
              : undefined;

          const projectedCabezas = currentLot
            ? ventaForm.modoAcumulacion === 'sumar'
              ? Math.min(
                  currentLot.cabezas,
                  currentLot.cabezasVendidas + ventaForm.cabezasVendidas
                )
              : Math.min(currentLot.cabezas, ventaForm.cabezasVendidas)
            : 0;

          const projectedIngreso = currentLot
            ? ventaForm.modoAcumulacion === 'sumar'
              ? currentLot.ingresoNetoVenta + ventaForm.ingresoNetoVenta
              : ventaForm.ingresoNetoVenta
            : 0;

          const projectedUtilidad = currentLot
            ? projectedIngreso - currentLot.costoTotalPuesto
            : 0;
          const gastosCurrentLot = currentLot
            ? gastosPorLoteMap.get(currentLot.id) ?? 0
            : 0;
          const disponiblesLote = currentLot
            ? Math.max(0, currentLot.cabezas - currentLot.cabezasVendidas)
            : 0;
          const precioPromedioCabeza =
            ventaForm.cabezasVendidas > 0 && ventaForm.ingresoNetoVenta > 0
              ? Math.round(ventaForm.ingresoNetoVenta / ventaForm.cabezasVendidas)
              : 0;

          const estimatedKgThisSale =
            matchedSingleAnimal
              ? matchedSingleAnimal.pesoIngresoKg
              : effectiveAnimalMode === 'batch' &&
                ventaForm.batchSelectedIds.length > 0
              ? ventaForm.batchSelectedIds.reduce(
                  (sum, id) =>
                    sum +
                    (lotAnimals.find((a) => a.id === id)?.pesoIngresoKg ?? 0),
                  0
                )
              : currentLot && currentLot.cabezas > 0
              ? Math.round(
                  (currentLot.pesoTotalKg / currentLot.cabezas) *
                    Math.max(1, ventaForm.cabezasVendidas)
                )
              : 0;

          const saleGdpPreview =
            currentLot &&
            ventaForm.pesoSalidaKg > 0 &&
            estimatedKgThisSale > 0
              ? calcGdpInfo(
                  estimatedKgThisSale,
                  ventaForm.pesoSalidaKg,
                  matchedSingleAnimal?.fechaIngreso ?? currentLot.fechaCompra,
                  ventaForm.fechaVenta,
                  Math.max(1, ventaForm.cabezasVendidas)
                )
              : null;

          return (
            <div className="p-5 space-y-6">
              {lotesPropios.length === 0 ? (
                <div className="p-8 text-center space-y-3 border border-dashed border-[#CBD7CE] rounded-lg bg-[#FAFBF9]">
                  <p className="text-sm font-medium text-[#2D4236]">
                    Primero registra al menos un lote en la pestaña Lotes para poder registrar ventas.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSubTab('lotes')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#40916C] text-white hover:bg-[#2D6A4F] cursor-pointer"
                  >
                    <Layers className="w-4 h-4" />
                    <span>Ir a Lotes</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  {/* Formulario de Venta con menús dinámicos */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!currentLot) return;

                      const selectedIds: string[] = [];
                      if (
                        effectiveAnimalMode === 'single' &&
                        effectiveSelectedAnimalId.trim()
                      ) {
                        selectedIds.push(effectiveSelectedAnimalId.trim());
                      } else if (
                        effectiveAnimalMode === 'manual' &&
                        ventaForm.manualAnimalId.trim()
                      ) {
                        selectedIds.push(ventaForm.manualAnimalId.trim());
                      } else if (
                        effectiveAnimalMode === 'batch' &&
                        ventaForm.batchSelectedIds.length > 0
                      ) {
                        selectedIds.push(...ventaForm.batchSelectedIds);
                      }

                      onRegisterVenta({
                        loteId: currentLot.id,
                        modoAcumulacion: ventaForm.modoAcumulacion,
                        cabezasVendidas: Math.max(0, ventaForm.cabezasVendidas),
                        pesoSalidaKg: Math.max(0, ventaForm.pesoSalidaKg),
                        precioVentaKg: Math.max(0, ventaForm.precioVentaKg),
                        ingresoNetoVenta: Math.max(0, ventaForm.ingresoNetoVenta),
                        fechaVenta: ventaForm.fechaVenta || undefined,
                        comprador: ventaForm.comprador.trim() || undefined,
                        observaciones: ventaForm.observaciones.trim() || undefined,
                        selectedAnimalIds: selectedIds,
                        autoMarcarCantidad:
                          effectiveAnimalMode === 'batch' &&
                          ventaForm.marcarAnimalesVendidos,
                        crearFichaSiNoExiste:
                          effectiveAnimalMode === 'manual' &&
                          ventaForm.crearFichaSiNoExiste,
                      });

                      // Preparar el formulario para la siguiente venta del mismo lote
                      const soldLower = new Set(
                        selectedIds.map((id) => id.toLowerCase())
                      );
                      const remainingHotel = enHotelAnimals.filter(
                        (a) => !soldLower.has(a.id.toLowerCase())
                      );
                      if (
                        effectiveAnimalMode === 'single' &&
                        remainingHotel.length > 0
                      ) {
                        setVentaForm((prev) => ({
                          ...prev,
                          integranteId: activeIntegranteId,
                          loteId: currentLot.id,
                          animalMode: 'single',
                          selectedAnimalId: remainingHotel[0].id,
                          manualAnimalId: '',
                          batchSelectedIds: [],
                          modoAcumulacion: 'sumar',
                          cabezasVendidas: 1,
                          pesoSalidaKg: 0,
                          precioVentaKg: 0,
                          manualIngreso: false,
                          ingresoNetoVenta: 0,
                          observaciones: '',
                        }));
                      } else {
                        setVentaForm((prev) => ({
                          ...prev,
                          integranteId: activeIntegranteId,
                          loteId: currentLot.id,
                          manualAnimalId: '',
                          batchSelectedIds: [],
                          pesoSalidaKg: 0,
                          precioVentaKg: 0,
                          manualIngreso: false,
                          ingresoNetoVenta: 0,
                          observaciones: '',
                        }));
                      }
                    }}
                    className="lg:col-span-7 bg-[#FAFBF9] border border-[#D4DFD7] rounded-lg p-5 space-y-4 text-sm"
                  >
                    <div className="flex items-center justify-between border-b border-[#E4EBE6] pb-3">
                      <div>
                        <h2 className="text-base font-bold text-[#1B4332]">
                          Registrar Venta de Ganado Propio
                        </h2>
                        <p className="text-xs text-[#52665A] mt-0.5">
                          Elige la persona, su lote y el ID / Arete; el animal pasará automáticamente a estado Vendido en Inventario Individual.
                        </p>
                      </div>
                    </div>

                    {/* Menú 1: Persona / Integrante */}
                    <div>
                      <label
                        htmlFor="ventas-tab-integrante"
                        className="block text-xs font-semibold text-[#1B4332] mb-1"
                      >
                        Persona / Integrante Registrado *
                      </label>
                      <select
                        id="ventas-tab-integrante"
                        value={activeIntegranteId}
                        onChange={(e) => {
                          const nextIntegId = e.target.value;
                          const nextLots = lotesPropios.filter(
                            (l) => l.integranteId === nextIntegId
                          );
                          const nextLot = nextLots[0];
                          if (nextLot) {
                            const defaults = createVentaFormForLot(
                              nextLot,
                              animalesPropios
                            );
                            setVentaForm({
                              ...defaults,
                              fechaVenta: ventaForm.fechaVenta,
                            });
                          } else {
                            setVentaForm({
                              ...ventaForm,
                              integranteId: nextIntegId,
                              loteId: '',
                              selectedAnimalId: '',
                              manualAnimalId: '',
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
                            <option key={integ.id} value={integ.id}>
                              {integ.id} — {integ.nombre} ({countLots}{' '}
                              {countLots === 1 ? 'lote' : 'lotes'})
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    {!currentLot ? (
                      <div className="p-4 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-900">
                        La persona seleccionada aún no tiene lotes registrados en la pestaña Lotes.
                      </div>
                    ) : (
                      <>
                        {/* Dos menús dinámicos: Lote de la persona + ID / Arete del animal */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label
                              htmlFor="ventas-tab-lote"
                              className="block text-xs font-semibold text-[#1B4332] mb-1"
                            >
                              Lote de la persona *
                            </label>
                            <select
                              id="ventas-tab-lote"
                              value={currentLot.id}
                              onChange={(e) => {
                                const chosenLot = lotsForSelectedInteg.find(
                                  (l) => l.id === e.target.value
                                );
                                if (!chosenLot) return;
                                const defaults = createVentaFormForLot(
                                  chosenLot,
                                  animalesPropios
                                );
                                setVentaForm({
                                  ...defaults,
                                  fechaVenta: ventaForm.fechaVenta,
                                });
                              }}
                              className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#40916C]"
                            >
                              {lotsForSelectedInteg.map((l) => {
                                const disp = Math.max(
                                  0,
                                  l.cabezas - l.cabezasVendidas
                                );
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
                              htmlFor="ventas-tab-animal"
                              className="block text-xs font-semibold text-[#1B4332] mb-1"
                            >
                              ID / Arete del animal *
                            </label>
                            <select
                              id="ventas-tab-animal"
                              value={selectAnimalValue}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val === '__BATCH__') {
                                  setVentaForm({
                                    ...ventaForm,
                                    integranteId: activeIntegranteId,
                                    loteId: currentLot.id,
                                    animalMode: 'batch',
                                    selectedAnimalId: '',
                                    manualAnimalId: '',
                                    cabezasVendidas: Math.max(
                                      1,
                                      currentLot.cabezas -
                                        currentLot.cabezasVendidas
                                    ),
                                  });
                                } else if (val === '__MANUAL__') {
                                  setVentaForm({
                                    ...ventaForm,
                                    integranteId: activeIntegranteId,
                                    loteId: currentLot.id,
                                    animalMode: 'manual',
                                    selectedAnimalId: '',
                                    batchSelectedIds: [],
                                    cabezasVendidas: 1,
                                    modoAcumulacion: 'sumar',
                                  });
                                } else {
                                  setVentaForm({
                                    ...ventaForm,
                                    integranteId: activeIntegranteId,
                                    loteId: currentLot.id,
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

                        {/* Campo libre si elige escribir ID / Arete manualmente */}
                        {effectiveAnimalMode === 'manual' && (
                          <div className="p-3 rounded-md bg-white border border-[#B7E4C7] space-y-2">
                            <label
                              htmlFor="ventas-tab-manual-arete"
                              className="block text-xs font-semibold text-[#1B4332]"
                            >
                              Escribe el ID o Arete del animal vendido *
                            </label>
                            <input
                              id="ventas-tab-manual-arete"
                              type="text"
                              required
                              list="ventas-tab-aretes-sugeridos"
                              value={ventaForm.manualAnimalId}
                              onChange={(e) =>
                                setVentaForm({
                                  ...ventaForm,
                                  manualAnimalId: e.target.value,
                                })
                              }
                              placeholder={`Ej: ${currentLot.id.replace(/[^A-Za-z0-9]/g, '').slice(0, 4)}-01`}
                              className="w-full px-3 py-2 text-sm font-mono border border-[#40916C] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#40916C]"
                            />
                            <datalist id="ventas-tab-aretes-sugeridos">
                              {lotAnimals.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.raza} ({a.estado})
                                </option>
                              ))}
                            </datalist>
                            {!matchedSingleAnimal &&
                              ventaForm.manualAnimalId.trim() !== '' && (
                                <label className="flex items-center gap-2 text-xs text-[#3C5145] cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={ventaForm.crearFichaSiNoExiste}
                                    onChange={(e) =>
                                      setVentaForm({
                                        ...ventaForm,
                                        crearFichaSiNoExiste: e.target.checked,
                                      })
                                    }
                                  />
                                  <span>
                                    Si este arete no existe en Inventario Individual,
                                    crearlo automáticamente en estado{' '}
                                    <strong>Vendido</strong>.
                                  </span>
                                </label>
                              )}
                          </div>
                        )}

                        {/* Confirmación visual del estado que quedará en Inventario Individual */}
                        {(effectiveAnimalMode === 'single' ||
                          effectiveAnimalMode === 'manual') &&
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
                                  ya figura como <strong>Vendido</strong> en
                                  Inventario Individual.
                                </span>
                              ) : (
                                <span>
                                  Al guardar, el animal{' '}
                                  <strong className="font-mono">
                                    {matchedSingleAnimal.id}
                                  </strong>{' '}
                                  ({matchedSingleAnimal.raza},{' '}
                                  {matchedSingleAnimal.pesoIngresoKg} kg) pasará
                                  automáticamente a estado <strong>Vendido</strong>{' '}
                                  en Inventario Individual.
                                </span>
                              )}
                            </div>
                          )}

                        {/* Modo de acumulación si el lote ya tiene ventas */}
                        {(currentLot.cabezasVendidas > 0 ||
                          currentLot.ingresoNetoVenta > 0) && (
                          <div className="flex flex-wrap items-center gap-3 text-xs bg-white border border-[#E4EBE6] rounded-md px-3 py-2">
                            <span className="font-semibold text-[#1B4332]">
                              Modo de venta:
                            </span>
                            <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#3C5145]">
                              <input
                                type="radio"
                                name="ventasTabModoAcumulacion"
                                checked={ventaForm.modoAcumulacion === 'sumar'}
                                onChange={() =>
                                  setVentaForm({
                                    ...ventaForm,
                                    modoAcumulacion: 'sumar',
                                  })
                                }
                              />
                              <span>Sumar al acumulado del lote</span>
                            </label>
                            <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#3C5145]">
                              <input
                                type="radio"
                                name="ventasTabModoAcumulacion"
                                checked={
                                  ventaForm.modoAcumulacion === 'reemplazar'
                                }
                                onChange={() =>
                                  setVentaForm({
                                    ...ventaForm,
                                    modoAcumulacion: 'reemplazar',
                                  })
                                }
                              />
                              <span>Reemplazar total del lote</span>
                            </label>
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                              Cabezas en esta venta *
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={currentLot.cabezas}
                              required
                              value={ventaForm.cabezasVendidas}
                              onChange={(e) =>
                                setVentaForm({
                                  ...ventaForm,
                                  cabezasVendidas: Math.min(
                                    currentLot.cabezas,
                                    Math.max(0, Number(e.target.value) || 0)
                                  ),
                                })
                              }
                              className="w-full px-3 py-2 text-sm font-mono border border-[#CBD7CE] rounded-md bg-white"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                              Fecha de Venta *
                            </label>
                            <input
                              type="date"
                              required
                              value={ventaForm.fechaVenta}
                              onChange={(e) =>
                                setVentaForm({
                                  ...ventaForm,
                                  fechaVenta: e.target.value,
                                })
                              }
                              className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                              Peso de Salida (kg) *
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="0.1"
                              value={ventaForm.pesoSalidaKg}
                              onChange={(e) => {
                                const peso = Math.max(
                                  0,
                                  Number(e.target.value) || 0
                                );
                                setVentaForm((prev) => ({
                                  ...prev,
                                  pesoSalidaKg: peso,
                                  ingresoNetoVenta: prev.manualIngreso
                                    ? prev.ingresoNetoVenta
                                    : Math.round(peso * prev.precioVentaKg),
                                }));
                              }}
                              className="w-full px-3 py-2 text-sm font-mono border border-[#CBD7CE] rounded-md bg-white"
                            />
                            <p className="text-[11px] text-[#52665A] mt-0.5 tabular-nums">
                              Ingreso ref.: {formatKg(estimatedKgThisSale)}
                            </p>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                              Precio / kg de Venta ($) *
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={ventaForm.precioVentaKg}
                              onChange={(e) => {
                                const precio = Math.max(
                                  0,
                                  Number(e.target.value) || 0
                                );
                                setVentaForm((prev) => ({
                                  ...prev,
                                  precioVentaKg: precio,
                                  ingresoNetoVenta: prev.manualIngreso
                                    ? prev.ingresoNetoVenta
                                    : Math.round(prev.pesoSalidaKg * precio),
                                }));
                              }}
                              className="w-full px-3 py-2 text-sm font-mono border border-[#CBD7CE] rounded-md bg-white"
                            />
                            <p className="text-[11px] text-[#52665A] mt-0.5">
                              Peso × Precio/kg
                            </p>
                          </div>

                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="text-xs font-semibold text-[#1B4332]">
                                Ingreso Neto ($) *
                              </label>
                              <label className="inline-flex items-center gap-1 text-[11px] text-[#52665A] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={ventaForm.manualIngreso}
                                  onChange={(e) => {
                                    const manual = e.target.checked;
                                    setVentaForm((prev) => ({
                                      ...prev,
                                      manualIngreso: manual,
                                      ingresoNetoVenta: manual
                                        ? prev.ingresoNetoVenta
                                        : Math.round(
                                            prev.pesoSalidaKg * prev.precioVentaKg
                                          ),
                                    }));
                                  }}
                                />
                                <span>Manual</span>
                              </label>
                            </div>
                            <input
                              type="number"
                              min={0}
                              required
                              disabled={!ventaForm.manualIngreso}
                              value={ventaForm.ingresoNetoVenta}
                              onChange={(e) =>
                                setVentaForm({
                                  ...ventaForm,
                                  ingresoNetoVenta: Math.max(
                                    0,
                                    Number(e.target.value) || 0
                                  ),
                                })
                              }
                              className="w-full px-3 py-2 text-sm font-mono font-semibold border border-[#CBD7CE] rounded-md bg-white disabled:bg-[#EDF7EF] disabled:text-[#1B4332]"
                            />
                            <p className="text-[11px] text-[#52665A] mt-0.5">
                              {ventaForm.manualIngreso
                                ? 'Valor manual'
                                : 'Calculado automáticamente'}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                              Comprador (opcional)
                            </label>
                            <input
                              type="text"
                              value={ventaForm.comprador}
                              onChange={(e) =>
                                setVentaForm({
                                  ...ventaForm,
                                  comprador: e.target.value,
                                })
                              }
                              placeholder="Nombre del comprador o subasta"
                              className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                              Observaciones de venta (opcional)
                            </label>
                            <input
                              type="text"
                              value={ventaForm.observaciones}
                              onChange={(e) =>
                                setVentaForm({
                                  ...ventaForm,
                                  observaciones: e.target.value,
                                })
                              }
                              placeholder="Ej. Báscula finca, pago contado..."
                              className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white"
                            />
                          </div>
                        </div>

                        {/* Selección múltiple o automática cuando vende por lote / cantidad */}
                        {effectiveAnimalMode === 'batch' &&
                          enHotelAnimals.length > 0 && (
                            <div className="space-y-2 p-3 rounded-md bg-white border border-[#E4EBE6]">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold text-[#1B4332]">
                                  Aretes a marcar como Vendido en Inventario Individual
                                </span>
                                {ventaForm.batchSelectedIds.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setVentaForm({
                                        ...ventaForm,
                                        batchSelectedIds: [],
                                      })
                                    }
                                    className="text-[11px] text-[#40916C] hover:underline cursor-pointer"
                                  >
                                    Limpiar selección (
                                    {ventaForm.batchSelectedIds.length})
                                  </button>
                                )}
                              </div>

                              <div className="max-h-28 overflow-y-auto grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-xs">
                                {enHotelAnimals.map((a) => {
                                  const checked =
                                    ventaForm.batchSelectedIds.includes(a.id);
                                  return (
                                    <label
                                      key={a.id}
                                      className={`flex items-center gap-1.5 px-2 py-1 rounded border cursor-pointer ${
                                        checked
                                          ? 'bg-[#D8F3DC] border-[#40916C] text-[#1B4332] font-semibold'
                                          : 'bg-[#FAFBF9] border-[#CBD7CE] text-[#3C5145]'
                                      }`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={(e) => {
                                          const nextIds = e.target.checked
                                            ? [
                                                ...ventaForm.batchSelectedIds,
                                                a.id,
                                              ]
                                            : ventaForm.batchSelectedIds.filter(
                                                (id) => id !== a.id
                                              );
                                          setVentaForm({
                                            ...ventaForm,
                                            batchSelectedIds: nextIds,
                                            cabezasVendidas:
                                              nextIds.length > 0
                                                ? nextIds.length
                                                : ventaForm.cabezasVendidas,
                                          });
                                        }}
                                      />
                                      <span className="font-mono truncate">
                                        {a.id}
                                      </span>
                                    </label>
                                  );
                                })}
                              </div>

                              {ventaForm.batchSelectedIds.length === 0 && (
                                <label className="flex items-center gap-2 text-xs text-[#3C5145] cursor-pointer pt-1">
                                  <input
                                    type="checkbox"
                                    checked={ventaForm.marcarAnimalesVendidos}
                                    onChange={(e) =>
                                      setVentaForm({
                                        ...ventaForm,
                                        marcarAnimalesVendidos: e.target.checked,
                                      })
                                    }
                                  />
                                  <span>
                                    Marcar automáticamente{' '}
                                    {ventaForm.cabezasVendidas} animal(es)
                                    &quot;En Hotel&quot; como &quot;Vendido&quot;
                                  </span>
                                </label>
                              )}
                            </div>
                          )}

                        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#E4EBE6]">
                          <button
                            type="submit"
                            className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold rounded-md bg-[#40916C] hover:bg-[#2D6A4F] text-white cursor-pointer"
                          >
                            <DollarSign className="w-3.5 h-3.5" />
                            <span>Guardar Venta</span>
                          </button>
                        </div>
                      </>
                    )}
                  </form>

                  {/* Dashboard en vivo: Precio de Venta + Costo Puesto + Utilidad Neta Proyectada */}
                  <div className="lg:col-span-5 space-y-4">
                    <div className="bg-white border border-[#D4DFD7] rounded-lg p-5 space-y-4">
                      <div className="flex items-center justify-between border-b border-[#E4EBE6] pb-3">
                        <h3 className="text-sm font-bold text-[#1B4332]">
                          Dashboard de Venta y Utilidad Neta
                        </h3>
                        {currentLot && (
                          <span className="px-2 py-0.5 text-[11px] font-mono font-semibold rounded bg-[#D8F3DC] text-[#1B4332]">
                            {currentLot.id}
                          </span>
                        )}
                      </div>

                      {currentLot ? (
                        <>
                          {/* KPI Precio de Venta actual */}
                          <div className="grid grid-cols-2 gap-3">
                            <div className="p-3 rounded-md bg-[#FAFBF9] border border-[#E4EBE6]">
                              <p className="text-[11px] font-medium text-[#52665A]">
                                Precio / Ingreso de esta Venta
                              </p>
                              <p className="text-lg font-bold font-mono text-[#1B4332] mt-1 tabular-nums">
                                {formatCurrency(ventaForm.ingresoNetoVenta)}
                              </p>
                              <p className="text-[11px] text-[#52665A] mt-0.5 tabular-nums">
                                {precioPromedioCabeza > 0
                                  ? `${formatCurrency(precioPromedioCabeza)} / cab.`
                                  : 'Ingresa el valor neto'}
                              </p>
                            </div>

                            <div className="p-3 rounded-md bg-[#FAFBF9] border border-[#E4EBE6]">
                              <p className="text-[11px] font-medium text-[#52665A]">
                                Peso de Salida / Precio kg
                              </p>
                              <p className="text-lg font-bold font-mono text-[#1B4332] mt-1 tabular-nums">
                                {ventaForm.pesoSalidaKg > 0
                                  ? formatKg(ventaForm.pesoSalidaKg)
                                  : estimatedKgThisSale > 0 &&
                                    ventaForm.ingresoNetoVenta > 0
                                  ? `${formatCurrency(
                                      Math.round(
                                        ventaForm.ingresoNetoVenta /
                                          estimatedKgThisSale
                                      )
                                    )}/kg`
                                  : '—'}
                              </p>
                              <p className="text-[11px] text-[#52665A] mt-0.5 tabular-nums">
                                {ventaForm.precioVentaKg > 0
                                  ? `${formatCurrency(ventaForm.precioVentaKg)}/kg`
                                  : ventaForm.pesoSalidaKg > 0 &&
                                    ventaForm.ingresoNetoVenta > 0
                                  ? `${formatCurrency(
                                      Math.round(
                                        ventaForm.ingresoNetoVenta /
                                          ventaForm.pesoSalidaKg
                                      )
                                    )}/kg`
                                  : `Base ingreso: ${formatKg(estimatedKgThisSale)}`}
                              </p>
                            </div>
                          </div>

                          {/* Desglose del Lote */}
                          <div className="p-3.5 rounded-md bg-[#F7FAF8] border border-[#E4EBE6] text-xs space-y-2 tabular-nums">
                            <div className="flex justify-between">
                              <span className="text-[#52665A]">Titular:</span>
                              <strong className="text-[#111C16]">
                                {integranteMap.get(currentLot.integranteId)
                                  ?.nombre ?? currentLot.integranteId}
                              </strong>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-[#52665A]">
                                Estado del lote ({currentLot.cabezas} cab.):
                              </span>
                              <strong className="text-[#111C16]">
                                {currentLot.cabezasVendidas} vendidas ·{' '}
                                {disponiblesLote} disponibles
                              </strong>
                            </div>
                            {ventaForm.pesoSalidaKg > 0 && (
                              <>
                                <div className="flex justify-between">
                                  <span className="text-[#52665A]">
                                    Kilos ganados (Salida - Ingreso):
                                  </span>
                                  <strong
                                    className={`font-mono ${
                                      ventaForm.pesoSalidaKg -
                                        estimatedKgThisSale >=
                                      0
                                        ? 'text-[#1B4332]'
                                        : 'text-red-700'
                                    }`}
                                  >
                                    {formatKg(
                                      ventaForm.pesoSalidaKg -
                                        estimatedKgThisSale
                                    )}
                                  </strong>
                                </div>
                                {saleGdpPreview && (
                                  <div className="flex justify-between">
                                    <span className="text-[#52665A]">
                                      GDP / Rendimiento ({saleGdpPreview.dias} d):
                                    </span>
                                    <strong className="font-mono text-[#1B4332]">
                                      {saleGdpPreview.gdpKgDia !== null
                                        ? `${saleGdpPreview.gdpKgDia.toFixed(2)} kg/d (${saleGdpPreview.gdpGramosDia} g/d)`
                                        : '—'}
                                      {saleGdpPreview.rendimientoPct !== null
                                        ? ` · ${saleGdpPreview.rendimientoPct >= 0 ? '+' : ''}${saleGdpPreview.rendimientoPct.toFixed(1)}%`
                                        : ''}
                                    </strong>
                                  </div>
                                )}
                              </>
                            )}
                            <div className="flex justify-between">
                              <span className="text-[#52665A]">
                                Costo Total Puesto del lote:
                              </span>
                              <strong className="font-mono text-[#1B4332]">
                                {formatCurrency(currentLot.costoTotalPuesto)}
                              </strong>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-[#52665A]">
                                Ingreso ya acumulado:
                              </span>
                              <strong className="font-mono text-[#1B4332]">
                                {formatCurrency(currentLot.ingresoNetoVenta)}
                              </strong>
                            </div>
                            {gastosCurrentLot > 0 && (
                              <div className="flex justify-between">
                                <span className="text-[#52665A]">
                                  Gastos / Sanidad del lote:
                                </span>
                                <strong className="font-mono text-[#3C5145]">
                                  {formatCurrency(gastosCurrentLot)}
                                </strong>
                              </div>
                            )}
                          </div>

                          {/* Proyección Ingreso - Costo Puesto */}
                          <div className="p-4 rounded-md bg-[#EDF7EF] border border-[#B7E4C7] space-y-2 tabular-nums">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-[#3C5145]">
                                Total vendido proyectado:
                              </span>
                              <strong className="font-mono text-[#1B4332]">
                                {projectedCabezas}/{currentLot.cabezas} cab. ·{' '}
                                {formatCurrency(projectedIngreso)}
                              </strong>
                            </div>
                            <div className="flex items-center justify-between pt-2 border-t border-[#CBEAD3]">
                              <span className="text-xs font-semibold text-[#1B4332]">
                                Utilidad Neta proyectada (Ingreso - Costo Puesto):
                              </span>
                              <strong
                                className={`font-mono text-base ${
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
                            {gastosCurrentLot > 0 &&
                              (projectedCabezas > 0 || projectedIngreso > 0) && (
                                <div className="flex items-center justify-between text-[11px] text-[#3C5145]">
                                  <span>Utilidad neta tras gastos del lote:</span>
                                  <strong className="font-mono">
                                    {formatCurrency(
                                      projectedUtilidad - gastosCurrentLot
                                    )}
                                  </strong>
                                </div>
                              )}
                          </div>
                        </>
                      ) : (
                        <p className="text-xs text-[#52665A]">
                          Selecciona una persona con lotes para ver el cálculo en vivo.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Historial Detallado de Ventas Parciales por Arete (Exportable a Excel/CSV) */}
              <div className="border border-[#D4DFD7] rounded-lg overflow-hidden">
                <div className="px-4 py-2.5 bg-[#FAFBF9] border-b border-[#E4EBE6] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-[#1B4332]">
                      Historial Detallado de Ventas Parciales por Arete ({filteredVentas.length})
                    </h3>
                    <p className="text-[11px] text-[#52665A]">
                      Cada registro se guarda automáticamente e incluye hoja dedicada &quot;Ventas_Detalle&quot; al exportar a Excel.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onExportCsv('ventas')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-[#CBD7CE] bg-white hover:bg-[#EDF7EF] text-[#1B4332] cursor-pointer"
                    >
                      <Download className="w-3 h-3 text-[#40916C]" />
                      <span>CSV Ventas</span>
                    </button>
                    <button
                      type="button"
                      onClick={onExportXlsx}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded bg-[#40916C] hover:bg-[#2D6A4F] text-white cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3 h-3" />
                      <span>Excel (.xlsx)</span>
                    </button>
                  </div>
                </div>

                {filteredVentas.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#52665A]">
                    Aún no hay ventas parciales registradas en el historial para los filtros actuales. Usa el formulario superior para registrar una venta.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#EDF7EF] text-[#1B4332] border-b border-[#D4DFD7]">
                          <th className="py-2 px-3 font-semibold whitespace-nowrap">ID Venta</th>
                          <th className="py-2 px-3 font-semibold whitespace-nowrap">Fecha</th>
                          <th className="py-2 px-3 font-semibold whitespace-nowrap">Integrante</th>
                          <th className="py-2 px-3 font-semibold whitespace-nowrap">Lote</th>
                          <th className="py-2 px-3 font-semibold whitespace-nowrap">Arete / Detalle</th>
                          <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">Cab.</th>
                          <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">Peso Salida</th>
                          <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">Precio/kg</th>
                          <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">GDP / Rend.</th>
                          <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">Ingreso Neto</th>
                          <th className="py-2 px-3 font-semibold whitespace-nowrap">Comprador</th>
                          <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">Acción</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8EFEA]">
                        {filteredVentas.map((v) => {
                          const integ = integranteMap.get(v.integranteId);
                          const lote = lotePropioMap.get(v.loteId);
                          const matchedAnimals = v.animalIds
                            .map((id) =>
                              animalesPropios.find(
                                (a) =>
                                  a.loteId === v.loteId &&
                                  a.id.toLowerCase() === id.toLowerCase()
                              )
                            )
                            .filter((a): a is AnimalPropio => Boolean(a));
                          const baseKg =
                            matchedAnimals.length > 0
                              ? matchedAnimals.reduce(
                                  (sum, a) => sum + a.pesoIngresoKg,
                                  0
                                )
                              : lote && lote.cabezas > 0
                              ? Math.round(
                                  (lote.pesoTotalKg / lote.cabezas) *
                                    Math.max(1, v.cabezas)
                                )
                              : 0;
                          const baseFecha =
                            matchedAnimals.length === 1
                              ? matchedAnimals[0].fechaIngreso
                              : lote?.fechaCompra ?? '';
                          const saleGdp =
                            v.pesoSalidaKg > 0 && baseKg > 0 && baseFecha
                              ? calcGdpInfo(
                                  baseKg,
                                  v.pesoSalidaKg,
                                  baseFecha,
                                  v.fecha,
                                  Math.max(1, v.cabezas)
                                )
                              : null;
                          const costoProp =
                            lote && lote.cabezas > 0
                              ? Math.round(
                                  (lote.costoTotalPuesto / lote.cabezas) *
                                    Math.max(1, v.cabezas)
                                )
                              : 0;
                          const rowDrag = ventasDrag.getItemDragProps(v.id);

                          return (
                            <tr
                              key={v.id}
                              draggable={rowDrag.draggable}
                              onDragStart={rowDrag.onDragStart}
                              onDragOver={rowDrag.onDragOver}
                              onDragLeave={rowDrag.onDragLeave}
                              onDrop={rowDrag.onDrop}
                              onDragEnd={rowDrag.onDragEnd}
                              className={`hover:bg-[#F7FAF8] transition-colors ${rowDrag.indicatorClassName}`}
                            >
                              <td className="py-2 px-3 font-mono font-semibold text-[#1B4332] whitespace-nowrap">
                                <div className="flex items-center gap-1.5">
                                  {ventasDrag.canDrag && (
                                    <span
                                      title="Arrastra para mover arriba o abajo"
                                      className="text-[#7A8F82] hover:text-[#1B4332] cursor-grab active:cursor-grabbing shrink-0"
                                    >
                                      <GripVertical className="w-3.5 h-3.5" />
                                    </span>
                                  )}
                                  <span>{v.id}</span>
                                </div>
                              </td>
                              <td className="py-2 px-3 tabular-nums text-[#3C5145] whitespace-nowrap">
                                {v.fecha}
                              </td>
                              <td className="py-2 px-3 text-[#111C16] whitespace-nowrap">
                                {integ?.nombre ?? v.integranteId}
                              </td>
                              <td className="py-2 px-3 font-mono text-[#3C5145] whitespace-nowrap">
                                {v.loteId}
                              </td>
                              <td className="py-2 px-3 font-mono text-[#1B4332]">
                                {v.areteDetalle}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums">
                                {v.cabezas}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums">
                                {v.pesoSalidaKg > 0 ? formatKg(v.pesoSalidaKg) : '—'}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums">
                                {v.precioVentaKg > 0
                                  ? formatCurrency(v.precioVentaKg)
                                  : '—'}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                                {saleGdp && saleGdp.gdpKgDia !== null ? (
                                  <div>
                                    <div className="font-semibold text-[#1B4332]">
                                      {saleGdp.gdpKgDia.toFixed(2)} kg/d
                                    </div>
                                    <div className="text-[11px] text-[#52665A]">
                                      {saleGdp.rendimientoPct !== null
                                        ? `${saleGdp.rendimientoPct >= 0 ? '+' : ''}${saleGdp.rendimientoPct.toFixed(1)}%`
                                        : ''}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-[#6B7D72]">—</span>
                                )}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-[#1B4332]">
                                {formatCurrency(v.ingresoNeto)}
                              </td>
                              <td className="py-2 px-3 text-[#3C5145] whitespace-nowrap">
                                {v.comprador || '—'}
                              </td>
                              <td className="py-2 px-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenReceipt({
                                        kind: 'venta_propio',
                                        folio: v.id,
                                        fechaVenta: v.fecha,
                                        propietarioId: v.integranteId,
                                        propietarioNombre:
                                          integ?.nombre ?? v.integranteId,
                                        parentesco:
                                          integ?.tipoParentesco ?? 'Propio',
                                        loteId: v.loteId,
                                        categoria:
                                          lote?.categoria ?? 'Ganado Propio',
                                        fechaIngreso: baseFecha || v.fecha,
                                        areteDetalle: v.areteDetalle,
                                        cabezas: v.cabezas,
                                        pesoIngresoBaseKg: baseKg,
                                        pesoSalidaKg: v.pesoSalidaKg,
                                        precioVentaKg: v.precioVentaKg,
                                        ingresoNeto: v.ingresoNeto,
                                        costoPuestoProporcional: costoProp,
                                        gastosLoteTotal:
                                          gastosPorLoteMap.get(v.loteId) ?? 0,
                                        comprador: v.comprador,
                                        observaciones: v.observaciones,
                                      })
                                    }
                                    title="Ver comprobante imprimible / guardar PDF"
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded bg-[#EDF7EF] hover:bg-[#D8F3DC] text-[#1B4332] border border-[#B7E4C7] cursor-pointer"
                                  >
                                    <Printer className="w-3 h-3" />
                                    <span>PDF</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmDelete({
                                        type: 'venta',
                                        id: v.id,
                                        label: `${v.id} (${v.areteDetalle} — ${formatCurrency(
                                          v.ingresoNeto
                                        )})`,
                                      })
                                    }
                                    title="Eliminar venta y revertir en lote e inventario"
                                    className="p-1 rounded text-[#6B7D72] hover:bg-red-50 hover:text-red-700 cursor-pointer"
                                    aria-label={`Eliminar venta ${v.id}`}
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
                        <tr className="bg-[#EDF7EF] border-t border-[#D4DFD7] font-semibold text-[#1B4332] tabular-nums">
                          <td colSpan={5} className="py-2 px-3 text-right">
                            Totales del historial filtrado:
                          </td>
                          <td className="py-2 px-3 text-right font-mono">
                            {filteredVentas.reduce((s, v) => s + v.cabezas, 0)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono">
                            {formatKg(
                              filteredVentas.reduce((s, v) => s + v.pesoSalidaKg, 0)
                            )}
                          </td>
                          <td className="py-2 px-3 text-right font-mono">—</td>
                          <td className="py-2 px-3 text-right font-mono">—</td>
                          <td className="py-2 px-3 text-right font-mono">
                            {formatCurrency(
                              filteredVentas.reduce((s, v) => s + v.ingresoNeto, 0)
                            )}
                          </td>
                          <td colSpan={2} />
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </div>

              {/* Tabla resumen de ventas por lote */}
              {filteredLotesVentas.length > 0 && (
                <div className="border border-[#D4DFD7] rounded-lg overflow-hidden">
                  <div className="px-4 py-2.5 bg-[#FAFBF9] border-b border-[#E4EBE6] flex items-center justify-between">
                    <h3 className="text-xs font-bold text-[#1B4332]">
                      Resumen de Ventas por Lote ({filteredLotesVentas.length})
                    </h3>
                    <span className="text-[11px] text-[#52665A]">
                      Haz clic en &quot;Seleccionar&quot; para cargar el lote en el formulario
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#EDF7EF] text-[#1B4332] border-b border-[#D4DFD7]">
                          <th className="py-2 px-3 font-semibold">Lote</th>
                          <th className="py-2 px-3 font-semibold">Integrante</th>
                          <th className="py-2 px-3 font-semibold">Categoría</th>
                          <th className="py-2 px-3 font-semibold text-right">
                            Vendidas / Tot.
                          </th>
                          <th className="py-2 px-3 font-semibold">Fecha Venta</th>
                          <th className="py-2 px-3 font-semibold">Comprador</th>
                          <th className="py-2 px-3 font-semibold text-right">
                            Costo Puesto
                          </th>
                          <th className="py-2 px-3 font-semibold text-right">
                            Ingreso Neto
                          </th>
                          <th className="py-2 px-3 font-semibold text-right">
                            Utilidad Neta
                          </th>
                          <th className="py-2 px-3 font-semibold text-right">
                            Acción
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8EFEA]">
                        {filteredLotesVentas.map((lote) => {
                          const integ = integranteMap.get(lote.integranteId);
                          const vendio = hasLotePropioVenta(lote);
                          const utilidad = calcUtilidadLotePropio(lote);
                          const isSelected = currentLot?.id === lote.id;
                          const rowDrag = ventasLotesDrag.getItemDragProps(lote.id);
                          return (
                            <tr
                              key={lote.id}
                              draggable={rowDrag.draggable}
                              onDragStart={rowDrag.onDragStart}
                              onDragOver={rowDrag.onDragOver}
                              onDragLeave={rowDrag.onDragLeave}
                              onDrop={rowDrag.onDrop}
                              onDragEnd={rowDrag.onDragEnd}
                              className={`${
                                isSelected
                                  ? 'bg-[#EDF7EF]/60'
                                  : 'hover:bg-[#F7FAF8]'
                              } transition-colors ${rowDrag.indicatorClassName}`}
                            >
                              <td className="py-2 px-3 font-mono font-semibold text-[#1B4332] whitespace-nowrap">
                                <div className="flex items-center gap-1.5">
                                  {ventasLotesDrag.canDrag && (
                                    <span
                                      title="Arrastra para mover arriba o abajo"
                                      className="text-[#7A8F82] hover:text-[#1B4332] cursor-grab active:cursor-grabbing shrink-0"
                                    >
                                      <GripVertical className="w-3.5 h-3.5" />
                                    </span>
                                  )}
                                  <span>{lote.id}</span>
                                </div>
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap text-[#111C16]">
                                {integ?.nombre ?? lote.integranteId}
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap text-[#3C5145]">
                                {lote.categoria}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums">
                                {lote.cabezasVendidas} / {lote.cabezas}
                              </td>
                              <td className="py-2 px-3 tabular-nums text-[#3C5145] whitespace-nowrap">
                                {lote.fechaVenta || '—'}
                              </td>
                              <td className="py-2 px-3 text-[#3C5145] whitespace-nowrap">
                                {lote.comprador || '—'}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums">
                                {formatCurrency(lote.costoTotalPuesto)}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums font-medium text-[#1B4332]">
                                {vendio ? formatCurrency(lote.ingresoNetoVenta) : '—'}
                              </td>
                              <td
                                className={`py-2 px-3 text-right font-mono tabular-nums font-semibold ${
                                  !vendio
                                    ? 'text-[#6B7D72]'
                                    : utilidad >= 0
                                    ? 'text-[#1B4332]'
                                    : 'text-red-700'
                                }`}
                              >
                                {vendio ? formatCurrency(utilidad) : 'Sin venta'}
                              </td>
                              <td className="py-2 px-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  {vendio && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const detalleVentas = ventasPropios
                                          .filter((v) => v.loteId === lote.id)
                                          .map((v) => ({
                                            id: v.id,
                                            fecha: v.fecha,
                                            areteDetalle: v.areteDetalle,
                                            cabezas: v.cabezas,
                                            pesoSalidaKg: v.pesoSalidaKg,
                                            ingresoNeto: v.ingresoNeto,
                                            comprador: v.comprador,
                                          }));
                                        const pesoSalidaTotalKg =
                                          detalleVentas.reduce(
                                            (s, dv) => s + dv.pesoSalidaKg,
                                            0
                                          );
                                        onOpenReceipt({
                                          kind: 'lote_propio',
                                          folio: `LIQ-${lote.id}`,
                                          fechaVenta:
                                            lote.fechaVenta || getTodayIsoDate(),
                                          propietarioId: lote.integranteId,
                                          propietarioNombre:
                                            integ?.nombre ?? lote.integranteId,
                                          parentesco:
                                            integ?.tipoParentesco ?? 'Propio',
                                          loteId: lote.id,
                                          categoria: lote.categoria,
                                          proveedor: lote.proveedor,
                                          fechaIngreso: lote.fechaCompra,
                                          cabezasTotales: lote.cabezas,
                                          cabezasVendidas: lote.cabezasVendidas,
                                          pesoIngresoTotalKg: lote.pesoTotalKg,
                                          pesoSalidaTotalKg,
                                          ingresoNeto: lote.ingresoNetoVenta,
                                          costoPuestoTotal:
                                            lote.costoTotalPuesto,
                                          gastosLoteTotal:
                                            gastosPorLoteMap.get(lote.id) ?? 0,
                                          comprador: lote.comprador,
                                          observaciones: lote.observaciones,
                                          detalleVentas,
                                        });
                                      }}
                                      title="Imprimir liquidación consolidada del lote (PDF)"
                                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded bg-[#EDF7EF] hover:bg-[#D8F3DC] text-[#1B4332] border border-[#B7E4C7] cursor-pointer"
                                    >
                                      <Printer className="w-3 h-3" />
                                      <span>PDF</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setVentaForm(
                                        createVentaFormForLot(
                                          lote,
                                          animalesPropios
                                        )
                                      )
                                    }
                                    className="px-2.5 py-1 text-[11px] font-semibold rounded bg-[#D8F3DC] hover:bg-[#B7E4C7] text-[#1B4332] cursor-pointer"
                                  >
                                    Seleccionar
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* Vista Inventario Individual de Animales */}
        {subTab === 'animales' && (
          <div className="space-y-4">
            {/* Sumatoria y Conciliación de Peso por Lote vs Pestaña Lotes */}
            {reconciliacionLotes.length > 0 && (
              <div className="mx-4 mt-4 border border-[#D4DFD7] rounded-lg overflow-hidden bg-[#FAFBF9]">
                <div className="px-4 py-2.5 bg-[#EDF7EF] border-b border-[#D4DFD7] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-[#1B4332]">
                      Sumatoria de Peso por Lote vs Pestaña Lotes
                    </h3>
                    <p className="text-[11px] text-[#3C5145]">
                      Suma automáticamente los pesos individuales de todas las cabezas de cada lote para verificar concordancia con el Peso Total del lote.
                    </p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-white text-[#1B4332] border-b border-[#E4EBE6]">
                        <th className="py-2 px-3 font-semibold whitespace-nowrap">Lote</th>
                        <th className="py-2 px-3 font-semibold whitespace-nowrap">
                          Integrante / Raza
                        </th>
                        <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">
                          Fichas / Lote
                        </th>
                        <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">
                          Sumatoria Inventario (kg)
                        </th>
                        <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">
                          Peso en Lotes (kg)
                        </th>
                        <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">
                          Diferencia
                        </th>
                        <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">
                          Estado / Sincronización
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8EFEA] bg-white">
                      {reconciliacionLotes.map((item) => {
                        const integ = integranteMap.get(item.lote.integranteId);
                        return (
                          <tr key={item.lote.id} className="hover:bg-[#F7FAF8]">
                            <td className="py-2 px-3 font-mono font-semibold text-[#1B4332] whitespace-nowrap">
                              {item.lote.id}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              <span className="font-medium text-[#111C16]">
                                {integ?.nombre ?? item.lote.integranteId}
                              </span>
                              <span className="text-[11px] text-[#52665A] ml-1.5">
                                · {item.lote.raza || 'Cebú Comercial'}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                              {item.fichasCount} / {item.lote.cabezas} cab.
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-[#1B4332] whitespace-nowrap">
                              {formatKg(item.sumAnimalesKg)}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                              {formatKg(item.pesoLoteKg)}
                            </td>
                            <td
                              className={`py-2 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                                item.fichasCount === 0
                                  ? 'text-[#6B7D72]'
                                  : item.conciliado
                                  ? 'text-[#1B4332]'
                                  : 'text-amber-700'
                              }`}
                            >
                              {item.fichasCount === 0
                                ? '—'
                                : item.conciliado
                                ? '0 kg'
                                : `${item.diffKg > 0 ? '+' : ''}${formatKg(item.diffKg)}`}
                            </td>
                            <td className="py-2 px-3 text-right whitespace-nowrap">
                              {item.fichasCount === 0 ? (
                                <span className="text-[11px] text-[#6B7D72]">
                                  Sin fichas individuales aún
                                </span>
                              ) : item.conciliado ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded bg-[#D8F3DC] text-[#1B4332]">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Conciliado
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    syncLotWeightFromAnimals(
                                      item.lote,
                                      item.sumAnimalesKg
                                    )
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 cursor-pointer"
                                >
                                  Sincronizar peso en Lotes ({formatKg(item.sumAnimalesKg)})
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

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
                      <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                        Último Peso / GDP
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
                      const perf = animalPerfMap.get(animal.id);
                      const rowDrag = animalesDrag.getItemDragProps(animal.id);
                      return (
                        <tr
                          key={animal.id}
                          draggable={rowDrag.draggable}
                          onDragStart={rowDrag.onDragStart}
                          onDragOver={rowDrag.onDragOver}
                          onDragLeave={rowDrag.onDragLeave}
                          onDrop={rowDrag.onDrop}
                          onDragEnd={rowDrag.onDragEnd}
                          className={`hover:bg-[#F7FAF8] transition-colors ${rowDrag.indicatorClassName}`}
                        >
                          <td className="py-2 px-3 font-mono font-semibold text-[#1B4332] whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              {animalesDrag.canDrag && (
                                <span
                                  title="Arrastra para mover arriba o abajo"
                                  className="text-[#7A8F82] hover:text-[#1B4332] cursor-grab active:cursor-grabbing shrink-0"
                                >
                                  <GripVertical className="w-3.5 h-3.5" />
                                </span>
                              )}
                              <span>{animal.id}</span>
                            </div>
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
                          <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            {perf ? (
                              <div>
                                <div className="font-semibold text-[#1B4332]">
                                  {formatKg(perf.pesoActualKg)}{' '}
                                  <span className="text-[11px] font-normal text-[#52665A]">
                                    ({perf.gdp.kilosGanados >= 0 ? '+' : ''}
                                    {formatKg(perf.gdp.kilosGanados)})
                                  </span>
                                </div>
                                <div className="text-[11px] text-[#52665A]">
                                  {perf.gdp.gdpKgDia !== null
                                    ? `${perf.gdp.gdpKgDia.toFixed(2)} kg/d`
                                    : perf.origen}
                                  {perf.gdp.rendimientoPct !== null
                                    ? ` · ${perf.gdp.rendimientoPct >= 0 ? '+' : ''}${perf.gdp.rendimientoPct.toFixed(1)}%`
                                    : ''}
                                </div>
                              </div>
                            ) : (
                              <span className="text-[#6B7D72]">Sin pesaje</span>
                            )}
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
                                onClick={() => {
                                  const lot = lotePropioMap.get(animal.loteId);
                                  const lotStats = animalesByLoteStats.get(
                                    animal.loteId
                                  );
                                  const isAlreadySynced = Boolean(
                                    lot &&
                                      lotStats &&
                                      Math.abs(
                                        lotStats.totalKg - lot.pesoTotalKg
                                      ) < 0.05
                                  );
                                  setAnimalModal({
                                    isNew: false,
                                    originalId: animal.id,
                                    syncPesoLote: isAlreadySynced,
                                    form: { ...animal },
                                  });
                                }}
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
                  <tfoot>
                    <tr className="bg-[#EDF7EF] border-t border-[#D4DFD7] font-semibold text-[#1B4332] tabular-nums">
                      <td colSpan={6} className="py-2.5 px-3 text-right">
                        Sumatoria inventario mostrado ({filteredAnimales.length}{' '}
                        {filteredAnimales.length === 1 ? 'cabeza' : 'cabezas'}):
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        {formatKg(filteredAnimalesTotalKg)}
                      </td>
                      <td colSpan={4} className="py-2.5 px-3 text-[11px] font-normal text-[#3C5145]">
                        {filterLoteId !== 'ALL' && lotePropioMap.get(filterLoteId)
                          ? `Peso registrado en ${filterLoteId}: ${formatKg(
                              lotePropioMap.get(filterLoteId)!.pesoTotalKg
                            )}`
                          : 'Revisa el cuadro superior para conciliar cada lote con la pestaña Lotes.'}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>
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
            customOrder={tabOrders?.['propio:pesajes']}
            onReorder={(ids) => onReorderTab('propio:pesajes', ids)}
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
            customOrder={tabOrders?.['propio:sanidad']}
            onReorder={(ids) => onReorderTab('propio:sanidad', ids)}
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

      {/* Modal Lote Propio con Categoría, Raza dinámica y Flete por Cabeza */}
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
                const fletePorCab = getFletePorCabeza(loteModal.form);
                const fleteTotal = calcFleteTotal(
                  loteModal.form.cabezas,
                  fletePorCab
                );
                onSaveLote(
                  {
                    ...loteModal.form,
                    categoria:
                      loteModal.form.categoria.trim() || 'Novillos Levante',
                    raza: (loteModal.form.raza ?? '').trim() || 'Cebú Comercial',
                    fletePorCabeza: fletePorCab,
                    fleteComision: fleteTotal,
                    costoTotalPuesto: loteModal.manualCosto
                      ? loteModal.form.costoTotalPuesto
                      : calcCostoPuesto(
                          loteModal.form.pesoTotalKg,
                          loteModal.form.precioKg,
                          fleteTotal
                        ),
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

                <div>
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
                  <label
                    htmlFor="lote-propio-raza"
                    className="block text-xs font-semibold text-[#1B4332] mb-1"
                  >
                    Raza del Ganado *
                  </label>
                  <RazaGanadoSelect
                    id="lote-propio-raza"
                    value={loteModal.form.raza || 'Cebú Comercial'}
                    onChange={(raza) =>
                      setLoteModal({
                        ...loteModal,
                        form: { ...loteModal.form, raza },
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
                    onChange={(e) => {
                      const cabezas = Math.max(1, Number(e.target.value) || 0);
                      setLoteModal((prev) => {
                        if (!prev) return null;
                        const fletePorCab = getFletePorCabeza(prev.form);
                        const fleteTotal = calcFleteTotal(cabezas, fletePorCab);
                        const nextForm: LotePropio = {
                          ...prev.form,
                          cabezas,
                          fletePorCabeza: fletePorCab,
                          fleteComision: fleteTotal,
                        };
                        if (!prev.manualCosto) {
                          nextForm.costoTotalPuesto = calcCostoPuesto(
                            nextForm.pesoTotalKg,
                            nextForm.precioKg,
                            fleteTotal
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
                    Flete por Cabeza ($ / cab.)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={getFletePorCabeza(loteModal.form)}
                    onChange={(e) => {
                      const fletePorCab = Math.max(
                        0,
                        Number(e.target.value) || 0
                      );
                      setLoteModal((prev) => {
                        if (!prev) return null;
                        const fleteTotal = calcFleteTotal(
                          prev.form.cabezas,
                          fletePorCab
                        );
                        const nextForm: LotePropio = {
                          ...prev.form,
                          fletePorCabeza: fletePorCab,
                          fleteComision: fleteTotal,
                        };
                        if (!prev.manualCosto) {
                          nextForm.costoTotalPuesto = calcCostoPuesto(
                            nextForm.pesoTotalKg,
                            nextForm.precioKg,
                            fleteTotal
                          );
                        }
                        return { ...prev, form: nextForm };
                      });
                    }}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD7CE] rounded-md"
                  />
                  <p className="text-[11px] text-[#3C5145] mt-1 tabular-nums">
                    Flete total ({loteModal.form.cabezas} cab. ×{' '}
                    {formatCurrency(getFletePorCabeza(loteModal.form))}):{' '}
                    <strong className="font-mono text-[#1B4332]">
                      {formatCurrency(loteModal.form.fleteComision)}
                    </strong>
                  </p>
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
                  <span>Fórmula: (Peso × Precio/kg) + (Cabezas × Flete/cab.)</span>
                  <strong className="font-mono text-sm">
                    {formatCurrency(loteModal.form.costoTotalPuesto)}
                  </strong>
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#3C5145]">
                  <span>
                    Compra ganado:{' '}
                    {formatCurrency(
                      Math.round(
                        loteModal.form.pesoTotalKg * loteModal.form.precioKg
                      )
                    )}{' '}
                    + Flete ({loteModal.form.cabezas} cab. ×{' '}
                    {formatCurrency(getFletePorCabeza(loteModal.form))}):{' '}
                    {formatCurrency(loteModal.form.fleteComision)}
                  </span>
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

      {/* Modal Animal Individual con Raza, Sexo, Estado y Sumatoria del Lote */}
      {animalModal && (() => {
        const targetLot = lotePropioMap.get(animalModal.form.loteId);
        const excludeId = animalModal.isNew
          ? animalModal.form.id.trim().toLowerCase()
          : (animalModal.originalId || animalModal.form.id).toLowerCase();
        const otherLotAnimals = animalesPropios.filter(
          (a) =>
            a.loteId === animalModal.form.loteId &&
            a.id.toLowerCase() !== excludeId
        );
        const sumOtrosKg = otherLotAnimals.reduce(
          (s, a) => s + (a.pesoIngresoKg || 0),
          0
        );
        const projectedLotSumKg =
          Math.round(
            (sumOtrosKg + (animalModal.form.pesoIngresoKg || 0)) * 10
          ) / 10;
        const projectedDiffKg = targetLot
          ? Math.round((projectedLotSumKg - targetLot.pesoTotalKg) * 10) / 10
          : 0;

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-md bg-white rounded-lg border border-[#D4DFD7] shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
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
                  const cleanAnimal: AnimalPropio = {
                    ...animalModal.form,
                    id: animalModal.form.id.trim(),
                    raza: animalModal.form.raza.trim() || 'Cebú Comercial',
                  };
                  onSaveAnimal(
                    cleanAnimal,
                    animalModal.isNew,
                    animalModal.originalId
                  );
                  if (animalModal.syncPesoLote && targetLot) {
                    syncLotWeightFromAnimals(targetLot, projectedLotSumKg);
                  }
                  setAnimalModal(null);
                }}
                className="p-5 space-y-3.5 text-sm overflow-y-auto"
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
                            raza: animalModal.isNew
                              ? chosenLot?.raza || animalModal.form.raza
                              : animalModal.form.raza,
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

                  <div className="col-span-2">
                    <label
                      htmlFor="animal-raza-select"
                      className="block text-xs font-semibold text-[#1B4332] mb-1"
                    >
                      Raza *
                    </label>
                    <RazaGanadoSelect
                      id="animal-raza-select"
                      searchable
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

                  <div className="col-span-2">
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

                {targetLot && (
                  <div className="p-3 rounded-md bg-[#EDF7EF] border border-[#B7E4C7] text-xs text-[#1B4332] space-y-1.5 tabular-nums">
                    <div className="flex justify-between">
                      <span>Sumatoria del lote {targetLot.id} ({otherLotAnimals.length + 1}/{targetLot.cabezas} cab.):</span>
                      <strong className="font-mono">
                        {formatKg(projectedLotSumKg)}
                      </strong>
                    </div>
                    <div className="flex justify-between text-[11px] text-[#3C5145]">
                      <span>Peso total en pestaña Lotes:</span>
                      <span className="font-mono">
                        {formatKg(targetLot.pesoTotalKg)}{' '}
                        {Math.abs(projectedDiffKg) >= 0.05 && (
                          <strong className="text-amber-700">
                            ({projectedDiffKg > 0 ? '+' : ''}
                            {formatKg(projectedDiffKg)})
                          </strong>
                        )}
                      </span>
                    </div>
                    <label className="flex items-center gap-2 pt-1 text-[11px] font-medium text-[#1B4332] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={animalModal.syncPesoLote}
                        onChange={(e) =>
                          setAnimalModal({
                            ...animalModal,
                            syncPesoLote: e.target.checked,
                          })
                        }
                      />
                      <span>
                        Sincronizar Peso Total de {targetLot.id} ({formatKg(projectedLotSumKg)}) al guardar
                      </span>
                    </label>
                  </div>
                )}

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
        );
      })()}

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
                    ' También se eliminarán las fichas individuales, pesajes, ventas y registros de sanidad de este lote.'}
                  {confirmDelete.type === 'integrante' &&
                    ' También se eliminarán sus lotes, animales y registros asociados.'}
                  {confirmDelete.type === 'venta' &&
                    ' Se descontará del total vendido del lote y los aretes volverán a estado En Hotel.'}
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
                  } else if (confirmDelete.type === 'venta') {
                    onDeleteVenta(confirmDelete.id);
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
