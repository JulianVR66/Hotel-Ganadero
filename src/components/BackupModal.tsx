import React, { useState } from 'react';
import {
  X,
  Save,
  RotateCcw,
  Trash2,
  Download,
  FileSpreadsheet,
  Clock,
  AlertTriangle,
  FolderOpen,
  HardDrive,
  Copy,
  Check,
} from 'lucide-react';
import {
  AppDataState,
  DiskBackupItem,
  LocalBackupSnapshot,
  LocalStoragePaths,
} from '../types/cattle';
import { formatDateTime } from '../utils/format';

interface BackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  state: AppDataState;
  diskConnected: boolean;
  diskPaths: LocalStoragePaths | null;
  diskBackups: DiskBackupItem[];
  snapshots: LocalBackupSnapshot[];
  onCreateManualBackup: (motivo: string) => void;
  onRestoreDiskBackup: (fileName: string) => void;
  onDeleteDiskBackup: (fileName: string) => void;
  onDownloadDiskBackup: (fileName: string) => void;
  onOpenBackupsFolder: () => Promise<{
    opened: boolean;
    path?: string;
    message?: string;
  }>;
  onRestoreSnapshot: (snapshot: LocalBackupSnapshot) => void;
  onDeleteSnapshot: (snapshotId: string) => void;
  onDownloadJson: () => void;
  onDownloadXlsx: () => void;
  onRestoreInitialSeed: () => void;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export const BackupModal: React.FC<BackupModalProps> = ({
  isOpen,
  onClose,
  state,
  diskConnected,
  diskPaths,
  diskBackups,
  snapshots,
  onCreateManualBackup,
  onRestoreDiskBackup,
  onDeleteDiskBackup,
  onDownloadDiskBackup,
  onOpenBackupsFolder,
  onRestoreSnapshot,
  onDeleteSnapshot,
  onDownloadJson,
  onDownloadXlsx,
  onRestoreInitialSeed,
}) => {
  const [motivo, setMotivo] = useState('');
  const [confirmSeedReset, setConfirmSeedReset] = useState(false);
  const [folderStatus, setFolderStatus] = useState<string | null>(null);
  const [copiedPath, setCopiedPath] = useState(false);

  if (!isOpen) return null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    onCreateManualBackup(motivo.trim() || 'Respaldo manual del usuario');
    setMotivo('');
  };

  const handleOpenFolder = async () => {
    const res = await onOpenBackupsFolder();
    if (res.opened) {
      setFolderStatus(`Carpeta abierta en el explorador: ${res.path ?? ''}`);
    } else if (res.message) {
      setFolderStatus(res.message);
    }
  };

  const handleCopyPath = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPath(true);
      setTimeout(() => setCopiedPath(false), 2000);
    } catch {
      // Silencioso
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-modal-title"
    >
      <div className="w-full max-w-3xl bg-white rounded-lg border border-[#D4DFD7] shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Cabecera */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#1B4332] text-white">
          <div>
            <h2 id="backup-modal-title" className="text-base font-semibold">
              Guardado Local en el Equipo y Respaldos Automáticos
            </h2>
            <p className="text-xs text-[#D8F3DC] mt-0.5 tabular-nums">
              Último guardado persistente: {formatDateTime(state.lastSavedAt)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#D8F3DC] hover:bg-[#265A43] hover:text-white cursor-pointer"
            aria-label="Cerrar ventana"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {/* Ubicación física en el PC */}
          <div className="p-4 rounded-md bg-[#EDF7EF] border border-[#B7E4C7] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#1B4332]">
                <HardDrive className="w-4 h-4 text-[#40916C]" />
                <span>
                  {diskConnected
                    ? 'Persistencia local activa en archivos del PC + Navegador (IndexedDB)'
                    : 'Persistencia local activa en Navegador (IndexedDB + localStorage)'}
                </span>
              </div>
              <span className="text-xs text-[#2D6A4F] font-medium">
                100% sin internet ni nube externa
              </span>
            </div>

            {diskPaths && (
              <div className="grid grid-cols-1 gap-2 text-xs text-[#1B4332]">
                <div className="bg-white/90 px-3 py-2 rounded border border-[#CBEAD1] flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[#52665A]">Archivo principal de datos: </span>
                    <code className="font-mono font-medium break-all">
                      {diskPaths.dataFile}
                    </code>
                  </div>
                </div>
                <div className="bg-white/90 px-3 py-2 rounded border border-[#CBEAD1] flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <span className="text-[#52665A]">Carpeta de respaldos: </span>
                    <code className="font-mono font-medium break-all">
                      {diskPaths.backupsDir}
                    </code>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyPath(diskPaths.backupsDir)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-[#B7E4C7] hover:bg-[#D8F3DC] text-[#1B4332] cursor-pointer shrink-0"
                  >
                    {copiedPath ? (
                      <>
                        <Check className="w-3 h-3 text-[#40916C]" />
                        <span>Copiada</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copiar ruta</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              {diskConnected && (
                <button
                  type="button"
                  onClick={handleOpenFolder}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-[#1B4332] hover:bg-[#265A43] text-white cursor-pointer"
                >
                  <FolderOpen className="w-4 h-4" />
                  <span>Abrir carpeta de respaldos</span>
                </button>
              )}
              <button
                type="button"
                onClick={onDownloadJson}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-white hover:bg-[#F4F7F5] text-[#1B4332] border border-[#B7E4C7] cursor-pointer"
              >
                <Download className="w-4 h-4 text-[#40916C]" />
                <span>Descargar copia local (.json)</span>
              </button>
              <button
                type="button"
                onClick={onDownloadXlsx}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-white hover:bg-[#F4F7F5] text-[#1B4332] border border-[#B7E4C7] cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#40916C]" />
                <span>Descargar Excel (.xlsx)</span>
              </button>
            </div>

            {folderStatus && (
              <p className="text-xs text-[#1B4332] bg-white/80 px-3 py-2 rounded border border-[#CBEAD1]">
                {folderStatus}
              </p>
            )}
          </div>

          {/* Crear respaldo manual inmediato */}
          <div className="space-y-2.5">
            <h3 className="text-sm font-semibold text-[#1B4332]">
              Crear respaldo manual ahora
            </h3>
            <form onSubmit={handleCreate} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Motivo opcional (ej. Cierre del mes o antes de liquidación)"
                className="flex-1 px-3 py-2 text-sm border border-[#CBD7CE] rounded-md focus:outline-none focus:ring-2 focus:ring-[#40916C]"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-md bg-[#40916C] hover:bg-[#2D6A4F] text-white cursor-pointer whitespace-nowrap"
              >
                <Save className="w-4 h-4" />
                <span>Respaldar ahora</span>
              </button>
            </form>
          </div>

          {/* Lista de respaldos en carpeta local del PC */}
          {diskConnected ? (
            <div className="border-t border-[#E4EBE6] pt-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#1B4332]">
                  Archivos en respaldos_ganaderia/ ({diskBackups.length})
                </h3>
                <span className="text-xs text-[#52665A]">
                  Conserva automáticamente los últimos{' '}
                  {diskPaths?.maxAutoBackups ?? 30} respaldos automáticos + manuales
                </span>
              </div>

              {diskBackups.length === 0 ? (
                <div className="p-4 rounded-md bg-[#F7FAF8] border border-[#E4EBE6] text-xs text-[#52665A]">
                  Aún no hay archivos de respaldo en la carpeta local. Haz clic en
                  "Respaldar ahora" para crear el primero.
                </div>
              ) : (
                <div className="divide-y divide-[#E4EBE6] border border-[#E4EBE6] rounded-md overflow-hidden max-h-72 overflow-y-auto">
                  {diskBackups.map((item) => (
                    <div
                      key={item.fileName}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 bg-white hover:bg-[#F9FBF9]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-[#111C16] truncate">
                            {item.motivo}
                          </span>
                          <span className="text-[11px] font-mono text-[#2D6A4F]">
                            {item.tipo === 'manual' ? '[Manual]' : '[Auto]'}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-[#3C5145] truncate mt-0.5">
                          {item.fileName}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#52665A] mt-0.5 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatDateTime(item.createdAt)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{formatBytes(item.sizeBytes)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.counts.lotesPropios} lotes propios</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.counts.animalesPropios} animales</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {item.counts.lotesAumento} aumento ({item.counts.animalesAumento ?? 0} anim.)
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onRestoreDiskBackup(item.fileName)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded bg-[#EDF7EF] hover:bg-[#D8F3DC] text-[#1B4332] border border-[#B7E4C7] cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Restaurar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDownloadDiskBackup(item.fileName)}
                          className="p-1.5 rounded text-[#3C5145] hover:text-[#1B4332] hover:bg-[#EDF7EF] cursor-pointer"
                          title="Descargar archivo de respaldo"
                          aria-label={`Descargar ${item.fileName}`}
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteDiskBackup(item.fileName)}
                          className="p-1.5 rounded text-[#6B7D72] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                          title="Eliminar archivo de respaldo"
                          aria-label={`Eliminar ${item.fileName}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="border-t border-[#E4EBE6] pt-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#1B4332]">
                  Historial en este navegador ({snapshots.length})
                </h3>
                <span className="text-xs text-[#52665A]">
                  Se crea respaldo automático antes de importar o restaurar
                </span>
              </div>

              {snapshots.length === 0 ? (
                <div className="p-4 rounded-md bg-[#F7FAF8] border border-[#E4EBE6] text-xs text-[#52665A]">
                  Aún no hay puntos de restauración manuales guardados en el
                  navegador.
                </div>
              ) : (
                <div className="divide-y divide-[#E4EBE6] border border-[#E4EBE6] rounded-md overflow-hidden max-h-64 overflow-y-auto">
                  {snapshots.map((snap) => (
                    <div
                      key={snap.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 bg-white hover:bg-[#F9FBF9]"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#111C16] truncate">
                          {snap.motivo}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#52665A] mt-0.5 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatDateTime(snap.timestamp)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{snap.data.lotesPropios.length} lotes propios</span>
                          <span aria-hidden="true">·</span>
                          <span>{snap.data.animalesPropios.length} animales</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {snap.data.lotesAumento.length} lotes aumento ({snap.data.animalesAumento?.length ?? 0} anim.)
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onRestoreSnapshot(snap)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded bg-[#EDF7EF] hover:bg-[#D8F3DC] text-[#1B4332] border border-[#B7E4C7] cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Restaurar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSnapshot(snap.id)}
                          className="p-1.5 rounded text-[#6B7D72] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                          title="Eliminar respaldo"
                          aria-label="Eliminar respaldo"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Restaurar datos iniciales Finanzas_Hotel_Ganadero_Pro_v8 */}
          <div className="border-t border-[#E4EBE6] pt-5">
            <div className="p-4 rounded-md bg-[#F7FAF8] border border-[#D4DFD7] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-semibold text-[#1B4332]">
                  Datos base iniciales (Finanzas_Hotel_Ganadero_Pro_v8)
                </h4>
                <p className="text-xs text-[#52665A] mt-0.5">
                  Precarga INT-01 (Nestor Andres Velasco Rugeles), Lote-01 (con 20
                  animales), Lote-02 y Lote-03. Antes de restaurar se guarda un respaldo
                  automático.
                </p>
              </div>
              {!confirmSeedReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmSeedReset(true)}
                  className="px-3 py-2 text-xs font-semibold rounded-md border border-[#1B4332] text-[#1B4332] hover:bg-[#D8F3DC] whitespace-nowrap cursor-pointer"
                >
                  Restaurar datos base
                </button>
              ) : (
                <div className="flex items-center gap-2 shrink-0">
                  <span className="inline-flex items-center gap-1 text-xs text-amber-800 font-medium">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    ¿Confirmar?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onRestoreInitialSeed();
                      setConfirmSeedReset(false);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold rounded bg-[#1B4332] text-white hover:bg-[#2D6A4F] cursor-pointer"
                  >
                    Sí, restaurar
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmSeedReset(false)}
                    className="px-2.5 py-1.5 text-xs font-medium rounded border border-[#CBD7CE] text-[#52665A] hover:bg-white cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
