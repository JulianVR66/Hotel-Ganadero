import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';
import {
  AnimalAumento,
  AnimalPropio,
  AppDataState,
  BusinessTab,
  DiskBackupItem,
  EstadoAnimal,
  Integrante,
  LocalBackupSnapshot,
  LocalStoragePaths,
  LoteAumento,
  LotePropio,
  PesajeRecord,
  SanidadGastoRecord,
  SexoAnimal,
  SocioAumento,
  VentaAumentoPayload,
  VentaParcialAumento,
  VentaParcialPropio,
  VentaPropioPayload,
} from './types/cattle';
import {
  calcMetricasAumento,
  generateNextVentaAumentoId,
  generateNextVentaPropioId,
} from './utils/format';
import { createInitialDataState } from './data/initialData';
import {
  createLocalSnapshot,
  createManualDiskBackup,
  deleteDiskBackup,
  deleteLocalSnapshot,
  downloadDiskBackupFile,
  downloadJsonBackup,
  fetchDiskBackups,
  fetchServerInitialState,
  hasStoredBrowserState,
  loadAppState,
  loadSnapshots,
  openDiskBackupsFolder,
  persistStateToServer,
  readIndexedDbState,
  restoreDiskBackup,
  saveBrowserOnlyState,
  sendCloseBackupBeacon,
} from './utils/storage';
import {
  CsvSection,
  ImportPreviewResult,
  exportAllToSingleCsv,
  exportSectionToCsv,
  exportSectionToXlsx,
  exportToXlsx,
  parseImportFile,
} from './utils/excel';
import { TopHeader } from './components/TopHeader';
import { GanadoPropioView } from './components/GanadoPropioView';
import { GanadoAumentoView } from './components/GanadoAumentoView';
import { ResumenIndependienteView } from './components/ResumenIndependienteView';
import { InstruccionesView } from './components/InstruccionesView';
import { BackupModal } from './components/BackupModal';
import { ImportModal } from './components/ImportModal';
import {
  ReceiptModalData,
  VentaReceiptModal,
} from './components/VentaReceiptModal';

interface ToastMessage {
  id: number;
  type: 'success' | 'error';
  text: string;
}

export default function App() {
  const [data, setData] = useState<AppDataState>(() => loadAppState());
  const [snapshots, setSnapshots] = useState<LocalBackupSnapshot[]>(() =>
    loadSnapshots()
  );
  const [diskConnected, setDiskConnected] = useState(false);
  const [diskPaths, setDiskPaths] = useState<LocalStoragePaths | null>(null);
  const [diskBackups, setDiskBackups] = useState<DiskBackupItem[]>([]);
  const [activeTab, setActiveTab] = useState<BusinessTab>('propio');
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [importPreview, setImportPreview] =
    useState<ImportPreviewResult | null>(null);
  const [receiptData, setReceiptData] = useState<ReceiptModalData | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const latestDataRef = useRef<AppDataState>(data);
  latestDataRef.current = data;

  const showToast = (type: 'success' | 'error', text: string) => {
    const id = Date.now();
    setToast({ id, type, text });
  };

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  // Hidratar desde almacenamiento local persistente del PC (y respaldo al iniciar)
  useEffect(() => {
    let active = true;
    const hadBrowserBefore = hasStoredBrowserState();

    (async () => {
      const serverInit = await fetchServerInitialState();
      if (!active) return;

      if (serverInit.connected) {
        setDiskConnected(true);
        if (serverInit.paths) setDiskPaths(serverInit.paths);

        if (serverInit.existed && serverInit.state) {
          const synced = saveBrowserOnlyState(serverInit.state);
          setData(synced);
        } else if (hadBrowserBefore) {
          // Si ya existían datos previos en el navegador antes de crear el archivo en disco, sincronizarlos
          await persistStateToServer(
            latestDataRef.current,
            'Sincronización inicial desde navegador al archivo local',
            true
          );
        } else if (serverInit.state) {
          const synced = saveBrowserOnlyState(serverInit.state);
          setData(synced);
        }

        const listRes = await fetchDiskBackups();
        if (active && listRes.connected) {
          setDiskBackups(listRes.backups);
          if (listRes.paths) setDiskPaths(listRes.paths);
        }
      } else {
        // Fallback offline sin backend: verificar IndexedDB si localStorage estuviera vacío
        if (!hadBrowserBefore) {
          const idbState = await readIndexedDbState();
          if (active && idbState) {
            setData(saveBrowserOnlyState(idbState));
          }
        }
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  // Respaldo automático al cerrar o recargar la aplicación
  useEffect(() => {
    const handleBeforeUnload = () => {
      saveBrowserOnlyState(latestDataRef.current);
      sendCloseBackupBeacon(latestDataRef.current);
    };
    window.addEventListener('pagehide', handleBeforeUnload);
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('pagehide', handleBeforeUnload);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, []);

  const syncToDisk = async (
    stateToPersist: AppDataState,
    motivo: string,
    createBackup = true
  ) => {
    const res = await persistStateToServer(stateToPersist, motivo, createBackup);
    if (res.ok) {
      setDiskConnected(true);
      if (Array.isArray(res.backups)) {
        setDiskBackups(res.backups);
      }
    }
  };

  const updateState = (
    updater: (prev: AppDataState) => AppDataState,
    motivo = 'Actualización de registro',
    createDiskBackup = true
  ) => {
    let savedNext: AppDataState | null = null;
    setData((prev) => {
      const next = updater(prev);
      savedNext = saveBrowserOnlyState(next);
      return savedNext;
    });
    // Persistir en archivo local del PC y crear respaldo automático con fecha y hora
    queueMicrotask(() => {
      if (savedNext) {
        void syncToDisk(savedNext, motivo, createDiskBackup);
      }
    });
  };

  // Manejadores Línea 1 — Ganado Propio / Familia
  const handleSaveIntegrante = (integrante: Integrante, isNew: boolean) => {
    updateState(
      (prev) => ({
        ...prev,
        integrantes: isNew
          ? [...prev.integrantes, integrante]
          : prev.integrantes.map((i) =>
              i.id === integrante.id ? integrante : i
            ),
      }),
      isNew
        ? `Nuevo integrante ${integrante.id}`
        : `Edición integrante ${integrante.id}`
    );
    showToast(
      'success',
      isNew
        ? `Integrante ${integrante.id} (${integrante.nombre}) creado.`
        : `Integrante ${integrante.id} actualizado.`
    );
  };

  const handleDeleteIntegrante = (id: string) => {
    updateState((prev) => {
      const removedLotIds = new Set(
        prev.lotesPropios.filter((l) => l.integranteId === id).map((l) => l.id)
      );
      return {
        ...prev,
        integrantes: prev.integrantes.filter((i) => i.id !== id),
        lotesPropios: prev.lotesPropios.filter((l) => l.integranteId !== id),
        animalesPropios: prev.animalesPropios.filter(
          (a) => a.integranteId !== id
        ),
        ventasPropios: prev.ventasPropios.filter(
          (v) => v.integranteId !== id && !removedLotIds.has(v.loteId)
        ),
        pesajes: prev.pesajes.filter(
          (p) => !(p.linea === 'propio' && removedLotIds.has(p.loteId))
        ),
        sanidadGastos: prev.sanidadGastos.filter(
          (s) => !(s.linea === 'propio' && removedLotIds.has(s.loteId))
        ),
      };
    }, `Eliminación integrante ${id}`);
    showToast('success', `Integrante ${id} eliminado.`);
  };

  const handleSaveLotePropio = (lote: LotePropio, isNew: boolean) => {
    updateState(
      (prev) => {
        const exists = prev.lotesPropios.some((l) => l.id === lote.id);
        const nextLotes =
          isNew && !exists
            ? [...prev.lotesPropios, lote]
            : prev.lotesPropios.map((l) => (l.id === lote.id ? lote : l));
        return {
          ...prev,
          lotesPropios: nextLotes,
          animalesPropios: prev.animalesPropios.map((a) =>
            a.loteId === lote.id ? { ...a, integranteId: lote.integranteId } : a
          ),
        };
      },
      isNew ? `Registro lote propio ${lote.id}` : `Actualización lote propio ${lote.id}`
    );
    showToast(
      'success',
      isNew ? `Lote ${lote.id} registrado.` : `Lote ${lote.id} actualizado.`
    );
  };

  const handleDeleteLotePropio = (id: string) => {
    updateState(
      (prev) => ({
        ...prev,
        lotesPropios: prev.lotesPropios.filter((l) => l.id !== id),
        animalesPropios: prev.animalesPropios.filter((a) => a.loteId !== id),
        ventasPropios: prev.ventasPropios.filter((v) => v.loteId !== id),
        pesajes: prev.pesajes.filter(
          (p) => !(p.linea === 'propio' && p.loteId === id)
        ),
        sanidadGastos: prev.sanidadGastos.filter(
          (s) => !(s.linea === 'propio' && s.loteId === id)
        ),
      }),
      `Eliminación lote propio ${id}`
    );
    showToast('success', `Lote ${id} eliminado.`);
  };

  const handleSaveAnimal = (
    animal: AnimalPropio,
    isNew: boolean,
    originalId?: string
  ) => {
    updateState(
      (prev) => {
        if (isNew) {
          const filtered = prev.animalesPropios.filter((a) => a.id !== animal.id);
          return {
            ...prev,
            animalesPropios: [...filtered, animal],
          };
        }
        const targetId = originalId || animal.id;
        const prevOrder = prev.tabOrders?.['propio:animales'];
        const nextOrders =
          originalId && originalId !== animal.id && prevOrder
            ? {
                ...(prev.tabOrders ?? {}),
                'propio:animales': prevOrder.map((id) =>
                  id === originalId ? animal.id : id
                ),
              }
            : prev.tabOrders;
        return {
          ...prev,
          animalesPropios: prev.animalesPropios.map((a) =>
            a.id === targetId ? animal : a
          ),
          tabOrders: nextOrders,
        };
      },
      isNew ? `Registro animal ${animal.id}` : `Edición animal ${animal.id}`
    );
    showToast(
      'success',
      isNew
        ? `Animal ${animal.id} registrado.`
        : `Ficha del animal ${animal.id} actualizada.`
    );
  };


  const handleDeleteAnimal = (id: string) => {
    updateState(
      (prev) => ({
        ...prev,
        animalesPropios: prev.animalesPropios.filter((a) => a.id !== id),
      }),
      `Eliminación animal ${id}`
    );
    showToast('success', `Animal ${id} eliminado.`);
  };

  const handleUpdateAnimalEstado = (id: string, estado: EstadoAnimal) => {
    updateState(
      (prev) => ({
        ...prev,
        animalesPropios: prev.animalesPropios.map((a) =>
          a.id === id ? { ...a, estado } : a
        ),
      }),
      `Cambio estado animal ${id} (${estado})`
    );
  };

  const handleUpdateAnimalSexo = (id: string, sexo: SexoAnimal) => {
    updateState(
      (prev) => ({
        ...prev,
        animalesPropios: prev.animalesPropios.map((a) =>
          a.id === id ? { ...a, sexo } : a
        ),
      }),
      `Cambio sexo animal ${id} (${sexo})`
    );
  };

  const handleRegisterVentaPropio = (payload: VentaPropioPayload) => {
    const cleanSelectedIds = Array.from(
      new Set(payload.selectedAnimalIds.map((id) => id.trim()).filter(Boolean))
    );
    const selectedLower = new Set(cleanSelectedIds.map((id) => id.toLowerCase()));

    let updatedLotId = payload.loteId;
    let markedCount = 0;

    updateState((prev) => {
      const targetLote = prev.lotesPropios.find((l) => l.id === payload.loteId);
      if (!targetLote) return prev;
      updatedLotId = targetLote.id;

      const addedCabezas = Math.max(0, payload.cabezasVendidas);
      const addedIngreso = Math.max(0, payload.ingresoNetoVenta);
      const pesoSalidaKg = Math.max(0, Number(payload.pesoSalidaKg) || 0);
      const precioVentaKg = Math.max(0, Number(payload.precioVentaKg) || 0);

      const nextCabezasVendidas =
        payload.modoAcumulacion === 'sumar'
          ? Math.min(targetLote.cabezas, targetLote.cabezasVendidas + addedCabezas)
          : Math.min(targetLote.cabezas, addedCabezas);

      const nextIngresoNetoVenta =
        payload.modoAcumulacion === 'sumar'
          ? targetLote.ingresoNetoVenta + addedIngreso
          : addedIngreso;

      const updatedLote: LotePropio = {
        ...targetLote,
        cabezasVendidas: nextCabezasVendidas,
        ingresoNetoVenta: nextIngresoNetoVenta,
        fechaVenta: payload.fechaVenta || targetLote.fechaVenta,
        comprador: payload.comprador?.trim() || targetLote.comprador,
        observaciones:
          payload.observaciones !== undefined
            ? payload.observaciones.trim() || undefined
            : targetLote.observaciones,
      };

      const saleTag = [
        payload.fechaVenta ? `Vendido ${payload.fechaVenta}` : 'Vendido en lote',
        payload.comprador?.trim() ? `Comprador: ${payload.comprador.trim()}` : '',
      ]
        .filter(Boolean)
        .join(' · ');

      const recordedAnimalIds: string[] = [];
      const matchedLower = new Set<string>();
      let nextAnimals = prev.animalesPropios.map((a) => {
        if (
          a.loteId === targetLote.id &&
          selectedLower.has(a.id.toLowerCase())
        ) {
          matchedLower.add(a.id.toLowerCase());
          recordedAnimalIds.push(a.id);
          if (a.estado !== 'Vendido') markedCount++;
          const prevObs = (a.observaciones ?? '').trim();
          const nextObs = prevObs
            ? prevObs.includes(saleTag)
              ? prevObs
              : `${prevObs} | ${saleTag}`
            : saleTag;
          return {
            ...a,
            estado: 'Vendido' as EstadoAnimal,
            observaciones: nextObs,
          };
        }
        return a;
      });

      if (payload.crearFichaSiNoExiste && cleanSelectedIds.length > 0) {
        const avgWeight = Math.round(
          targetLote.pesoTotalKg / Math.max(1, targetLote.cabezas)
        );
        const existingGlobalIds = new Set(
          nextAnimals.map((a) => a.id.toLowerCase())
        );
        const toAdd: AnimalPropio[] = [];
        for (const rawId of cleanSelectedIds) {
          if (!matchedLower.has(rawId.toLowerCase())) {
            let finalId = rawId;
            if (existingGlobalIds.has(finalId.toLowerCase())) {
              finalId = `${targetLote.id}-${rawId}`;
            }
            existingGlobalIds.add(finalId.toLowerCase());
            recordedAnimalIds.push(finalId);
            markedCount++;
            toAdd.push({
              id: finalId,
              loteId: targetLote.id,
              integranteId: targetLote.integranteId,
              fechaIngreso: targetLote.fechaCompra,
              raza: targetLote.raza || 'Cebú Comercial',
              sexo: 'Macho',
              pesoIngresoKg: avgWeight,
              estado: 'Vendido',
              observaciones: saleTag,
            });
          }
        }
        if (toAdd.length > 0) {
          nextAnimals = [...nextAnimals, ...toAdd];
        }
      }

      if (
        cleanSelectedIds.length === 0 &&
        payload.autoMarcarCantidad &&
        nextCabezasVendidas > 0
      ) {
        const alreadySold = nextAnimals.filter(
          (a) => a.loteId === targetLote.id && a.estado === 'Vendido'
        ).length;
        let remainingToMark = Math.max(0, nextCabezasVendidas - alreadySold);
        if (remainingToMark > 0) {
          nextAnimals = nextAnimals.map((a) => {
            if (
              remainingToMark > 0 &&
              a.loteId === targetLote.id &&
              a.estado === 'En Hotel'
            ) {
              remainingToMark--;
              markedCount++;
              recordedAnimalIds.push(a.id);
              const prevObs = (a.observaciones ?? '').trim();
              const nextObs = prevObs ? `${prevObs} | ${saleTag}` : saleTag;
              return {
                ...a,
                estado: 'Vendido' as EstadoAnimal,
                observaciones: nextObs,
              };
            }
            return a;
          });
        }
      }

      const ventaId = generateNextVentaPropioId(prev.ventasPropios);
      const newVenta: VentaParcialPropio = {
        id: ventaId,
        fecha: payload.fechaVenta || new Date().toISOString().slice(0, 10),
        integranteId: targetLote.integranteId,
        loteId: targetLote.id,
        animalIds: recordedAnimalIds,
        areteDetalle:
          recordedAnimalIds.length > 0
            ? recordedAnimalIds.join(', ')
            : cleanSelectedIds.length > 0
            ? cleanSelectedIds.join(', ')
            : `Por cantidad (${addedCabezas} cab.)`,
        cabezas: addedCabezas,
        pesoSalidaKg,
        precioVentaKg,
        ingresoNeto: addedIngreso,
        comprador: payload.comprador?.trim() || undefined,
        observaciones: payload.observaciones?.trim() || undefined,
      };

      return {
        ...prev,
        lotesPropios: prev.lotesPropios.map((l) =>
          l.id === targetLote.id ? updatedLote : l
        ),
        animalesPropios: nextAnimals,
        ventasPropios: [...prev.ventasPropios, newVenta],
      };
    },
    cleanSelectedIds.length > 0
      ? `Venta en ${payload.loteId} (${cleanSelectedIds.join(', ')})`
      : `Venta en ${payload.loteId} (${payload.cabezasVendidas} cab.)`);

    showToast(
      'success',
      cleanSelectedIds.length > 0
        ? `Venta registrada en ${updatedLotId}. Animal(es) ${cleanSelectedIds.join(', ')} marcado(s) como Vendido.`
        : markedCount > 0
        ? `Venta registrada en ${updatedLotId} y ${markedCount} animal(es) marcado(s) como Vendido.`
        : `Venta registrada en ${updatedLotId}.`
    );
  };

  const handleDeleteVentaPropio = (ventaId: string) => {
    updateState((prev) => {
      const targetVenta = prev.ventasPropios.find((v) => v.id === ventaId);
      if (!targetVenta) return prev;

      const remainingVentas = prev.ventasPropios.filter((v) => v.id !== ventaId);
      const stillSoldElsewhere = new Set(
        remainingVentas
          .filter((v) => v.loteId === targetVenta.loteId)
          .flatMap((v) => v.animalIds.map((id) => id.toLowerCase()))
      );
      const revertLower = new Set(
        targetVenta.animalIds.map((id) => id.toLowerCase())
      );

      return {
        ...prev,
        ventasPropios: remainingVentas,
        lotesPropios: prev.lotesPropios.map((l) => {
          if (l.id !== targetVenta.loteId) return l;
          const nextCab = Math.max(0, l.cabezasVendidas - targetVenta.cabezas);
          const nextIng = Math.max(
            0,
            l.ingresoNetoVenta - targetVenta.ingresoNeto
          );
          return {
            ...l,
            cabezasVendidas: nextCab,
            ingresoNetoVenta: nextIng,
            fechaVenta: nextCab === 0 && nextIng === 0 ? undefined : l.fechaVenta,
            comprador: nextCab === 0 && nextIng === 0 ? undefined : l.comprador,
          };
        }),
        animalesPropios: prev.animalesPropios.map((a) => {
          if (
            a.loteId === targetVenta.loteId &&
            revertLower.has(a.id.toLowerCase()) &&
            !stillSoldElsewhere.has(a.id.toLowerCase()) &&
            a.estado === 'Vendido'
          ) {
            return { ...a, estado: 'En Hotel' as EstadoAnimal };
          }
          return a;
        }),
      };
    }, `Eliminación venta ${ventaId}`);
    showToast(
      'success',
      `Venta ${ventaId} eliminada y lote/inventario actualizados.`
    );
  };

  // Manejadores Línea 2 — Ganado al Aumento
  const handleSaveSocio = (socio: SocioAumento, isNew: boolean) => {
    updateState(
      (prev) => ({
        ...prev,
        sociosAumento: isNew
          ? [...prev.sociosAumento, socio]
          : prev.sociosAumento.map((s) => (s.id === socio.id ? socio : s)),
      }),
      isNew ? `Nuevo socio ${socio.id}` : `Edición socio ${socio.id}`
    );
    showToast(
      'success',
      isNew
        ? `Socio ${socio.id} (${socio.nombre}) registrado.`
        : `Socio ${socio.id} actualizado.`
    );
  };

  const handleDeleteSocio = (id: string) => {
    updateState((prev) => {
      const removedLotIds = new Set(
        prev.lotesAumento.filter((l) => l.socioId === id).map((l) => l.id)
      );
      return {
        ...prev,
        sociosAumento: prev.sociosAumento.filter((s) => s.id !== id),
        lotesAumento: prev.lotesAumento.filter((l) => l.socioId !== id),
        animalesAumento: prev.animalesAumento.filter(
          (a) => a.socioId !== id && !removedLotIds.has(a.loteId)
        ),
        ventasAumento: prev.ventasAumento.filter(
          (v) => v.socioId !== id && !removedLotIds.has(v.loteId)
        ),
        pesajes: prev.pesajes.filter(
          (p) => !(p.linea === 'aumento' && removedLotIds.has(p.loteId))
        ),
        sanidadGastos: prev.sanidadGastos.filter(
          (s) => !(s.linea === 'aumento' && removedLotIds.has(s.loteId))
        ),
      };
    }, `Eliminación socio ${id}`);
    showToast('success', `Socio ${id} eliminado.`);
  };

  const handleSaveLoteAumento = (lote: LoteAumento, isNew: boolean) => {
    updateState(
      (prev) => {
        const exists = prev.lotesAumento.some((l) => l.id === lote.id);
        return {
          ...prev,
          lotesAumento:
            isNew && !exists
              ? [...prev.lotesAumento, lote]
              : prev.lotesAumento.map((l) => (l.id === lote.id ? lote : l)),
          animalesAumento: prev.animalesAumento.map((a) =>
            a.loteId === lote.id ? { ...a, socioId: lote.socioId } : a
          ),
        };
      },
      isNew
        ? `Registro lote al aumento ${lote.id}`
        : `Actualización / liquidación lote al aumento ${lote.id}`
    );
    showToast(
      'success',
      isNew
        ? `Lote al aumento ${lote.id} registrado.`
        : `Lote al aumento ${lote.id} actualizado.`
    );
  };

  const handleDeleteLoteAumento = (id: string) => {
    updateState(
      (prev) => ({
        ...prev,
        lotesAumento: prev.lotesAumento.filter((l) => l.id !== id),
        animalesAumento: prev.animalesAumento.filter((a) => a.loteId !== id),
        ventasAumento: prev.ventasAumento.filter((v) => v.loteId !== id),
        pesajes: prev.pesajes.filter(
          (p) => !(p.linea === 'aumento' && p.loteId === id)
        ),
        sanidadGastos: prev.sanidadGastos.filter(
          (s) => !(s.linea === 'aumento' && s.loteId === id)
        ),
      }),
      `Eliminación lote al aumento ${id}`
    );
    showToast('success', `Lote ${id} eliminado.`);
  };

  const handleSaveAnimalAumento = (
    animal: AnimalAumento,
    isNew: boolean,
    originalId?: string
  ) => {
    updateState(
      (prev) => {
        if (isNew) {
          const filtered = prev.animalesAumento.filter(
            (a) => a.id !== animal.id
          );
          return {
            ...prev,
            animalesAumento: [...filtered, animal],
          };
        }
        const targetId = originalId || animal.id;
        const prevOrder = prev.tabOrders?.['aumento:animales'];
        const nextOrders =
          originalId && originalId !== animal.id && prevOrder
            ? {
                ...(prev.tabOrders ?? {}),
                'aumento:animales': prevOrder.map((id) =>
                  id === originalId ? animal.id : id
                ),
              }
            : prev.tabOrders;
        return {
          ...prev,
          animalesAumento: prev.animalesAumento.map((a) =>
            a.id === targetId ? animal : a
          ),
          tabOrders: nextOrders,
        };
      },
      isNew
        ? `Registro animal al aumento ${animal.id}`
        : `Edición animal al aumento ${animal.id}`
    );
    showToast(
      'success',
      isNew
        ? `Animal ${animal.id} registrado en Ganado al Aumento.`
        : `Ficha del animal ${animal.id} actualizada.`
    );
  };

  const handleDeleteAnimalAumento = (id: string) => {
    updateState(
      (prev) => ({
        ...prev,
        animalesAumento: prev.animalesAumento.filter((a) => a.id !== id),
      }),
      `Eliminación animal al aumento ${id}`
    );
    showToast('success', `Animal ${id} eliminado.`);
  };

  const handleUpdateAnimalAumentoEstado = (
    id: string,
    estado: EstadoAnimal
  ) => {
    updateState(
      (prev) => ({
        ...prev,
        animalesAumento: prev.animalesAumento.map((a) =>
          a.id === id ? { ...a, estado } : a
        ),
      }),
      `Cambio estado animal aumento ${id} (${estado})`
    );
  };

  const handleUpdateAnimalAumentoSexo = (id: string, sexo: SexoAnimal) => {
    updateState(
      (prev) => ({
        ...prev,
        animalesAumento: prev.animalesAumento.map((a) =>
          a.id === id ? { ...a, sexo } : a
        ),
      }),
      `Cambio sexo animal aumento ${id} (${sexo})`
    );
  };

  const handleRegisterVentaAumento = (payload: VentaAumentoPayload) => {
    const cleanSelectedIds = Array.from(
      new Set(payload.selectedAnimalIds.map((id) => id.trim()).filter(Boolean))
    );
    const selectedLower = new Set(cleanSelectedIds.map((id) => id.toLowerCase()));

    let updatedLotId = payload.loteId;
    let markedCount = 0;

    updateState(
      (prev) => {
        const targetLote = prev.lotesAumento.find((l) => l.id === payload.loteId);
        if (!targetLote) return prev;
        updatedLotId = targetLote.id;

        const addedCabezas = Math.max(0, payload.cabezasVendidas);
        const pesoSalidaKg = Math.max(0, Number(payload.pesoSalidaKg) || 0);
        const precioVentaKg = Math.max(0, Number(payload.precioVentaKg) || 0);
        const porcentajeSocio = Math.min(
          100,
          Math.max(0, Number(payload.porcentajeSocio) ?? targetLote.porcentajeSocio ?? 50)
        );
        const addedDeducciones = Math.max(0, Number(payload.deducciones) || 0);
        const addedPago = Math.max(0, Number(payload.pagoSocio) || 0);

        const avgWeight =
          targetLote.cabezas > 0
            ? targetLote.pesoInicialKg / targetLote.cabezas
            : 0;

        const saleTag = [
          payload.fechaVenta
            ? `Vendido ${payload.fechaVenta}`
            : 'Vendido en lote al aumento',
          payload.comprador?.trim()
            ? `Comprador: ${payload.comprador.trim()}`
            : '',
        ]
          .filter(Boolean)
          .join(' · ');

        const recordedAnimalIds: string[] = [];
        const matchedLower = new Set<string>();
        let matchedBaseWeightSum = 0;

        let nextAnimals = prev.animalesAumento.map((a) => {
          if (
            a.loteId === targetLote.id &&
            selectedLower.has(a.id.toLowerCase())
          ) {
            matchedLower.add(a.id.toLowerCase());
            recordedAnimalIds.push(a.id);
            matchedBaseWeightSum += a.pesoIngresoKg || avgWeight;
            if (a.estado !== 'Vendido') markedCount++;
            const prevObs = (a.observaciones ?? '').trim();
            const nextObs = prevObs
              ? prevObs.includes(saleTag)
                ? prevObs
                : `${prevObs} | ${saleTag}`
              : saleTag;
            return {
              ...a,
              estado: 'Vendido' as EstadoAnimal,
              observaciones: nextObs,
            };
          }
          return a;
        });

        if (payload.crearFichaSiNoExiste && cleanSelectedIds.length > 0) {
          const roundedAvg = Math.round(avgWeight);
          const existingGlobalIds = new Set(
            nextAnimals.map((a) => a.id.toLowerCase())
          );
          const toAdd: AnimalAumento[] = [];
          for (const rawId of cleanSelectedIds) {
            if (!matchedLower.has(rawId.toLowerCase())) {
              let finalId = rawId;
              if (existingGlobalIds.has(finalId.toLowerCase())) {
                finalId = `${targetLote.id}-${rawId}`;
              }
              existingGlobalIds.add(finalId.toLowerCase());
              recordedAnimalIds.push(finalId);
              matchedBaseWeightSum += roundedAvg;
              markedCount++;
              toAdd.push({
                id: finalId,
                loteId: targetLote.id,
                socioId: targetLote.socioId,
                fechaIngreso: targetLote.fechaIngreso,
                raza: targetLote.raza || 'Cebú Comercial',
                sexo: 'Macho',
                pesoIngresoKg: roundedAvg,
                estado: 'Vendido',
                observaciones: saleTag,
              });
            }
          }
          if (toAdd.length > 0) {
            nextAnimals = [...nextAnimals, ...toAdd];
          }
        }

        const nextCabezasVendidas =
          payload.modoAcumulacion === 'sumar'
            ? Math.min(
                targetLote.cabezas,
                (targetLote.cabezasVendidas ?? 0) + addedCabezas
              )
            : Math.min(targetLote.cabezas, addedCabezas);

        if (
          cleanSelectedIds.length === 0 &&
          payload.autoMarcarCantidad &&
          nextCabezasVendidas > 0
        ) {
          const alreadySold = nextAnimals.filter(
            (a) => a.loteId === targetLote.id && a.estado === 'Vendido'
          ).length;
          let remainingToMark = Math.max(0, nextCabezasVendidas - alreadySold);
          if (remainingToMark > 0) {
            nextAnimals = nextAnimals.map((a) => {
              if (
                remainingToMark > 0 &&
                a.loteId === targetLote.id &&
                a.estado === 'En Hotel'
              ) {
                remainingToMark--;
                markedCount++;
                recordedAnimalIds.push(a.id);
                matchedBaseWeightSum += a.pesoIngresoKg || avgWeight;
                const prevObs = (a.observaciones ?? '').trim();
                const nextObs = prevObs ? `${prevObs} | ${saleTag}` : saleTag;
                return {
                  ...a,
                  estado: 'Vendido' as EstadoAnimal,
                  observaciones: nextObs,
                };
              }
              return a;
            });
          }
        }

        const remainingUnmatchedHeads = Math.max(
          0,
          addedCabezas - recordedAnimalIds.length
        );
        const pesoIngresoBaseKg = Number(
          (matchedBaseWeightSum + remainingUnmatchedHeads * avgWeight).toFixed(1)
        );
        const kilosGanados =
          pesoSalidaKg > 0
            ? Math.max(0, Number((pesoSalidaKg - pesoIngresoBaseKg).toFixed(1)))
            : 0;
        const kilosSocio = Number(
          (kilosGanados * (porcentajeSocio / 100)).toFixed(1)
        );
        const kilosFinca = Number(
          Math.max(0, kilosGanados - kilosSocio).toFixed(1)
        );
        const valorTotalVenta =
          payload.valorTotalVenta > 0
            ? Math.round(payload.valorTotalVenta)
            : Math.round(pesoSalidaKg * precioVentaKg);
        const valorBrutoSocio = Math.round(kilosSocio * precioVentaKg);

        const prevBase =
          typeof targetLote.pesoBaseVendidoKg === 'number' &&
          targetLote.pesoBaseVendidoKg > 0
            ? targetLote.pesoBaseVendidoKg
            : targetLote.pesoVentaKg > 0
            ? targetLote.pesoInicialKg
            : 0;
        const prevBruto =
          typeof targetLote.valorBrutoSocioAcum === 'number'
            ? targetLote.valorBrutoSocioAcum
            : targetLote.pesoVentaKg > 0
            ? calcMetricasAumento(targetLote).valorBrutoSocio
            : 0;

        const nextPesoBaseVendidoKg =
          payload.modoAcumulacion === 'sumar'
            ? Number((prevBase + pesoIngresoBaseKg).toFixed(1))
            : pesoIngresoBaseKg;
        const nextPesoVentaKg =
          payload.modoAcumulacion === 'sumar'
            ? Number(((targetLote.pesoVentaKg || 0) + pesoSalidaKg).toFixed(1))
            : pesoSalidaKg;
        const nextValorBrutoSocioAcum =
          payload.modoAcumulacion === 'sumar'
            ? Math.round(prevBruto + valorBrutoSocio)
            : valorBrutoSocio;
        const nextDeducciones =
          payload.modoAcumulacion === 'sumar'
            ? (targetLote.deducciones || 0) + addedDeducciones
            : addedDeducciones;
        const nextPagosRealizados =
          payload.modoAcumulacion === 'sumar'
            ? (targetLote.pagosRealizados || 0) + addedPago
            : addedPago;

        const updatedLote: LoteAumento = {
          ...targetLote,
          cabezasVendidas: nextCabezasVendidas,
          pesoBaseVendidoKg: nextPesoBaseVendidoKg,
          pesoVentaKg: nextPesoVentaKg,
          precioVentaKg:
            precioVentaKg > 0 ? precioVentaKg : targetLote.precioVentaKg,
          valorBrutoSocioAcum: nextValorBrutoSocioAcum,
          porcentajeSocio,
          deducciones: nextDeducciones,
          pagosRealizados: nextPagosRealizados,
          fechaLiquidacion: payload.fechaVenta || targetLote.fechaLiquidacion,
          comprador: payload.comprador?.trim() || targetLote.comprador,
          observaciones:
            payload.observaciones !== undefined
              ? payload.observaciones.trim() || undefined
              : targetLote.observaciones,
        };

        const ventaId = generateNextVentaAumentoId(prev.ventasAumento);
        const newVenta: VentaParcialAumento = {
          id: ventaId,
          fecha: payload.fechaVenta || new Date().toISOString().slice(0, 10),
          socioId: targetLote.socioId,
          loteId: targetLote.id,
          animalIds: recordedAnimalIds,
          areteDetalle:
            recordedAnimalIds.length > 0
              ? recordedAnimalIds.join(', ')
              : cleanSelectedIds.length > 0
              ? cleanSelectedIds.join(', ')
              : `Por cantidad (${addedCabezas} cab.)`,
          cabezas: addedCabezas,
          pesoIngresoBaseKg,
          pesoSalidaKg,
          precioVentaKg,
          porcentajeSocio,
          kilosGanados,
          kilosSocio,
          kilosFinca,
          valorTotalVenta,
          valorBrutoSocio,
          deducciones: addedDeducciones,
          pagoSocio: addedPago,
          comprador: payload.comprador?.trim() || undefined,
          observaciones: payload.observaciones?.trim() || undefined,
        };

        return {
          ...prev,
          lotesAumento: prev.lotesAumento.map((l) =>
            l.id === targetLote.id ? updatedLote : l
          ),
          animalesAumento: nextAnimals,
          ventasAumento: [...prev.ventasAumento, newVenta],
        };
      },
      cleanSelectedIds.length > 0
        ? `Venta al aumento en ${payload.loteId} (${cleanSelectedIds.join(', ')})`
        : `Venta al aumento en ${payload.loteId} (${payload.cabezasVendidas} cab.)`
    );

    showToast(
      'success',
      cleanSelectedIds.length > 0
        ? `Venta al aumento registrada en ${updatedLotId}. Animal(es) ${cleanSelectedIds.join(', ')} marcado(s) como Vendido.`
        : markedCount > 0
        ? `Venta al aumento registrada en ${updatedLotId} y ${markedCount} animal(es) marcado(s) como Vendido.`
        : `Venta al aumento registrada en ${updatedLotId}.`
    );
  };

  const handleDeleteVentaAumento = (ventaId: string) => {
    updateState((prev) => {
      const targetVenta = prev.ventasAumento.find((v) => v.id === ventaId);
      if (!targetVenta) return prev;

      const remainingVentas = prev.ventasAumento.filter(
        (v) => v.id !== ventaId
      );
      const stillSoldElsewhere = new Set(
        remainingVentas
          .filter((v) => v.loteId === targetVenta.loteId)
          .flatMap((v) => v.animalIds.map((id) => id.toLowerCase()))
      );
      const revertLower = new Set(
        targetVenta.animalIds.map((id) => id.toLowerCase())
      );

      return {
        ...prev,
        ventasAumento: remainingVentas,
        lotesAumento: prev.lotesAumento.map((l) => {
          if (l.id !== targetVenta.loteId) return l;
          const nextCab = Math.max(
            0,
            (l.cabezasVendidas ?? 0) - targetVenta.cabezas
          );
          const nextPesoVenta = Math.max(
            0,
            Number(((l.pesoVentaKg || 0) - targetVenta.pesoSalidaKg).toFixed(1))
          );
          const prevBase =
            typeof l.pesoBaseVendidoKg === 'number'
              ? l.pesoBaseVendidoKg
              : l.pesoInicialKg;
          const nextPesoBase = Math.max(
            0,
            Number((prevBase - targetVenta.pesoIngresoBaseKg).toFixed(1))
          );
          const prevBruto =
            typeof l.valorBrutoSocioAcum === 'number'
              ? l.valorBrutoSocioAcum
              : calcMetricasAumento(l).valorBrutoSocio;
          const nextBruto = Math.max(
            0,
            Math.round(prevBruto - targetVenta.valorBrutoSocio)
          );
          const nextDed = Math.max(
            0,
            (l.deducciones || 0) - targetVenta.deducciones
          );
          const nextPagos = Math.max(
            0,
            (l.pagosRealizados || 0) - targetVenta.pagoSocio
          );
          const resetAll = nextCab === 0 && nextPesoVenta === 0;
          return {
            ...l,
            cabezasVendidas: nextCab,
            pesoBaseVendidoKg: resetAll ? undefined : nextPesoBase,
            pesoVentaKg: nextPesoVenta,
            precioVentaKg: resetAll ? 0 : l.precioVentaKg,
            valorBrutoSocioAcum: resetAll ? undefined : nextBruto,
            deducciones: nextDed,
            pagosRealizados: nextPagos,
            fechaLiquidacion: resetAll ? undefined : l.fechaLiquidacion,
            comprador: resetAll ? undefined : l.comprador,
          };
        }),
        animalesAumento: prev.animalesAumento.map((a) => {
          if (
            a.loteId === targetVenta.loteId &&
            revertLower.has(a.id.toLowerCase()) &&
            !stillSoldElsewhere.has(a.id.toLowerCase()) &&
            a.estado === 'Vendido'
          ) {
            return { ...a, estado: 'En Hotel' as EstadoAnimal };
          }
          return a;
        }),
      };
    }, `Eliminación venta al aumento ${ventaId}`);
    showToast(
      'success',
      `Venta ${ventaId} eliminada y lote/inventario al aumento actualizados.`
    );
  };

  // Manejadores de Pesajes y Sanidad/Gastos
  const handleSavePesaje = (pesaje: PesajeRecord, isNew: boolean) => {
    updateState(
      (prev) => ({
        ...prev,
        pesajes: isNew
          ? [...prev.pesajes, pesaje]
          : prev.pesajes.map((p) => (p.id === pesaje.id ? pesaje : p)),
      }),
      isNew ? `Registro pesaje ${pesaje.id}` : `Edición pesaje ${pesaje.id}`
    );
    showToast(
      'success',
      isNew ? `Pesaje ${pesaje.id} registrado.` : `Pesaje ${pesaje.id} actualizado.`
    );
  };

  const handleDeletePesaje = (id: string) => {
    updateState(
      (prev) => ({
        ...prev,
        pesajes: prev.pesajes.filter((p) => p.id !== id),
      }),
      `Eliminación pesaje ${id}`
    );
    showToast('success', `Pesaje ${id} eliminado.`);
  };

  const handleSaveSanidad = (record: SanidadGastoRecord, isNew: boolean) => {
    updateState(
      (prev) => ({
        ...prev,
        sanidadGastos: isNew
          ? [...prev.sanidadGastos, record]
          : prev.sanidadGastos.map((r) => (r.id === record.id ? record : r)),
      }),
      isNew
        ? `Registro sanidad/gasto ${record.id}`
        : `Edición sanidad/gasto ${record.id}`
    );
    showToast(
      'success',
      isNew
        ? `Registro sanitario/gasto ${record.id} guardado.`
        : `Registro ${record.id} actualizado.`
    );
  };

  const handleDeleteSanidad = (id: string) => {
    updateState(
      (prev) => ({
        ...prev,
        sanidadGastos: prev.sanidadGastos.filter((r) => r.id !== id),
      }),
      `Eliminación sanidad/gasto ${id}`
    );
    showToast('success', `Registro ${id} eliminado.`);
  };

  const handleReorderTab = (orderKey: string, orderedIds: string[]) => {
    updateState(
      (prev) => {
        const nextOrders = { ...(prev.tabOrders ?? {}) };
        if (orderedIds.length === 0) {
          delete nextOrders[orderKey];
        } else {
          nextOrders[orderKey] = orderedIds;
        }
        return {
          ...prev,
          tabOrders: nextOrders,
        };
      },
      `Reordenamiento en ${orderKey}`,
      false
    );
  };

  // Exportación, Importación y Respaldos
  const handleExportXlsx = async () => {
    try {
      const result = await exportToXlsx(data);
      if (result.cancelled || !result.saved) return;
      void syncToDisk(data, `Exportación Excel (${result.fileName})`, true);
      showToast(
        'success',
        result.usedPicker
          ? `Archivo Excel guardado en la carpeta elegida: ${result.fileName}`
          : `Archivo Excel descargado: ${result.fileName}`
      );
    } catch {
      showToast('error', 'No se pudo generar el archivo Excel (.xlsx).');
    }
  };

  const handleExportSectionXlsx = async (section: CsvSection) => {
    try {
      const result = await exportSectionToXlsx(section, data);
      if (result.cancelled || !result.saved) return;
      void syncToDisk(data, `Exportación Excel (${result.fileName})`, true);
      showToast(
        'success',
        result.usedPicker
          ? `Tabla Excel guardada en la carpeta elegida: ${result.fileName}`
          : `Tabla Excel descargada: ${result.fileName}`
      );
    } catch {
      showToast('error', 'No se pudo generar la tabla en Excel (.xlsx).');
    }
  };

  const handleExportCsv = async (section: CsvSection) => {
    try {
      const result = await exportSectionToCsv(section, data);
      if (result.cancelled || !result.saved) return;
      showToast(
        'success',
        result.usedPicker
          ? `Archivo CSV guardado en la carpeta elegida: ${result.fileName}`
          : `Archivo CSV descargado: ${result.fileName}`
      );
    } catch {
      showToast('error', 'No se pudo exportar el archivo CSV.');
    }
  };

  const handleExportAllSingleCsv = async () => {
    try {
      const result = await exportAllToSingleCsv(data);
      if (result.cancelled || !result.saved) return;
      void syncToDisk(
        data,
        `Exportación CSV completo (${result.fileName})`,
        true
      );
      showToast(
        'success',
        result.usedPicker
          ? `Archivo CSV completo guardado en la carpeta elegida: ${result.fileName}`
          : `Archivo CSV completo descargado: ${result.fileName}`
      );
    } catch {
      showToast('error', 'No se pudo exportar el archivo CSV completo.');
    }
  };

  const handleSelectImportFile = async (file: File) => {
    const preview = await parseImportFile(file, data);
    setImportPreview(preview);
  };

  const handleConfirmImport = async () => {
    if (!importPreview?.valid || !importPreview.parsedState) return;
    const prevSnapshots = createLocalSnapshot(
      data,
      `Respaldo automático previo a importar: ${importPreview.fileName}`
    );
    setSnapshots(prevSnapshots);

    // Respaldo previo en el PC antes de sobrescribir con el Excel importado
    if (diskConnected) {
      await persistStateToServer(
        data,
        `Respaldo automático previo a importar ${importPreview.fileName}`,
        true
      );
    }

    const saved = saveBrowserOnlyState(importPreview.parsedState);
    setData(saved);
    await syncToDisk(
      saved,
      `Importación aplicada desde ${importPreview.fileName}`,
      true
    );
    setImportPreview(null);
    showToast(
      'success',
      `Datos importados desde ${importPreview.fileName}. Se creó respaldo previo automático.`
    );
  };

  const handleCreateManualBackup = async (motivo: string) => {
    const nextBrowserSnaps = createLocalSnapshot(data, motivo);
    setSnapshots(nextBrowserSnaps);

    const diskRes = await createManualDiskBackup(data, motivo);
    if (diskRes.ok) {
      setDiskConnected(true);
      if (diskRes.backups) setDiskBackups(diskRes.backups);
      showToast(
        'success',
        `Respaldo guardado en el equipo: ${diskRes.fileName ?? 'respaldos_ganaderia/'}`
      );
    } else {
      downloadJsonBackup(data);
      showToast(
        'success',
        'Respaldo guardado en el navegador y descargado como copia local JSON.'
      );
    }
  };

  const handleQuickBackupNow = () => {
    void handleCreateManualBackup('Respaldo manual rápido');
  };

  const handleRestoreDiskBackup = async (fileName: string) => {
    const res = await restoreDiskBackup(fileName);
    if (res.ok && res.state) {
      const saved = saveBrowserOnlyState(res.state);
      setData(saved);
      if (res.backups) setDiskBackups(res.backups);
      setBackupModalOpen(false);
      showToast('success', `Respaldo restaurado desde ${fileName}`);
    } else {
      showToast('error', 'No se pudo restaurar el respaldo seleccionado.');
    }
  };

  const handleDeleteDiskBackup = async (fileName: string) => {
    const res = await deleteDiskBackup(fileName);
    if (res.ok && res.backups) {
      setDiskBackups(res.backups);
    }
  };

  const handleRestoreSnapshot = (snapshot: LocalBackupSnapshot) => {
    const withAuto = createLocalSnapshot(
      data,
      `Respaldo automático antes de restaurar (${snapshot.motivo})`
    );
    setSnapshots(withAuto);
    const saved = saveBrowserOnlyState(snapshot.data);
    setData(saved);
    void syncToDisk(saved, `Restauración (${snapshot.motivo})`, true);
    setBackupModalOpen(false);
    showToast('success', `Respaldo restaurado: ${snapshot.motivo}`);
  };

  const handleDeleteSnapshot = (snapshotId: string) => {
    const next = deleteLocalSnapshot(snapshotId);
    setSnapshots(next);
  };

  const handleRestoreInitialSeed = async () => {
    const withAuto = createLocalSnapshot(
      data,
      'Respaldo automático antes de restaurar datos base v8'
    );
    setSnapshots(withAuto);

    if (diskConnected) {
      await persistStateToServer(
        data,
        'Respaldo automático previo a restaurar datos base v8',
        true
      );
    }

    const initial = saveBrowserOnlyState(createInitialDataState());
    setData(initial);
    await syncToDisk(initial, 'Restauración de datos base v8', true);
    setBackupModalOpen(false);
    showToast(
      'success',
      'Datos base iniciales (Finanzas_Hotel_Ganadero_Pro_v8) restaurados.'
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F6] text-[#111C16]">
      <TopHeader
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        lastSavedAt={data.lastSavedAt}
        diskConnected={diskConnected}
        exportCounts={{
          propiosLotes: data.lotesPropios.length,
          animales: data.animalesPropios.length,
          ventas: data.ventasPropios.length,
          aumentoLotes: data.lotesAumento.length,
          animalesAumento: data.animalesAumento.length,
          ventasAumento: data.ventasAumento.length,
          pesajes: data.pesajes.length,
          sanidad: data.sanidadGastos.length,
          integrantes: data.integrantes.length,
        }}
        onQuickBackupNow={handleQuickBackupNow}
        onOpenBackupModal={async () => {
          setBackupModalOpen(true);
          const listRes = await fetchDiskBackups();
          if (listRes.connected) {
            setDiskConnected(true);
            setDiskBackups(listRes.backups);
            if (listRes.paths) setDiskPaths(listRes.paths);
          }
        }}
        onExportXlsx={handleExportXlsx}
        onExportSectionXlsx={handleExportSectionXlsx}
        onExportAllSingleCsv={handleExportAllSingleCsv}
        onExportCsv={handleExportCsv}
        onSelectImportFile={handleSelectImportFile}
      />

      <main
        className={`flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 ${
          receiptData ? 'print:hidden' : ''
        }`}
      >
        {activeTab === 'propio' && (
          <GanadoPropioView
            integrantes={data.integrantes}
            lotesPropios={data.lotesPropios}
            animalesPropios={data.animalesPropios}
            ventasPropios={data.ventasPropios}
            pesajes={data.pesajes}
            sanidadGastos={data.sanidadGastos}
            onSaveIntegrante={handleSaveIntegrante}
            onDeleteIntegrante={handleDeleteIntegrante}
            onSaveLote={handleSaveLotePropio}
            onDeleteLote={handleDeleteLotePropio}
            onSaveAnimal={handleSaveAnimal}
            onDeleteAnimal={handleDeleteAnimal}
            onUpdateAnimalEstado={handleUpdateAnimalEstado}
            onUpdateAnimalSexo={handleUpdateAnimalSexo}
            onRegisterVenta={handleRegisterVentaPropio}
            onDeleteVenta={handleDeleteVentaPropio}
            onSavePesaje={handleSavePesaje}
            onDeletePesaje={handleDeletePesaje}
            onSaveSanidad={handleSaveSanidad}
            onDeleteSanidad={handleDeleteSanidad}
            onExportCsv={handleExportCsv}
            onExportXlsx={handleExportXlsx}
            onOpenReceipt={setReceiptData}
            tabOrders={data.tabOrders}
            onReorderTab={handleReorderTab}
          />
        )}

        {activeTab === 'aumento' && (
          <GanadoAumentoView
            socios={data.sociosAumento}
            lotesAumento={data.lotesAumento}
            animalesAumento={data.animalesAumento}
            ventasAumento={data.ventasAumento}
            pesajes={data.pesajes}
            sanidadGastos={data.sanidadGastos}
            onSaveSocio={handleSaveSocio}
            onDeleteSocio={handleDeleteSocio}
            onSaveLoteAumento={handleSaveLoteAumento}
            onDeleteLoteAumento={handleDeleteLoteAumento}
            onSaveAnimalAumento={handleSaveAnimalAumento}
            onDeleteAnimalAumento={handleDeleteAnimalAumento}
            onUpdateAnimalAumentoEstado={handleUpdateAnimalAumentoEstado}
            onUpdateAnimalAumentoSexo={handleUpdateAnimalAumentoSexo}
            onRegisterVentaAumento={handleRegisterVentaAumento}
            onDeleteVentaAumento={handleDeleteVentaAumento}
            onSavePesaje={handleSavePesaje}
            onDeletePesaje={handleDeletePesaje}
            onSaveSanidad={handleSaveSanidad}
            onDeleteSanidad={handleDeleteSanidad}
            onExportCsv={handleExportCsv}
            onExportXlsx={handleExportXlsx}
            onOpenReceipt={setReceiptData}
            tabOrders={data.tabOrders}
            onReorderTab={handleReorderTab}
          />
        )}

        {activeTab === 'resumen' && (
          <ResumenIndependienteView
            integrantes={data.integrantes}
            lotesPropios={data.lotesPropios}
            animalesPropios={data.animalesPropios}
            sociosAumento={data.sociosAumento}
            lotesAumento={data.lotesAumento}
            sanidadGastos={data.sanidadGastos}
            customOrder={data.tabOrders?.['resumen:integrantes']}
            onReorder={(ids) => handleReorderTab('resumen:integrantes', ids)}
            onExportCsv={handleExportCsv}
            onExportXlsx={handleExportXlsx}
          />
        )}

        {activeTab === 'instrucciones' && (
          <InstruccionesView
            onExportXlsx={handleExportXlsx}
            onOpenBackupModal={() => setBackupModalOpen(true)}
          />
        )}
      </main>

      <div className={receiptData ? 'print:hidden' : ''}>
        <BackupModal
          isOpen={backupModalOpen}
          onClose={() => setBackupModalOpen(false)}
          state={data}
          diskConnected={diskConnected}
          diskPaths={diskPaths}
          diskBackups={diskBackups}
          snapshots={snapshots}
          onCreateManualBackup={handleCreateManualBackup}
          onRestoreDiskBackup={handleRestoreDiskBackup}
          onDeleteDiskBackup={handleDeleteDiskBackup}
          onDownloadDiskBackup={downloadDiskBackupFile}
          onOpenBackupsFolder={openDiskBackupsFolder}
          onRestoreSnapshot={handleRestoreSnapshot}
          onDeleteSnapshot={handleDeleteSnapshot}
          onDownloadJson={() => {
            downloadJsonBackup(data);
            void syncToDisk(data, 'Descarga de copia local JSON', true);
            showToast('success', 'Copia local JSON descargada y respaldada.');
          }}
          onDownloadXlsx={handleExportXlsx}
          onRestoreInitialSeed={handleRestoreInitialSeed}
        />

        <ImportModal
          preview={importPreview}
          onClose={() => setImportPreview(null)}
          onConfirmImport={handleConfirmImport}
        />
      </div>

      <VentaReceiptModal
        receipt={receiptData}
        onClose={() => setReceiptData(null)}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-lg shadow-lg border text-xs font-medium max-w-md print:hidden ${
            toast.type === 'success'
              ? 'bg-[#1B4332] text-white border-[#40916C]'
              : 'bg-red-800 text-white border-red-600'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#D8F3DC] shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-200 shrink-0" />
          )}
          <span className="flex-1">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="p-0.5 rounded hover:bg-white/15 cursor-pointer"
            aria-label="Cerrar notificación"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
