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
  Tag,
  CheckCircle2,
  FileSpreadsheet,
  GripVertical,
} from 'lucide-react';
import {
  AnimalAumento,
  CATEGORIAS_GANADO,
  EstadoAnimal,
  LoteAumento,
  PesajeRecord,
  SanidadGastoRecord,
  SexoAnimal,
  SocioAumento,
  VentaAumentoPayload,
  VentaParcialAumento,
} from '../types/cattle';
import {
  calcFleteTotal,
  calcGdpInfo,
  calcMetricasAumento,
  formatCurrency,
  formatKg,
  generateNextLoteAumentoId,
  generateNextSocioId,
  getFletePorCabeza,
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
import { applyTabOrder } from '../utils/reorder';
import { useScopedDragReorder } from '../hooks/useScopedDragReorder';

interface GanadoAumentoViewProps {
  socios: SocioAumento[];
  lotesAumento: LoteAumento[];
  animalesAumento: AnimalAumento[];
  ventasAumento: VentaParcialAumento[];
  pesajes: PesajeRecord[];
  sanidadGastos: SanidadGastoRecord[];
  onSaveSocio: (socio: SocioAumento, isNew: boolean) => void;
  onDeleteSocio: (id: string) => void;
  onSaveLoteAumento: (lote: LoteAumento, isNew: boolean) => void;
  onDeleteLoteAumento: (id: string) => void;
  onSaveAnimalAumento: (
    animal: AnimalAumento,
    isNew: boolean,
    originalId?: string
  ) => void;
  onDeleteAnimalAumento: (id: string) => void;
  onUpdateAnimalAumentoEstado: (id: string, estado: EstadoAnimal) => void;
  onUpdateAnimalAumentoSexo: (id: string, sexo: SexoAnimal) => void;
  onRegisterVentaAumento: (payload: VentaAumentoPayload) => void;
  onDeleteVentaAumento: (id: string) => void;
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

type AumentoSubTab = 'lotes' | 'animales' | 'pesajes' | 'sanidad' | 'ventas';

interface VentaAumentoFormState {
  socioId: string;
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
  porcentajeSocio: number;
  manualValorTotal: boolean;
  valorTotalVenta: number;
  deducciones: number;
  pagoSocio: number;
  fechaVenta: string;
  comprador: string;
  observaciones: string;
  marcarAnimalesVendidos: boolean;
}

function createVentaAumentoFormForLot(
  targetLot: LoteAumento,
  animales: AnimalAumento[]
): VentaAumentoFormState {
  const lotAnimals = animales.filter((a) => a.loteId === targetLot.id);
  const available = lotAnimals.filter((a) => a.estado === 'En Hotel');
  const hasAvailable = available.length > 0;
  const soldCount = targetLot.cabezasVendidas ?? 0;
  const disponibles = Math.max(0, targetLot.cabezas - soldCount);
  const fullySold = disponibles === 0 && soldCount > 0;

  return {
    socioId: targetLot.socioId,
    loteId: targetLot.id,
    animalMode: hasAvailable ? 'single' : 'batch',
    selectedAnimalId: hasAvailable ? available[0].id : '',
    manualAnimalId: '',
    batchSelectedIds: [],
    crearFichaSiNoExiste: true,
    modoAcumulacion: fullySold ? 'reemplazar' : 'sumar',
    cabezasVendidas: fullySold
      ? soldCount
      : hasAvailable
      ? 1
      : disponibles > 0
      ? disponibles
      : targetLot.cabezas,
    pesoSalidaKg: 0,
    precioVentaKg: targetLot.precioVentaKg > 0 ? targetLot.precioVentaKg : 0,
    porcentajeSocio: targetLot.porcentajeSocio || 50,
    manualValorTotal: false,
    valorTotalVenta: 0,
    deducciones: 0,
    pagoSocio: 0,
    fechaVenta: getTodayIsoDate(),
    comprador: targetLot.comprador || '',
    observaciones: '',
    marcarAnimalesVendidos: true,
  };
}

export const GanadoAumentoView: React.FC<GanadoAumentoViewProps> = ({
  socios,
  lotesAumento,
  animalesAumento,
  ventasAumento,
  pesajes,
  sanidadGastos,
  onSaveSocio,
  onDeleteSocio,
  onSaveLoteAumento,
  onDeleteLoteAumento,
  onSaveAnimalAumento,
  onDeleteAnimalAumento,
  onUpdateAnimalAumentoEstado,
  onUpdateAnimalAumentoSexo,
  onRegisterVentaAumento,
  onDeleteVentaAumento,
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
  const [selectedSocioId, setSelectedSocioId] = useState<string>('ALL');
  const [subTab, setSubTab] = useState<AumentoSubTab>('lotes');
  const [filterLoteId, setFilterLoteId] = useState<string>('ALL');
  const [filterCategoria, setFilterCategoria] = useState<string>('ALL');
  const [filterEstado, setFilterEstado] = useState<'ALL' | EstadoAnimal>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [socioModal, setSocioModal] = useState<{
    isNew: boolean;
    form: SocioAumento;
  } | null>(null);

  const [loteModal, setLoteModal] = useState<{
    isNew: boolean;
    form: LoteAumento;
  } | null>(null);

  const [animalModal, setAnimalModal] = useState<{
    isNew: boolean;
    originalId?: string;
    syncPesoLote: boolean;
    form: AnimalAumento;
  } | null>(null);

  const [ventaForm, setVentaForm] = useState<VentaAumentoFormState>(() => {
    const firstLot = lotesAumento[0];
    if (firstLot) {
      return createVentaAumentoFormForLot(firstLot, animalesAumento);
    }
    return {
      socioId: socios[0]?.id ?? 'SOC-01',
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
      porcentajeSocio: 50,
      manualValorTotal: false,
      valorTotalVenta: 0,
      deducciones: 0,
      pagoSocio: 0,
      fechaVenta: getTodayIsoDate(),
      comprador: '',
      observaciones: '',
      marcarAnimalesVendidos: true,
    };
  });

  const [pagoModal, setPagoModal] = useState<{
    lote: LoteAumento;
    abonoNuevo: number;
    pagosTotales: number;
    fechaLiquidacion: string;
    observaciones: string;
  } | null>(null);

  const [confirmDelete, setConfirmDelete] = useState<{
    type: 'socio' | 'lote' | 'animal' | 'venta';
    id: string;
    label: string;
  } | null>(null);

  const socioMap = useMemo(
    () => new Map(socios.map((s) => [s.id, s])),
    [socios]
  );

  const loteAumentoMap = useMemo(
    () => new Map(lotesAumento.map((l) => [l.id, l])),
    [lotesAumento]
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

  const orderedSocios = useMemo(
    () =>
      applyTabOrder(
        socios,
        (s) => s.id,
        tabOrders?.['aumento:socios'],
        'end'
      ),
    [socios, tabOrders]
  );

  const orderedLotesTab = useMemo(
    () =>
      applyTabOrder(
        lotesAumento,
        (l) => l.id,
        tabOrders?.['aumento:lotes'],
        'end'
      ),
    [lotesAumento, tabOrders]
  );

  const orderedLotesVentas = useMemo(
    () =>
      applyTabOrder(
        lotesAumento,
        (l) => l.id,
        tabOrders?.['aumento:ventas_resumen_lotes'],
        'end'
      ),
    [lotesAumento, tabOrders]
  );

  const orderedAnimales = useMemo(
    () =>
      applyTabOrder(
        animalesAumento,
        (a) => a.id,
        tabOrders?.['aumento:animales'],
        'end'
      ),
    [animalesAumento, tabOrders]
  );

  const filterLotePredicate = (l: LoteAumento) => {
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
    if (searchQuery.trim() && (subTab === 'lotes' || subTab === 'ventas')) {
      const q = searchQuery.toLowerCase();
      const socioNombre =
        socioMap.get(l.socioId)?.nombre.toLowerCase() ?? '';
      return (
        l.id.toLowerCase().includes(q) ||
        l.descripcionLote.toLowerCase().includes(q) ||
        (l.categoria || '').toLowerCase().includes(q) ||
        (l.raza || '').toLowerCase().includes(q) ||
        (l.comprador || '').toLowerCase().includes(q) ||
        socioNombre.includes(q)
      );
    }
    return true;
  };

  const filteredLotes = useMemo(
    () => orderedLotesTab.filter(filterLotePredicate),
    [
      orderedLotesTab,
      selectedSocioId,
      filterLoteId,
      filterCategoria,
      searchQuery,
      subTab,
      socioMap,
    ]
  );

  const filteredLotesVentas = useMemo(
    () => orderedLotesVentas.filter(filterLotePredicate),
    [
      orderedLotesVentas,
      selectedSocioId,
      filterLoteId,
      filterCategoria,
      searchQuery,
      subTab,
      socioMap,
    ]
  );

  const filteredAnimales = useMemo(() => {
    return orderedAnimales.filter((a) => {
      if (selectedSocioId !== 'ALL' && a.socioId !== selectedSocioId) {
        return false;
      }
      if (filterLoteId !== 'ALL' && a.loteId !== filterLoteId) {
        return false;
      }
      if (filterCategoria !== 'ALL') {
        const lote = loteAumentoMap.get(a.loteId);
        if ((lote?.categoria || 'Novillos Levante') !== filterCategoria) {
          return false;
        }
      }
      if (filterEstado !== 'ALL' && a.estado !== filterEstado) {
        return false;
      }
      if (searchQuery.trim() && subTab === 'animales') {
        const q = searchQuery.toLowerCase();
        const socioNombre =
          socioMap.get(a.socioId)?.nombre.toLowerCase() ?? '';
        return (
          a.id.toLowerCase().includes(q) ||
          a.loteId.toLowerCase().includes(q) ||
          a.raza.toLowerCase().includes(q) ||
          socioNombre.includes(q) ||
          (a.observaciones ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    orderedAnimales,
    selectedSocioId,
    filterLoteId,
    filterCategoria,
    filterEstado,
    searchQuery,
    subTab,
    loteAumentoMap,
    socioMap,
  ]);

  const animalesByLoteStats = useMemo(() => {
    const map = new Map<string, { count: number; totalKg: number }>();
    for (const a of animalesAumento) {
      const prev = map.get(a.loteId) ?? { count: 0, totalKg: 0 };
      map.set(a.loteId, {
        count: prev.count + 1,
        totalKg: Math.round((prev.totalKg + (a.pesoIngresoKg || 0)) * 10) / 10,
      });
    }
    return map;
  }, [animalesAumento]);

  const reconciliacionLotes = useMemo(() => {
    return lotesAumento
      .filter((l) => {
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
        return true;
      })
      .map((lote) => {
        const stats = animalesByLoteStats.get(lote.id) ?? {
          count: 0,
          totalKg: 0,
        };
        const diffKg =
          Math.round((stats.totalKg - lote.pesoInicialKg) * 10) / 10;
        const conciliado = stats.count > 0 && Math.abs(diffKg) < 0.05;
        return {
          lote,
          fichasCount: stats.count,
          sumAnimalesKg: stats.totalKg,
          pesoLoteKg: lote.pesoInicialKg,
          diffKg,
          conciliado,
        };
      });
  }, [
    lotesAumento,
    selectedSocioId,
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

  const syncLotWeightFromAnimals = (lote: LoteAumento, totalKg: number) => {
    const cleanKg = Math.round(Math.max(0, totalKg) * 10) / 10;
    onSaveLoteAumento(
      {
        ...lote,
        pesoInicialKg: cleanKg,
      },
      false
    );
  };

  const orderedVentas = useMemo(() => {
    const sorted = [...ventasAumento].sort((a, b) => {
      const cmpDate = b.fecha.localeCompare(a.fecha);
      return cmpDate !== 0 ? cmpDate : b.id.localeCompare(a.id);
    });
    return applyTabOrder(
      sorted,
      (v) => v.id,
      tabOrders?.['aumento:ventas_historial'],
      'start'
    );
  }, [ventasAumento, tabOrders]);

  const filteredVentas = useMemo(() => {
    return orderedVentas.filter((v) => {
      if (selectedSocioId !== 'ALL' && v.socioId !== selectedSocioId) {
        return false;
      }
      if (filterLoteId !== 'ALL' && v.loteId !== filterLoteId) {
        return false;
      }
      if (filterCategoria !== 'ALL') {
        const lote = loteAumentoMap.get(v.loteId);
        if ((lote?.categoria || 'Novillos Levante') !== filterCategoria) {
          return false;
        }
      }
      if (searchQuery.trim() && subTab === 'ventas') {
        const q = searchQuery.toLowerCase();
        const socioName =
          socioMap.get(v.socioId)?.nombre.toLowerCase() ?? '';
        return (
          v.id.toLowerCase().includes(q) ||
          v.loteId.toLowerCase().includes(q) ||
          v.areteDetalle.toLowerCase().includes(q) ||
          (v.comprador ?? '').toLowerCase().includes(q) ||
          socioName.includes(q)
        );
      }
      return true;
    });
  }, [
    orderedVentas,
    selectedSocioId,
    filterLoteId,
    filterCategoria,
    searchQuery,
    subTab,
    loteAumentoMap,
    socioMap,
  ]);

  const sociosDrag = useScopedDragReorder({
    groupKey: 'aumento:socios',
    allDisplayIds: orderedSocios.map((s) => s.id),
    visibleIds: orderedSocios.map((s) => s.id),
    axis: 'horizontal',
    allowInteractiveDrag: true,
    onReorder: onReorderTab,
  });

  const lotesDrag = useScopedDragReorder({
    groupKey: 'aumento:lotes',
    allDisplayIds: orderedLotesTab.map((l) => l.id),
    visibleIds: filteredLotes.map((l) => l.id),
    onReorder: onReorderTab,
  });

  const animalesDrag = useScopedDragReorder({
    groupKey: 'aumento:animales',
    allDisplayIds: orderedAnimales.map((a) => a.id),
    visibleIds: filteredAnimales.map((a) => a.id),
    onReorder: onReorderTab,
  });

  const ventasDrag = useScopedDragReorder({
    groupKey: 'aumento:ventas_historial',
    allDisplayIds: orderedVentas.map((v) => v.id),
    visibleIds: filteredVentas.map((v) => v.id),
    onReorder: onReorderTab,
  });

  const ventasLotesDrag = useScopedDragReorder({
    groupKey: 'aumento:ventas_resumen_lotes',
    allDisplayIds: orderedLotesVentas.map((l) => l.id),
    visibleIds: filteredLotesVentas.map((l) => l.id),
    onReorder: onReorderTab,
  });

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
      if (p.linea !== 'aumento' || !p.animalId) continue;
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

    const latestVentaByAnimal = new Map<string, VentaParcialAumento>();
    for (const v of ventasAumento) {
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

    for (const a of animalesAumento) {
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
  }, [animalesAumento, pesajes, ventasAumento]);

  const latestPesajeByLot = useMemo(() => {
    const map = new Map<string, PesajeRecord>();
    for (const p of pesajes) {
      if (p.linea !== 'aumento' || p.animalId) continue;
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
        const fletePorCab = getFletePorCabeza(lote);
        const fleteTotal =
          typeof lote.fleteComision === 'number' &&
          Number.isFinite(lote.fleteComision)
            ? lote.fleteComision
            : calcFleteTotal(lote.cabezas, fletePorCab);
        return {
          cabezas: acc.cabezas + lote.cabezas,
          fleteTotal: acc.fleteTotal + fleteTotal,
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
        fleteTotal: 0,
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
    filterEstado !== 'ALL' ||
    searchQuery.trim() !== '';

  const resetFilters = () => {
    setSelectedSocioId('ALL');
    setFilterLoteId('ALL');
    setFilterCategoria('ALL');
    setFilterEstado('ALL');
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
        fletePorCabeza: 0,
        fleteComision: 0,
        pesoVentaKg: 0,
        precioVentaKg: 0,
        porcentajeSocio: socio?.porcentajeDefault ?? 50,
        deducciones: 0,
        pagosRealizados: 0,
        observaciones: '',
      },
    });
  };

  const openNewAnimalAumento = () => {
    const defaultSocio =
      selectedSocioId !== 'ALL' ? selectedSocioId : socios[0]?.id ?? 'SOC-01';
    const lotesDelSoc = lotesAumento.filter((l) => l.socioId === defaultSocio);
    const defaultLote =
      filterLoteId !== 'ALL'
        ? filterLoteId
        : lotesDelSoc[0]?.id ?? lotesAumento[0]?.id ?? 'AUM-01';
    const defaultLotObj = lotesAumento.find((l) => l.id === defaultLote);
    const prefix =
      defaultLote.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 5) ||
      'AAU';
    const existingCount = animalesAumento.filter(
      (a) => a.loteId === defaultLote
    ).length;
    const suggestedId = `${prefix}-${String(existingCount + 1).padStart(
      2,
      '0'
    )}`;
    const avgWeight =
      defaultLotObj && defaultLotObj.cabezas > 0
        ? Math.round(defaultLotObj.pesoInicialKg / defaultLotObj.cabezas)
        : 200;

    setAnimalModal({
      isNew: true,
      syncPesoLote: Boolean(
        defaultLotObj && existingCount + 1 === defaultLotObj.cabezas
      ),
      form: {
        id: suggestedId,
        loteId: defaultLote,
        socioId: defaultLotObj?.socioId ?? defaultSocio,
        fechaIngreso:
          defaultLotObj?.fechaIngreso || new Date().toISOString().slice(0, 10),
        raza: defaultLotObj?.raza || 'Cebú Comercial',
        sexo: 'Macho',
        pesoIngresoKg: avgWeight,
        estado: 'En Hotel',
        observaciones: '',
      },
    });
  };

  const openVentasTab = () => {
    const preferredSocio =
      selectedSocioId !== 'ALL' ? selectedSocioId : socios[0]?.id;
    const lotsBySocio = preferredSocio
      ? lotesAumento.filter((l) => l.socioId === preferredSocio)
      : lotesAumento;
    let targetLot =
      filterLoteId !== 'ALL'
        ? lotesAumento.find((l) => l.id === filterLoteId)
        : undefined;
    if (!targetLot && !lotesAumento.some((l) => l.id === ventaForm.loteId)) {
      targetLot = lotsBySocio[0] ?? lotesAumento[0];
    }
    if (targetLot) {
      setVentaForm(createVentaAumentoFormForLot(targetLot, animalesAumento));
    }
    setSubTab('ventas');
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
            Reparto por defecto del 50% sobre los kilos ganados (Peso Salida -
            Peso Inicial cuando hay venta), con inventario individual por arete,
            control de deducciones, pagos y saldo pendiente por socio.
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

            {orderedSocios.map((s) => {
              const active = selectedSocioId === s.id;
              const dragProps = sociosDrag.getItemDragProps(s.id);
              return (
                <div
                  key={s.id}
                  role="button"
                  tabIndex={0}
                  draggable={dragProps.draggable}
                  onDragStart={dragProps.onDragStart}
                  onDragOver={dragProps.onDragOver}
                  onDragLeave={dragProps.onDragLeave}
                  onDrop={dragProps.onDrop}
                  onDragEnd={dragProps.onDragEnd}
                  onClick={() => {
                    setSelectedSocioId(s.id);
                    setFilterLoteId('ALL');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedSocioId(s.id);
                      setFilterLoteId('ALL');
                    }
                  }}
                  title={
                    sociosDrag.canDrag
                      ? 'Clic para filtrar · Arrastra para mover'
                      : undefined
                  }
                  className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer select-none ${
                    active
                      ? 'bg-[#1B4332] text-white'
                      : 'bg-[#F2F6F3] text-[#2D4236] hover:bg-[#D8F3DC]'
                  } ${dragProps.indicatorClassName}`}
                >
                  {sociosDrag.canDrag && (
                    <GripVertical className="w-3 h-3 opacity-60 cursor-grab active:cursor-grabbing shrink-0" />
                  )}
                  <span className="font-mono mr-1">{s.id}</span>
                  <span>{s.nombre}</span>
                </div>
              );
            })}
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
            {totales.fleteTotal > 0
              ? ` · Flete: ${formatCurrency(totales.fleteTotal)}`
              : ''}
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

            {(subTab === 'lotes' ||
              subTab === 'animales' ||
              subTab === 'ventas') && (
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
                    onClick={openNewAnimalAumento}
                    disabled={lotesAumento.length === 0}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#40916C] hover:bg-[#2D6A4F] disabled:opacity-50 text-white cursor-pointer whitespace-nowrap"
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
                        ? 'animales_aumento'
                        : subTab === 'ventas'
                        ? 'ventas_aumento'
                        : 'aumento'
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
                    ? 'Buscar lote, socio, raza...'
                    : subTab === 'ventas'
                    ? 'Buscar venta, lote, comprador...'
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

        {/* Vista Lotes (sin botón de venta/pago; editar y eliminar lote) */}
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
                        Categoría / Raza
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
                        Flete (Total / Cab.)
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
                      const lotAnimStats = animalesByLoteStats.get(lote.id) ?? {
                        count: 0,
                        totalKg: 0,
                      };
                      const animalCount = lotAnimStats.count;
                      const lotWeightMatches =
                        animalCount > 0 &&
                        Math.abs(lotAnimStats.totalKg - lote.pesoInicialKg) <
                          0.05;
                      const fletePorCab = getFletePorCabeza(lote);
                      const fleteTotal =
                        typeof lote.fleteComision === 'number' &&
                        Number.isFinite(lote.fleteComision)
                          ? lote.fleteComision
                          : calcFleteTotal(lote.cabezas, fletePorCab);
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
                          <td className="py-2.5 px-3 whitespace-nowrap">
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
                                <div className="font-mono font-semibold text-[#1B4332]">
                                  {lote.id} · {lote.socioId}
                                </div>
                                <div className="text-[11px] text-[#3C5145]">
                                  {socio?.nombre ?? lote.socioId} —{' '}
                                  {lote.descripcionLote}
                                </div>
                                <div className="text-[11px] text-[#52665A]">
                                  {animalCount}/{lote.cabezas} fichas
                                </div>
                              </div>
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
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            <div>{formatKg(lote.pesoInicialKg)}</div>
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
                                    title="Sincronizar peso inicial del lote con la sumatoria de fichas individuales"
                                    className="text-amber-700 hover:underline cursor-pointer"
                                  >
                                    Fichas: {formatKg(lotAnimStats.totalKg)} · Sincronizar
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            <div>{formatCurrency(fleteTotal)}</div>
                            <div className="text-[11px] font-sans font-normal text-[#52665A]">
                              {formatCurrency(fletePorCab)} / cab.
                            </div>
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
                                const baseKg =
                                  lote.pesoBaseVendidoKg &&
                                  lote.pesoBaseVendidoKg > 0
                                    ? lote.pesoBaseVendidoKg
                                    : lote.pesoInicialKg;
                                const cabRef =
                                  lote.cabezasVendidas && lote.cabezasVendidas > 0
                                    ? lote.cabezasVendidas
                                    : lote.cabezas;
                                const endFecha =
                                  lote.fechaLiquidacion ||
                                  latestPesaje?.fecha ||
                                  getTodayIsoDate();
                                const gdp = calcGdpInfo(
                                  baseKg,
                                  lote.pesoVentaKg,
                                  lote.fechaIngreso,
                                  endFecha,
                                  cabRef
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
                                onClick={() => {
                                  const editFletePorCab =
                                    getFletePorCabeza(lote);
                                  const editFleteTotal = calcFleteTotal(
                                    lote.cabezas,
                                    editFletePorCab
                                  );
                                  setLoteModal({
                                    isNew: false,
                                    form: {
                                      ...lote,
                                      categoria:
                                        lote.categoria || 'Novillos Levante',
                                      raza: lote.raza || 'Cebú Comercial',
                                      fletePorCabeza: editFletePorCab,
                                      fleteComision: editFleteTotal,
                                    },
                                  });
                                }}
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
                                    label: `${lote.id} (${
                                      socio?.nombre ?? lote.socioId
                                    })`,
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
              </div>
            )}
          </>
        )}

        {/* Vista Inventario Individual de Animales al Aumento */}
        {subTab === 'animales' && (
          <div className="space-y-4">
            {reconciliacionLotes.length > 0 && (
              <div className="mx-4 mt-4 border border-[#D4DFD7] rounded-lg overflow-hidden bg-[#FAFBF9]">
                <div className="px-4 py-2.5 bg-[#EDF7EF] border-b border-[#D4DFD7] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-[#1B4332]">
                      Sumatoria de Peso por Lote vs Pestaña Lotes
                    </h3>
                    <p className="text-[11px] text-[#3C5145]">
                      Suma automáticamente los pesos individuales de todas las
                      cabezas de cada lote al aumento para verificar concordancia
                      con el Peso Inicial del lote.
                    </p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-white text-[#1B4332] border-b border-[#E4EBE6]">
                        <th className="py-2 px-3 font-semibold whitespace-nowrap">
                          Lote
                        </th>
                        <th className="py-2 px-3 font-semibold whitespace-nowrap">
                          Socio / Raza
                        </th>
                        <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">
                          Fichas / Lote
                        </th>
                        <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">
                          Sumatoria Inventario (kg)
                        </th>
                        <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">
                          Peso Inicial en Lotes (kg)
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
                        const socio = socioMap.get(item.lote.socioId);
                        return (
                          <tr
                            key={item.lote.id}
                            className="hover:bg-[#F7FAF8]"
                          >
                            <td className="py-2 px-3 font-mono font-semibold text-[#1B4332] whitespace-nowrap">
                              {item.lote.id}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              <span className="font-medium text-[#111C16]">
                                {socio?.nombre ?? item.lote.socioId}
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
                                : `${item.diffKg > 0 ? '+' : ''}${formatKg(
                                    item.diffKg
                                  )}`}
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
                                  Sincronizar peso en Lotes (
                                  {formatKg(item.sumAnimalesKg)})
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
              {lotesAumento.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <p className="text-sm font-medium text-[#2D4236]">
                    Primero registra al menos un lote al aumento para agregar animales individuales.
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
              ) : filteredAnimales.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <p className="text-sm font-medium text-[#2D4236]">
                    No hay animales individuales registrados en Ganado al Aumento con los filtros actuales.
                  </p>
                  <button
                    type="button"
                    onClick={openNewAnimalAumento}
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
                      <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                        Lote
                      </th>
                      <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                        Socio
                      </th>
                      <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                        Fecha Ingreso
                      </th>
                      <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                        Raza
                      </th>
                      <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                        Sexo
                      </th>
                      <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                        Peso Ingreso
                      </th>
                      <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                        Último Peso / GDP
                      </th>
                      <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                        Estado
                      </th>
                      <th className="py-2.5 px-3 font-semibold">
                        Observaciones
                      </th>
                      <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                        Acciones
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8EFEA]">
                    {filteredAnimales.map((animal) => {
                      const socio = socioMap.get(animal.socioId);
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
                            {socio?.nombre ?? animal.socioId}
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
                                onUpdateAnimalAumentoSexo(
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
                                    ? ` · ${
                                        perf.gdp.rendimientoPct >= 0 ? '+' : ''
                                      }${perf.gdp.rendimientoPct.toFixed(1)}%`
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
                                onUpdateAnimalAumentoEstado(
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
                                  const lot = loteAumentoMap.get(animal.loteId);
                                  const lotStats = animalesByLoteStats.get(
                                    animal.loteId
                                  );
                                  const isAlreadySynced = Boolean(
                                    lot &&
                                      lotStats &&
                                      Math.abs(
                                        lotStats.totalKg - lot.pesoInicialKg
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
                      <td
                        colSpan={4}
                        className="py-2.5 px-3 text-[11px] font-normal text-[#3C5145]"
                      >
                        {filterLoteId !== 'ALL' &&
                        loteAumentoMap.get(filterLoteId)
                          ? `Peso inicial registrado en ${filterLoteId}: ${formatKg(
                              loteAumentoMap.get(filterLoteId)!.pesoInicialKg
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

        {/* Vista Control de Pesajes (Línea 2) */}
        {subTab === 'pesajes' && (
          <PesajesSection
            linea="aumento"
            lots={lotOptions}
            animales={animalesAumento}
            allPesajes={pesajes}
            filterOwnerId={selectedSocioId}
            filterLoteId={filterLoteId}
            filterCategoria={filterCategoria}
            searchQuery={searchQuery}
            customOrder={tabOrders?.['aumento:pesajes']}
            onReorder={(ids) => onReorderTab('aumento:pesajes', ids)}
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
            animales={animalesAumento}
            allSanidadGastos={sanidadGastos}
            filterOwnerId={selectedSocioId}
            filterLoteId={filterLoteId}
            filterCategoria={filterCategoria}
            searchQuery={searchQuery}
            customOrder={tabOrders?.['aumento:sanidad']}
            onReorder={(ids) => onReorderTab('aumento:sanidad', ids)}
            onSaveSanidad={onSaveSanidad}
            onDeleteSanidad={onDeleteSanidad}
            onExportCsv={() => onExportCsv('sanidad')}
          />
        )}

        {/* Vista Pestaña Ventas al Aumento (Menús dinámicos Socio -> Lote -> ID/Arete + Dashboard 50% en vivo) */}
        {subTab === 'ventas' &&
          (() => {
            const activeSocioId = socios.some((s) => s.id === ventaForm.socioId)
              ? ventaForm.socioId
              : socios[0]?.id ?? '';
            const lotsForSelectedSocio = lotesAumento.filter(
              (l) => l.socioId === activeSocioId
            );
            const currentLot =
              lotsForSelectedSocio.find((l) => l.id === ventaForm.loteId) ??
              lotsForSelectedSocio[0];

            const lotAnimals = currentLot
              ? animalesAumento.filter((a) => a.loteId === currentLot.id)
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

            const estimatedKgThisSale =
              matchedSingleAnimal
                ? matchedSingleAnimal.pesoIngresoKg
                : effectiveAnimalMode === 'batch' &&
                  ventaForm.batchSelectedIds.length > 0
                ? Math.round(
                    ventaForm.batchSelectedIds.reduce(
                      (sum, id) =>
                        sum +
                        (lotAnimals.find((a) => a.id === id)?.pesoIngresoKg ??
                          0),
                      0
                    ) * 10
                  ) / 10
                : currentLot && currentLot.cabezas > 0
                ? Math.round(
                    (currentLot.pesoInicialKg / currentLot.cabezas) *
                      Math.max(1, ventaForm.cabezasVendidas) *
                      10
                  ) / 10
                : 0;

            const kilosGanadosThisSale =
              ventaForm.pesoSalidaKg > 0
                ? Math.max(
                    0,
                    Number(
                      (ventaForm.pesoSalidaKg - estimatedKgThisSale).toFixed(1)
                    )
                  )
                : 0;
            const kilosSocioThisSale = Number(
              (
                kilosGanadosThisSale *
                (ventaForm.porcentajeSocio / 100)
              ).toFixed(1)
            );
            const kilosFincaThisSale = Number(
              Math.max(0, kilosGanadosThisSale - kilosSocioThisSale).toFixed(1)
            );
            const valorBrutoSocioThisSale = Math.round(
              kilosSocioThisSale * ventaForm.precioVentaKg
            );
            const netoSocioThisSale =
              valorBrutoSocioThisSale - ventaForm.deducciones;

            const currentMetrics = currentLot
              ? calcMetricasAumento(currentLot)
              : null;
            const currentLotSoldCab = currentLot?.cabezasVendidas ?? 0;
            const disponiblesLote = currentLot
              ? Math.max(0, currentLot.cabezas - currentLotSoldCab)
              : 0;
            const sanidadLotTotal = currentLot
              ? sanidadPorLoteMap.get(currentLot.id) ?? 0
              : 0;

            const projectedCabezas = currentLot
              ? ventaForm.modoAcumulacion === 'sumar'
                ? Math.min(
                    currentLot.cabezas,
                    currentLotSoldCab + ventaForm.cabezasVendidas
                  )
                : Math.min(currentLot.cabezas, ventaForm.cabezasVendidas)
              : 0;
            const projectedBrutoSocio =
              currentLot && currentMetrics
                ? ventaForm.modoAcumulacion === 'sumar'
                  ? currentMetrics.valorBrutoSocio + valorBrutoSocioThisSale
                  : valorBrutoSocioThisSale
                : 0;
            const projectedDeducciones =
              currentLot && currentMetrics
                ? ventaForm.modoAcumulacion === 'sumar'
                  ? currentMetrics.deducciones + ventaForm.deducciones
                  : ventaForm.deducciones
                : 0;
            const projectedPagos =
              currentLot && currentMetrics
                ? ventaForm.modoAcumulacion === 'sumar'
                  ? currentMetrics.pagosRealizados + ventaForm.pagoSocio
                  : ventaForm.pagoSocio
                : 0;
            const projectedNetoSocio =
              projectedBrutoSocio - projectedDeducciones;
            const projectedSaldoSocio = projectedNetoSocio - projectedPagos;

            const saleGdpPreview =
              currentLot &&
              ventaForm.pesoSalidaKg > 0 &&
              estimatedKgThisSale > 0
                ? calcGdpInfo(
                    estimatedKgThisSale,
                    ventaForm.pesoSalidaKg,
                    matchedSingleAnimal?.fechaIngreso ?? currentLot.fechaIngreso,
                    ventaForm.fechaVenta,
                    Math.max(1, ventaForm.cabezasVendidas)
                  )
                : null;

            const precioPromedioCabeza =
              ventaForm.cabezasVendidas > 0 && ventaForm.valorTotalVenta > 0
                ? Math.round(
                    ventaForm.valorTotalVenta / ventaForm.cabezasVendidas
                  )
                : 0;

            return (
              <div className="p-5 space-y-6">
                {lotesAumento.length === 0 ? (
                  <div className="p-8 text-center space-y-3 border border-dashed border-[#CBD7CE] rounded-lg bg-[#FAFBF9]">
                    <p className="text-sm font-medium text-[#2D4236]">
                      Primero registra al menos un lote al aumento en la pestaña Lotes para poder registrar ventas.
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
                    {/* Formulario de Venta al Aumento con menús dinámicos */}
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

                        onRegisterVentaAumento({
                          loteId: currentLot.id,
                          modoAcumulacion: ventaForm.modoAcumulacion,
                          cabezasVendidas: Math.max(0, ventaForm.cabezasVendidas),
                          pesoSalidaKg: Math.max(0, ventaForm.pesoSalidaKg),
                          precioVentaKg: Math.max(0, ventaForm.precioVentaKg),
                          porcentajeSocio: Math.min(
                            100,
                            Math.max(0, ventaForm.porcentajeSocio)
                          ),
                          valorTotalVenta: Math.max(
                            0,
                            ventaForm.valorTotalVenta
                          ),
                          deducciones: Math.max(0, ventaForm.deducciones),
                          pagoSocio: Math.max(0, ventaForm.pagoSocio),
                          fechaVenta: ventaForm.fechaVenta || undefined,
                          comprador: ventaForm.comprador.trim() || undefined,
                          observaciones:
                            ventaForm.observaciones.trim() || undefined,
                          selectedAnimalIds: selectedIds,
                          autoMarcarCantidad:
                            effectiveAnimalMode === 'batch' &&
                            ventaForm.marcarAnimalesVendidos,
                          crearFichaSiNoExiste:
                            effectiveAnimalMode === 'manual' &&
                            ventaForm.crearFichaSiNoExiste,
                        });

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
                            socioId: activeSocioId,
                            loteId: currentLot.id,
                            animalMode: 'single',
                            selectedAnimalId: remainingHotel[0].id,
                            manualAnimalId: '',
                            batchSelectedIds: [],
                            modoAcumulacion: 'sumar',
                            cabezasVendidas: 1,
                            pesoSalidaKg: 0,
                            manualValorTotal: false,
                            valorTotalVenta: 0,
                            deducciones: 0,
                            pagoSocio: 0,
                            observaciones: '',
                          }));
                        } else {
                          setVentaForm((prev) => ({
                            ...prev,
                            socioId: activeSocioId,
                            loteId: currentLot.id,
                            manualAnimalId: '',
                            batchSelectedIds: [],
                            pesoSalidaKg: 0,
                            manualValorTotal: false,
                            valorTotalVenta: 0,
                            deducciones: 0,
                            pagoSocio: 0,
                            observaciones: '',
                          }));
                        }
                      }}
                      className="lg:col-span-7 bg-[#FAFBF9] border border-[#D4DFD7] rounded-lg p-5 space-y-4 text-sm"
                    >
                      <div className="flex items-center justify-between border-b border-[#E4EBE6] pb-3">
                        <div>
                          <h2 className="text-base font-bold text-[#1B4332]">
                            Registrar Venta y Liquidación al Aumento
                          </h2>
                          <p className="text-xs text-[#52665A] mt-0.5">
                            Elige el socio, su lote y el ID / Arete; el animal
                            pasará automáticamente a estado Vendido en su
                            Inventario Individual.
                          </p>
                        </div>
                      </div>

                      {/* Menú 1: Socio */}
                      <div>
                        <label
                          htmlFor="ventas-aumento-socio"
                          className="block text-xs font-semibold text-[#1B4332] mb-1"
                        >
                          Socio Registrado *
                        </label>
                        <select
                          id="ventas-aumento-socio"
                          value={activeSocioId}
                          onChange={(e) => {
                            const nextSocioId = e.target.value;
                            const nextLots = lotesAumento.filter(
                              (l) => l.socioId === nextSocioId
                            );
                            const nextLot = nextLots[0];
                            if (nextLot) {
                              const defaults = createVentaAumentoFormForLot(
                                nextLot,
                                animalesAumento
                              );
                              setVentaForm({
                                ...defaults,
                                fechaVenta: ventaForm.fechaVenta,
                              });
                            } else {
                              setVentaForm({
                                ...ventaForm,
                                socioId: nextSocioId,
                                loteId: '',
                                selectedAnimalId: '',
                                manualAnimalId: '',
                                batchSelectedIds: [],
                              });
                            }
                          }}
                          className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#40916C]"
                        >
                          {socios.map((s) => {
                            const countLots = lotesAumento.filter(
                              (l) => l.socioId === s.id
                            ).length;
                            return (
                              <option key={s.id} value={s.id}>
                                {s.id} — {s.nombre} ({countLots}{' '}
                                {countLots === 1 ? 'lote' : 'lotes'})
                              </option>
                            );
                          })}
                        </select>
                      </div>

                      {!currentLot ? (
                        <div className="p-4 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-900">
                          El socio seleccionado aún no tiene lotes registrados en la pestaña Lotes.
                        </div>
                      ) : (
                        <>
                          {/* Dos menús dinámicos: Lote del socio + ID / Arete del animal */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label
                                htmlFor="ventas-aumento-lote"
                                className="block text-xs font-semibold text-[#1B4332] mb-1"
                              >
                                Lote del socio *
                              </label>
                              <select
                                id="ventas-aumento-lote"
                                value={currentLot.id}
                                onChange={(e) => {
                                  const chosenLot = lotsForSelectedSocio.find(
                                    (l) => l.id === e.target.value
                                  );
                                  if (!chosenLot) return;
                                  const defaults = createVentaAumentoFormForLot(
                                    chosenLot,
                                    animalesAumento
                                  );
                                  setVentaForm({
                                    ...defaults,
                                    fechaVenta: ventaForm.fechaVenta,
                                  });
                                }}
                                className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#40916C]"
                              >
                                {lotsForSelectedSocio.map((l) => {
                                  const sold = l.cabezasVendidas ?? 0;
                                  const disp = Math.max(0, l.cabezas - sold);
                                  return (
                                    <option key={l.id} value={l.id}>
                                      {l.id} · {l.categoria} ({disp}/
                                      {l.cabezas} disp.)
                                    </option>
                                  );
                                })}
                              </select>
                            </div>

                            <div>
                              <label
                                htmlFor="ventas-aumento-animal"
                                className="block text-xs font-semibold text-[#1B4332] mb-1"
                              >
                                ID / Arete del animal *
                              </label>
                              <select
                                id="ventas-aumento-animal"
                                value={selectAnimalValue}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (val === '__BATCH__') {
                                    setVentaForm({
                                      ...ventaForm,
                                      socioId: activeSocioId,
                                      loteId: currentLot.id,
                                      animalMode: 'batch',
                                      selectedAnimalId: '',
                                      manualAnimalId: '',
                                      cabezasVendidas: Math.max(
                                        1,
                                        currentLot.cabezas -
                                          (currentLot.cabezasVendidas ?? 0)
                                      ),
                                    });
                                  } else if (val === '__MANUAL__') {
                                    setVentaForm({
                                      ...ventaForm,
                                      socioId: activeSocioId,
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
                                      socioId: activeSocioId,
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

                          {/* Campo libre manual */}
                          {effectiveAnimalMode === 'manual' && (
                            <div className="p-3 rounded-md bg-white border border-[#B7E4C7] space-y-2">
                              <label
                                htmlFor="ventas-aumento-manual-arete"
                                className="block text-xs font-semibold text-[#1B4332]"
                              >
                                Escribe el ID o Arete del animal vendido *
                              </label>
                              <input
                                id="ventas-aumento-manual-arete"
                                type="text"
                                required
                                list="ventas-aumento-aretes-sugeridos"
                                value={ventaForm.manualAnimalId}
                                onChange={(e) =>
                                  setVentaForm({
                                    ...ventaForm,
                                    manualAnimalId: e.target.value,
                                  })
                                }
                                placeholder={`Ej: ${currentLot.id
                                  .replace(/[^A-Za-z0-9]/g, '')
                                  .slice(0, 4)}-01`}
                                className="w-full px-3 py-2 text-sm font-mono border border-[#40916C] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#40916C]"
                              />
                              <datalist id="ventas-aumento-aretes-sugeridos">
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
                                          crearFichaSiNoExiste:
                                            e.target.checked,
                                        })
                                      }
                                    />
                                    <span>
                                      Si este arete no existe en Inventario
                                      Individual, crearlo automáticamente en
                                      estado <strong>Vendido</strong>.
                                    </span>
                                  </label>
                                )}
                            </div>
                          )}

                          {/* Confirmación visual */}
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
                                    {matchedSingleAnimal.pesoIngresoKg} kg)
                                    pasará automáticamente a estado{' '}
                                    <strong>Vendido</strong> en Inventario
                                    Individual.
                                  </span>
                                )}
                              </div>
                            )}

                          {/* Modo acumulación */}
                          {(currentLotSoldCab > 0 ||
                            currentLot.pesoVentaKg > 0) && (
                            <div className="flex flex-wrap items-center gap-3 text-xs bg-white border border-[#E4EBE6] rounded-md px-3 py-2">
                              <span className="font-semibold text-[#1B4332]">
                                Modo de venta:
                              </span>
                              <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#3C5145]">
                                <input
                                  type="radio"
                                  name="ventasAumentoModoAcum"
                                  checked={
                                    ventaForm.modoAcumulacion === 'sumar'
                                  }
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
                                  name="ventasAumentoModoAcum"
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

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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

                            <div>
                              <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                                % Reparto Socio
                              </label>
                              <input
                                type="number"
                                min={0}
                                max={100}
                                step="0.5"
                                value={ventaForm.porcentajeSocio}
                                onChange={(e) =>
                                  setVentaForm({
                                    ...ventaForm,
                                    porcentajeSocio: Math.min(
                                      100,
                                      Math.max(0, Number(e.target.value) || 0)
                                    ),
                                  })
                                }
                                className="w-full px-3 py-2 text-sm font-mono border border-[#CBD7CE] rounded-md bg-white"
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
                                required
                                value={ventaForm.pesoSalidaKg}
                                onChange={(e) => {
                                  const peso = Math.max(
                                    0,
                                    Number(e.target.value) || 0
                                  );
                                  setVentaForm((prev) => ({
                                    ...prev,
                                    pesoSalidaKg: peso,
                                    valorTotalVenta: prev.manualValorTotal
                                      ? prev.valorTotalVenta
                                      : Math.round(peso * prev.precioVentaKg),
                                  }));
                                }}
                                className="w-full px-3 py-2 text-sm font-mono border border-[#CBD7CE] rounded-md bg-white"
                              />
                              <p className="text-[11px] text-[#52665A] mt-0.5 tabular-nums">
                                Base ingreso ref.: {formatKg(estimatedKgThisSale)}
                              </p>
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                                Precio / kg de Venta ($) *
                              </label>
                              <input
                                type="number"
                                min={0}
                                required
                                value={ventaForm.precioVentaKg}
                                onChange={(e) => {
                                  const precio = Math.max(
                                    0,
                                    Number(e.target.value) || 0
                                  );
                                  setVentaForm((prev) => ({
                                    ...prev,
                                    precioVentaKg: precio,
                                    valorTotalVenta: prev.manualValorTotal
                                      ? prev.valorTotalVenta
                                      : Math.round(prev.pesoSalidaKg * precio),
                                  }));
                                }}
                                className="w-full px-3 py-2 text-sm font-mono border border-[#CBD7CE] rounded-md bg-white"
                              />
                              <p className="text-[11px] text-[#52665A] mt-0.5">
                                Para liquidar kg del socio
                              </p>
                            </div>

                            <div>
                              <div className="flex items-center justify-between mb-1">
                                <label className="text-xs font-semibold text-[#1B4332]">
                                  Valor Total Venta ($)
                                </label>
                                <label className="inline-flex items-center gap-1 text-[11px] text-[#52665A] cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={ventaForm.manualValorTotal}
                                    onChange={(e) => {
                                      const manual = e.target.checked;
                                      setVentaForm((prev) => ({
                                        ...prev,
                                        manualValorTotal: manual,
                                        valorTotalVenta: manual
                                          ? prev.valorTotalVenta
                                          : Math.round(
                                              prev.pesoSalidaKg *
                                                prev.precioVentaKg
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
                                disabled={!ventaForm.manualValorTotal}
                                value={ventaForm.valorTotalVenta}
                                onChange={(e) =>
                                  setVentaForm({
                                    ...ventaForm,
                                    valorTotalVenta: Math.max(
                                      0,
                                      Number(e.target.value) || 0
                                    ),
                                  })
                                }
                                className="w-full px-3 py-2 text-sm font-mono font-semibold border border-[#CBD7CE] rounded-md bg-white disabled:bg-[#EDF7EF] disabled:text-[#1B4332]"
                              />
                              <p className="text-[11px] text-[#52665A] mt-0.5">
                                {ventaForm.manualValorTotal
                                  ? 'Valor manual'
                                  : 'Peso × Precio/kg'}
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                                Deducciones al Socio ($)
                              </label>
                              <input
                                type="number"
                                min={0}
                                value={ventaForm.deducciones}
                                onChange={(e) =>
                                  setVentaForm({
                                    ...ventaForm,
                                    deducciones: Math.max(
                                      0,
                                      Number(e.target.value) || 0
                                    ),
                                  })
                                }
                                className="w-full px-3 py-2 text-sm font-mono border border-[#CBD7CE] rounded-md bg-white"
                              />
                              {sanidadLotTotal > 0 && (
                                <div className="mt-1 flex flex-wrap items-center justify-between gap-1 text-[11px] text-[#3C5145]">
                                  <span>
                                    Sanidad lote:{' '}
                                    <strong className="font-mono">
                                      {formatCurrency(sanidadLotTotal)}
                                    </strong>
                                  </span>
                                  {ventaForm.deducciones !== sanidadLotTotal && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setVentaForm({
                                          ...ventaForm,
                                          deducciones: sanidadLotTotal,
                                        })
                                      }
                                      className="px-2 py-0.5 rounded bg-[#EDF7EF] hover:bg-[#D8F3DC] text-[#1B4332] border border-[#B7E4C7] font-medium cursor-pointer"
                                    >
                                      Aplicar
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                                Abono / Pago al Socio ($)
                              </label>
                              <input
                                type="number"
                                min={0}
                                value={ventaForm.pagoSocio}
                                onChange={(e) =>
                                  setVentaForm({
                                    ...ventaForm,
                                    pagoSocio: Math.max(
                                      0,
                                      Number(e.target.value) || 0
                                    ),
                                  })
                                }
                                className="w-full px-3 py-2 text-sm font-mono border border-[#CBD7CE] rounded-md bg-white"
                              />
                              {netoSocioThisSale > 0 &&
                                ventaForm.pagoSocio !== netoSocioThisSale && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setVentaForm({
                                        ...ventaForm,
                                        pagoSocio: Math.max(
                                          0,
                                          netoSocioThisSale
                                        ),
                                      })
                                    }
                                    className="mt-1 px-2 py-0.5 text-[11px] rounded bg-[#EDF7EF] hover:bg-[#D8F3DC] text-[#1B4332] border border-[#B7E4C7] font-medium cursor-pointer"
                                  >
                                    Pagar neto ({formatCurrency(netoSocioThisSale)})
                                  </button>
                                )}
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
                                placeholder="Ej. Báscula finca, liquidación parcial..."
                                className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white"
                              />
                            </div>
                          </div>

                          {/* Selección múltiple o automática en lote/cantidad */}
                          {effectiveAnimalMode === 'batch' &&
                            enHotelAnimals.length > 0 && (
                              <div className="space-y-2 p-3 rounded-md bg-white border border-[#E4EBE6]">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-semibold text-[#1B4332]">
                                    Aretes a marcar como Vendido en Inventario
                                    Individual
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
                                          marcarAnimalesVendidos:
                                            e.target.checked,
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
                              <span>Guardar Venta al Aumento</span>
                            </button>
                          </div>
                        </>
                      )}
                    </form>

                    {/* Dashboard en vivo: Liquidación 50% al Socio */}
                    <div className="lg:col-span-5 space-y-4">
                      <div className="bg-white border border-[#D4DFD7] rounded-lg p-5 space-y-4">
                        <div className="flex items-center justify-between border-b border-[#E4EBE6] pb-3">
                          <h3 className="text-sm font-bold text-[#1B4332]">
                            Dashboard de Venta y Liquidación {ventaForm.porcentajeSocio}%
                          </h3>
                          {currentLot && (
                            <span className="px-2 py-0.5 text-[11px] font-mono font-semibold rounded bg-[#D8F3DC] text-[#1B4332]">
                              {currentLot.id}
                            </span>
                          )}
                        </div>

                        {currentLot && currentMetrics ? (
                          <>
                            <div className="grid grid-cols-2 gap-3">
                              <div className="p-3 rounded-md bg-[#FAFBF9] border border-[#E4EBE6]">
                                <p className="text-[11px] font-medium text-[#52665A]">
                                  Valor Total de Venta
                                </p>
                                <p className="text-lg font-bold font-mono text-[#1B4332] mt-1 tabular-nums">
                                  {formatCurrency(ventaForm.valorTotalVenta)}
                                </p>
                                <p className="text-[11px] text-[#52665A] mt-0.5 tabular-nums">
                                  {precioPromedioCabeza > 0
                                    ? `${formatCurrency(
                                        precioPromedioCabeza
                                      )} / cab.`
                                    : 'Peso × Precio/kg'}
                                </p>
                              </div>

                              <div className="p-3 rounded-md bg-[#FAFBF9] border border-[#E4EBE6]">
                                <p className="text-[11px] font-medium text-[#52665A]">
                                  Kilos Ganados / Reparto
                                </p>
                                <p className="text-lg font-bold font-mono text-[#1B4332] mt-1 tabular-nums">
                                  {formatKg(kilosGanadosThisSale)}
                                </p>
                                <p className="text-[11px] text-[#52665A] mt-0.5 tabular-nums">
                                  Socio: {formatKg(kilosSocioThisSale)} · Finca:{' '}
                                  {formatKg(kilosFincaThisSale)}
                                </p>
                              </div>
                            </div>

                            <div className="p-3.5 rounded-md bg-[#F7FAF8] border border-[#E4EBE6] text-xs space-y-2 tabular-nums">
                              <div className="flex justify-between">
                                <span className="text-[#52665A]">Socio:</span>
                                <strong className="text-[#111C16]">
                                  {socioMap.get(currentLot.socioId)?.nombre ??
                                    currentLot.socioId}
                                </strong>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-[#52665A]">
                                  Estado del lote ({currentLot.cabezas} cab.):
                                </span>
                                <strong className="text-[#111C16]">
                                  {currentLotSoldCab} vendidas · {disponiblesLote}{' '}
                                  disponibles
                                </strong>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-[#52665A]">
                                  Peso base ingreso / Salida:
                                </span>
                                <strong className="font-mono text-[#111C16]">
                                  {formatKg(estimatedKgThisSale)} →{' '}
                                  {formatKg(ventaForm.pesoSalidaKg)}
                                </strong>
                              </div>
                              {saleGdpPreview && (
                                <div className="flex justify-between">
                                  <span className="text-[#52665A]">
                                    GDP / Rendimiento ({saleGdpPreview.dias} d):
                                  </span>
                                  <strong className="font-mono text-[#1B4332]">
                                    {saleGdpPreview.gdpKgDia !== null
                                      ? `${saleGdpPreview.gdpKgDia.toFixed(
                                          2
                                        )} kg/d`
                                      : '—'}
                                    {saleGdpPreview.rendimientoPct !== null
                                      ? ` · ${
                                          saleGdpPreview.rendimientoPct >= 0
                                            ? '+'
                                            : ''
                                        }${saleGdpPreview.rendimientoPct.toFixed(
                                          1
                                        )}%`
                                      : ''}
                                  </strong>
                                </div>
                              )}
                              <div className="flex justify-between pt-1 border-t border-[#E4EBE6]">
                                <span className="text-[#52665A]">
                                  Valor Bruto Socio ({ventaForm.porcentajeSocio}%):
                                </span>
                                <strong className="font-mono text-[#1B4332]">
                                  {formatCurrency(valorBrutoSocioThisSale)}
                                </strong>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-[#52665A]">
                                  Neto esta venta (- deducciones):
                                </span>
                                <strong className="font-mono text-[#1B4332]">
                                  {formatCurrency(netoSocioThisSale)}
                                </strong>
                              </div>
                              {sanidadLotTotal > 0 && (
                                <div className="flex justify-between">
                                  <span className="text-[#52665A]">
                                    Gastos / Sanidad del lote:
                                  </span>
                                  <strong className="font-mono text-[#3C5145]">
                                    {formatCurrency(sanidadLotTotal)}
                                  </strong>
                                </div>
                              )}
                            </div>

                            <div className="p-4 rounded-md bg-[#EDF7EF] border border-[#B7E4C7] space-y-2 tabular-nums">
                              <div className="flex items-center justify-between text-xs">
                                <span className="text-[#3C5145]">
                                  Vendido proyectado en lote:
                                </span>
                                <strong className="font-mono text-[#1B4332]">
                                  {projectedCabezas}/{currentLot.cabezas} cab. ·
                                  Neto Socio {formatCurrency(projectedNetoSocio)}
                                </strong>
                              </div>
                              <div className="flex items-center justify-between text-xs">
                                <span className="text-[#3C5145]">
                                  Pagos acumulados proyectados:
                                </span>
                                <strong className="font-mono text-[#1B4332]">
                                  {formatCurrency(projectedPagos)}
                                </strong>
                              </div>
                              <div className="flex items-center justify-between pt-2 border-t border-[#CBEAD3]">
                                <span className="text-xs font-semibold text-[#1B4332]">
                                  Saldo Pendiente Proyectado al Socio:
                                </span>
                                <strong
                                  className={`font-mono text-base ${
                                    projectedSaldoSocio > 0
                                      ? 'text-amber-700'
                                      : 'text-[#1B4332]'
                                  }`}
                                >
                                  {formatCurrency(projectedSaldoSocio)}
                                </strong>
                              </div>
                            </div>
                          </>
                        ) : (
                          <p className="text-xs text-[#52665A]">
                            Selecciona un socio con lotes para ver la liquidación en vivo.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Historial Detallado de Ventas al Aumento */}
                <div className="border border-[#D4DFD7] rounded-lg overflow-hidden">
                  <div className="px-4 py-2.5 bg-[#FAFBF9] border-b border-[#E4EBE6] flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-bold text-[#1B4332]">
                        Historial Detallado de Ventas al Aumento (
                        {filteredVentas.length})
                      </h3>
                      <p className="text-[11px] text-[#52665A]">
                        Cada venta parcial se guarda e incluye hoja dedicada
                        &quot;Ventas_Aumento_Detalle&quot; al exportar a Excel.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onExportCsv('ventas_aumento')}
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
                      Aún no hay ventas al aumento registradas en el historial
                      para los filtros actuales.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#EDF7EF] text-[#1B4332] border-b border-[#D4DFD7]">
                            <th className="py-2 px-3 font-semibold whitespace-nowrap">
                              ID Venta
                            </th>
                            <th className="py-2 px-3 font-semibold whitespace-nowrap">
                              Fecha
                            </th>
                            <th className="py-2 px-3 font-semibold whitespace-nowrap">
                              Socio
                            </th>
                            <th className="py-2 px-3 font-semibold whitespace-nowrap">
                              Lote
                            </th>
                            <th className="py-2 px-3 font-semibold whitespace-nowrap">
                              Arete / Detalle
                            </th>
                            <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">
                              Cab.
                            </th>
                            <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">
                              Peso Base
                            </th>
                            <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">
                              Peso Salida
                            </th>
                            <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">
                              Precio/kg
                            </th>
                            <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">
                              GDP / Rend.
                            </th>
                            <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">
                              Kg Ganados
                            </th>
                            <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">
                              Kg Socio
                            </th>
                            <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">
                              Bruto Socio
                            </th>
                            <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">
                              Deduc.
                            </th>
                            <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">
                              Pago
                            </th>
                            <th className="py-2 px-3 font-semibold whitespace-nowrap">
                              Comprador
                            </th>
                            <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">
                              Acción
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E8EFEA]">
                          {filteredVentas.map((v) => {
                            const socio = socioMap.get(v.socioId);
                            const lote = loteAumentoMap.get(v.loteId);
                            const baseFecha =
                              lote?.fechaIngreso ?? v.fecha;
                            const saleGdp =
                              v.pesoSalidaKg > 0 && v.pesoIngresoBaseKg > 0
                                ? calcGdpInfo(
                                    v.pesoIngresoBaseKg,
                                    v.pesoSalidaKg,
                                    baseFecha,
                                    v.fecha,
                                    Math.max(1, v.cabezas)
                                  )
                                : null;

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
                                  {socio?.nombre ?? v.socioId}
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
                                  {formatKg(v.pesoIngresoBaseKg)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums">
                                  {formatKg(v.pesoSalidaKg)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums">
                                  {formatCurrency(v.precioVentaKg)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                                  {saleGdp && saleGdp.gdpKgDia !== null ? (
                                    <div>
                                      <div className="font-semibold text-[#1B4332]">
                                        {saleGdp.gdpKgDia.toFixed(2)} kg/d
                                      </div>
                                      <div className="text-[11px] text-[#52665A]">
                                        {saleGdp.rendimientoPct !== null
                                          ? `${
                                              saleGdp.rendimientoPct >= 0
                                                ? '+'
                                                : ''
                                            }${saleGdp.rendimientoPct.toFixed(
                                              1
                                            )}%`
                                          : ''}
                                      </div>
                                    </div>
                                  ) : (
                                    <span className="text-[#6B7D72]">—</span>
                                  )}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums">
                                  {formatKg(v.kilosGanados)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums text-[#1B4332]">
                                  {formatKg(v.kilosSocio)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-[#1B4332]">
                                  {formatCurrency(v.valorBrutoSocio)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums">
                                  {formatCurrency(v.deducciones)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums">
                                  {formatCurrency(v.pagoSocio)}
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
                                          kind: 'venta_aumento',
                                          folio: v.id,
                                          fechaVenta: v.fecha,
                                          socioId: v.socioId,
                                          socioNombre:
                                            socio?.nombre ?? v.socioId,
                                          socioContacto: socio?.contacto,
                                          loteId: v.loteId,
                                          categoria:
                                            lote?.categoria ||
                                            'Ganado al Aumento',
                                          descripcionLote:
                                            lote?.descripcionLote || v.loteId,
                                          fechaIngreso: baseFecha,
                                          areteDetalle: v.areteDetalle,
                                          cabezas: v.cabezas,
                                          pesoIngresoBaseKg:
                                            v.pesoIngresoBaseKg,
                                          pesoSalidaKg: v.pesoSalidaKg,
                                          precioVentaKg: v.precioVentaKg,
                                          porcentajeSocio: v.porcentajeSocio,
                                          kilosGanados: v.kilosGanados,
                                          kilosSocio: v.kilosSocio,
                                          kilosFinca: v.kilosFinca,
                                          valorTotalVenta: v.valorTotalVenta,
                                          valorBrutoSocio: v.valorBrutoSocio,
                                          deducciones: v.deducciones,
                                          netoPagarSocio:
                                            v.valorBrutoSocio - v.deducciones,
                                          pagoSocio: v.pagoSocio,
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
                                          label: `${v.id} (${
                                            v.areteDetalle
                                          } — ${formatCurrency(
                                            v.valorBrutoSocio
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
                                filteredVentas.reduce(
                                  (s, v) => s + v.pesoIngresoBaseKg,
                                  0
                                )
                              )}
                            </td>
                            <td className="py-2 px-3 text-right font-mono">
                              {formatKg(
                                filteredVentas.reduce(
                                  (s, v) => s + v.pesoSalidaKg,
                                  0
                                )
                              )}
                            </td>
                            <td className="py-2 px-3 text-right font-mono">—</td>
                            <td className="py-2 px-3 text-right font-mono">—</td>
                            <td className="py-2 px-3 text-right font-mono">
                              {formatKg(
                                filteredVentas.reduce(
                                  (s, v) => s + v.kilosGanados,
                                  0
                                )
                              )}
                            </td>
                            <td className="py-2 px-3 text-right font-mono">
                              {formatKg(
                                filteredVentas.reduce(
                                  (s, v) => s + v.kilosSocio,
                                  0
                                )
                              )}
                            </td>
                            <td className="py-2 px-3 text-right font-mono">
                              {formatCurrency(
                                filteredVentas.reduce(
                                  (s, v) => s + v.valorBrutoSocio,
                                  0
                                )
                              )}
                            </td>
                            <td className="py-2 px-3 text-right font-mono">
                              {formatCurrency(
                                filteredVentas.reduce(
                                  (s, v) => s + v.deducciones,
                                  0
                                )
                              )}
                            </td>
                            <td className="py-2 px-3 text-right font-mono">
                              {formatCurrency(
                                filteredVentas.reduce(
                                  (s, v) => s + v.pagoSocio,
                                  0
                                )
                              )}
                            </td>
                            <td colSpan={2} />
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  )}
                </div>

                {/* Tabla Resumen de Liquidación 50% por Lote (PDF, $ Pago y Seleccionar) */}
                {filteredLotesVentas.length > 0 && (
                  <div className="border border-[#D4DFD7] rounded-lg overflow-hidden">
                    <div className="px-4 py-2.5 bg-[#FAFBF9] border-b border-[#E4EBE6] flex items-center justify-between">
                      <h3 className="text-xs font-bold text-[#1B4332]">
                        Resumen de Ventas y Liquidación 50% por Lote (
                        {filteredLotesVentas.length})
                      </h3>
                      <span className="text-[11px] text-[#52665A]">
                        Registra abonos con &quot;Pago&quot;, imprime PDF o
                        carga el lote en el formulario
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#EDF7EF] text-[#1B4332] border-b border-[#D4DFD7]">
                            <th className="py-2 px-3 font-semibold">Lote</th>
                            <th className="py-2 px-3 font-semibold">Socio</th>
                            <th className="py-2 px-3 font-semibold text-right">
                              Vendidas / Tot.
                            </th>
                            <th className="py-2 px-3 font-semibold text-right">
                              P. Inicial
                            </th>
                            <th className="py-2 px-3 font-semibold text-right">
                              P. Venta
                            </th>
                            <th className="py-2 px-3 font-semibold text-right">
                              Kg Ganados
                            </th>
                            <th className="py-2 px-3 font-semibold text-right">
                              Kg Socio
                            </th>
                            <th className="py-2 px-3 font-semibold text-right">
                              Bruto Socio
                            </th>
                            <th className="py-2 px-3 font-semibold text-right">
                              Deduc.
                            </th>
                            <th className="py-2 px-3 font-semibold text-right">
                              Neto Socio
                            </th>
                            <th className="py-2 px-3 font-semibold text-right">
                              Pagado
                            </th>
                            <th className="py-2 px-3 font-semibold text-right">
                              Saldo Pend.
                            </th>
                            <th className="py-2 px-3 font-semibold text-right">
                              Acción
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E8EFEA]">
                          {filteredLotesVentas.map((lote) => {
                            const socio = socioMap.get(lote.socioId);
                            const m = calcMetricasAumento(lote);
                            const soldCab = lote.cabezasVendidas ?? 0;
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
                                  {socio?.nombre ?? lote.socioId}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums">
                                  {soldCab} / {lote.cabezas}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums">
                                  {formatKg(lote.pesoInicialKg)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums">
                                  {m.tieneVenta
                                    ? formatKg(lote.pesoVentaKg)
                                    : 'Pendiente'}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums">
                                  {formatKg(m.kilosGanados)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums text-[#1B4332]">
                                  {formatKg(m.kilosSocio)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums">
                                  {formatCurrency(m.valorBrutoSocio)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums">
                                  {formatCurrency(m.deducciones)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-[#1B4332]">
                                  {formatCurrency(m.netoPagarSocio)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums">
                                  {formatCurrency(m.pagosRealizados)}
                                </td>
                                <td
                                  className={`py-2 px-3 text-right font-mono tabular-nums font-semibold ${
                                    m.saldoPendiente > 0
                                      ? 'text-amber-700'
                                      : 'text-[#1B4332]'
                                  }`}
                                >
                                  {formatCurrency(m.saldoPendiente)}
                                </td>
                                <td className="py-2 px-3 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onOpenReceipt({
                                          kind: 'liquidacion_aumento',
                                          folio: `LIQ-${lote.id}`,
                                          fechaLiquidacion:
                                            lote.fechaLiquidacion ||
                                            getTodayIsoDate(),
                                          socioId: lote.socioId,
                                          socioNombre:
                                            socio?.nombre ?? lote.socioId,
                                          socioContacto: socio?.contacto,
                                          loteId: lote.id,
                                          categoria:
                                            lote.categoria ||
                                            'Novillos Levante',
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
                                          abonoNuevo: Math.max(
                                            0,
                                            m.saldoPendiente
                                          ),
                                          pagosTotales: lote.pagosRealizados,
                                          fechaLiquidacion:
                                            lote.fechaLiquidacion ||
                                            getTodayIsoDate(),
                                          observaciones:
                                            lote.observaciones || '',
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
                                        setVentaForm(
                                          createVentaAumentoFormForLot(
                                            lote,
                                            animalesAumento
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

      {/* Modal Lote al Aumento */}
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
                const originalLot = loteAumentoMap.get(loteModal.form.id);
                const directSaleChange =
                  !originalLot ||
                  originalLot.pesoVentaKg !== loteModal.form.pesoVentaKg ||
                  originalLot.precioVentaKg !== loteModal.form.precioVentaKg ||
                  originalLot.porcentajeSocio !==
                    loteModal.form.porcentajeSocio;
                const hasLotSales = ventasAumento.some(
                  (v) => v.loteId === loteModal.form.id
                );
                const fletePorCab = getFletePorCabeza(loteModal.form);
                const fleteTotal = calcFleteTotal(
                  loteModal.form.cabezas,
                  fletePorCab
                );
                onSaveLoteAumento(
                  {
                    ...loteModal.form,
                    categoria:
                      loteModal.form.categoria.trim() || 'Novillos Levante',
                    raza: (loteModal.form.raza ?? '').trim() || 'Cebú Comercial',
                    fletePorCabeza: fletePorCab,
                    fleteComision: fleteTotal,
                    valorBrutoSocioAcum:
                      !hasLotSales || directSaleChange
                        ? undefined
                        : loteModal.form.valorBrutoSocioAcum,
                    pesoBaseVendidoKg:
                      !hasLotSales || directSaleChange
                        ? undefined
                        : loteModal.form.pesoBaseVendidoKg,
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
                    onChange={(e) => {
                      const cabezas = Math.max(1, Number(e.target.value) || 0);
                      setLoteModal((prev) => {
                        if (!prev) return null;
                        const fletePorCab = getFletePorCabeza(prev.form);
                        const fleteTotal = calcFleteTotal(cabezas, fletePorCab);
                        return {
                          ...prev,
                          form: {
                            ...prev.form,
                            cabezas,
                            fletePorCabeza: fletePorCab,
                            fleteComision: fleteTotal,
                          },
                        };
                      });
                    }}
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
                        return {
                          ...prev,
                          form: {
                            ...prev.form,
                            fletePorCabeza: fletePorCab,
                            fleteComision: fleteTotal,
                          },
                        };
                      });
                    }}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD7CE] rounded-md"
                  />
                  <p className="text-[11px] text-[#3C5145] mt-1 tabular-nums">
                    Flete total ({loteModal.form.cabezas} cab. ×{' '}
                    {formatCurrency(getFletePorCabeza(loteModal.form))}):{' '}
                    <strong className="font-mono text-[#1B4332]">
                      {formatCurrency(
                        loteModal.form.fleteComision ??
                          calcFleteTotal(
                            loteModal.form.cabezas,
                            getFletePorCabeza(loteModal.form)
                          )
                      )}
                    </strong>
                  </p>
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
                          valorBrutoSocioAcum: undefined,
                          pesoBaseVendidoKg: undefined,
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
                          valorBrutoSocioAcum: undefined,
                          pesoBaseVendidoKg: undefined,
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
                <div className="col-span-2 sm:col-span-3 pt-1.5 mt-0.5 border-t border-[#CBE7D5] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#3C5145]">
                  <span>
                    Flete ({loteModal.form.cabezas} cab. ×{' '}
                    {formatCurrency(getFletePorCabeza(loteModal.form))}):{' '}
                    <strong className="font-mono text-[#1B4332]">
                      {formatCurrency(
                        loteModal.form.fleteComision ??
                          calcFleteTotal(
                            loteModal.form.cabezas,
                            getFletePorCabeza(loteModal.form)
                          )
                      )}
                    </strong>
                  </span>
                  {loteModalSanidadTotal > 0 && (
                    <span>
                      Gastos/sanidad vinculados:{' '}
                      <strong className="font-mono text-[#1B4332]">
                        {formatCurrency(loteModalSanidadTotal)}
                      </strong>
                    </span>
                  )}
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

      {/* Modal Animal Individual al Aumento con Raza, Sexo, Estado y Sumatoria del Lote */}
      {animalModal &&
        (() => {
          const targetLot = loteAumentoMap.get(animalModal.form.loteId);
          const excludeId = animalModal.isNew
            ? animalModal.form.id.trim().toLowerCase()
            : (animalModal.originalId || animalModal.form.id).toLowerCase();
          const otherLotAnimals = animalesAumento.filter(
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
            ? Math.round((projectedLotSumKg - targetLot.pesoInicialKg) * 10) / 10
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
                      ? 'Registrar Animal Individual (Aumento)'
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
                    const cleanAnimal: AnimalAumento = {
                      ...animalModal.form,
                      id: animalModal.form.id.trim(),
                      raza: animalModal.form.raza.trim() || 'Cebú Comercial',
                    };
                    onSaveAnimalAumento(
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
                          const chosenLot = lotesAumento.find(
                            (l) => l.id === e.target.value
                          );
                          setAnimalModal({
                            ...animalModal,
                            form: {
                              ...animalModal.form,
                              loteId: e.target.value,
                              socioId:
                                chosenLot?.socioId ?? animalModal.form.socioId,
                              raza: animalModal.isNew
                                ? chosenLot?.raza || animalModal.form.raza
                                : animalModal.form.raza,
                            },
                          });
                        }}
                        className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white"
                      >
                        {lotesAumento.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.id}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#1B4332] mb-1">
                        Socio
                      </label>
                      <select
                        value={animalModal.form.socioId}
                        onChange={(e) =>
                          setAnimalModal({
                            ...animalModal,
                            form: {
                              ...animalModal.form,
                              socioId: e.target.value,
                            },
                          })
                        }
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
                        htmlFor="animal-aumento-raza-select"
                        className="block text-xs font-semibold text-[#1B4332] mb-1"
                      >
                        Raza *
                      </label>
                      <RazaGanadoSelect
                        id="animal-aumento-raza-select"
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
                        <span>
                          Sumatoria del lote {targetLot.id} (
                          {otherLotAnimals.length + 1}/{targetLot.cabezas}{' '}
                          cab.):
                        </span>
                        <strong className="font-mono">
                          {formatKg(projectedLotSumKg)}
                        </strong>
                      </div>
                      <div className="flex justify-between text-[11px] text-[#3C5145]">
                        <span>Peso inicial en pestaña Lotes:</span>
                        <span className="font-mono">
                          {formatKg(targetLot.pesoInicialKg)}{' '}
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
                          Sincronizar Peso Inicial de {targetLot.id} (
                          {formatKg(projectedLotSumKg)}) al guardar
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
                    ' También se eliminarán los lotes, fichas individuales, ventas, pesajes y registros de sanidad asociados a este socio.'}
                  {confirmDelete.type === 'lote' &&
                    ' También se eliminarán las fichas individuales, ventas, pesajes y registros de sanidad de este lote.'}
                  {confirmDelete.type === 'venta' &&
                    ' Se revertirán los totales de venta del lote y los aretes volverán a estado En Hotel.'}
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
                  } else if (confirmDelete.type === 'animal') {
                    onDeleteAnimalAumento(confirmDelete.id);
                  } else if (confirmDelete.type === 'venta') {
                    onDeleteVentaAumento(confirmDelete.id);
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
