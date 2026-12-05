import React from 'react';
import {
  X,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ShieldCheck,
} from 'lucide-react';
import { ImportPreviewResult } from '../utils/excel';

interface ImportModalProps {
  preview: ImportPreviewResult | null;
  onClose: () => void;
  onConfirmImport: () => void;
}

export const ImportModal: React.FC<ImportModalProps> = ({
  preview,
  onClose,
  onConfirmImport,
}) => {
  if (!preview) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="w-full max-w-lg bg-white rounded-lg border border-[#D4DFD7] shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 bg-[#1B4332] text-white">
          <div>
            <h2 id="import-modal-title" className="text-base font-semibold">
              Validación de Archivo Importado
            </h2>
            <p className="text-xs text-[#D8F3DC] mt-0.5 truncate max-w-sm">
              {preview.fileName}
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

        <div className="p-6 space-y-4">
          {!preview.valid ? (
            <div className="p-4 rounded-md bg-red-50 border border-red-200 space-y-2">
              <div className="flex items-center gap-2 text-red-800 font-semibold text-sm">
                <XCircle className="w-4 h-4 shrink-0" />
                <span>No se pudo validar el archivo</span>
              </div>
              <ul className="text-xs text-red-700 list-disc pl-5 space-y-1">
                {preview.errors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          ) : (
            <>
              <div className="p-4 rounded-md bg-[#EDF7EF] border border-[#B7E4C7] space-y-2">
                <div className="flex items-center gap-2 text-[#1B4332] font-semibold text-sm">
                  <CheckCircle2 className="w-4 h-4 text-[#40916C] shrink-0" />
                  <span>Archivo listo para cargar</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs text-[#1B4332] pt-1 tabular-nums">
                  <div className="bg-white/80 px-3 py-2 rounded border border-[#D8F3DC]">
                    Integrantes Propio/Familia: <strong>{preview.integrantesCount}</strong>
                  </div>
                  <div className="bg-white/80 px-3 py-2 rounded border border-[#D8F3DC]">
                    Lotes Propios: <strong>{preview.lotesPropiosCount}</strong>
                  </div>
                  <div className="bg-white/80 px-3 py-2 rounded border border-[#D8F3DC]">
                    Animales Propios: <strong>{preview.animalesPropiosCount}</strong>
                  </div>
                  <div className="bg-white/80 px-3 py-2 rounded border border-[#D8F3DC]">
                    Ventas Propio: <strong>{preview.ventasPropiosCount}</strong>
                  </div>
                  <div className="bg-white/80 px-3 py-2 rounded border border-[#D8F3DC]">
                    Socios / Lotes Aumento:{' '}
                    <strong>
                      {preview.sociosAumentoCount} / {preview.lotesAumentoCount}
                    </strong>
                  </div>
                  <div className="bg-white/80 px-3 py-2 rounded border border-[#D8F3DC]">
                    Animales / Ventas Aumento:{' '}
                    <strong>
                      {preview.animalesAumentoCount} / {preview.ventasAumentoCount}
                    </strong>
                  </div>
                  <div className="bg-white/80 px-3 py-2 rounded border border-[#D8F3DC]">
                    Pesajes Registrados: <strong>{preview.pesajesCount}</strong>
                  </div>
                  <div className="bg-white/80 px-3 py-2 rounded border border-[#D8F3DC]">
                    Gastos y Sanidad: <strong>{preview.sanidadGastosCount}</strong>
                  </div>
                </div>
              </div>

              {preview.warnings.length > 0 && (
                <div className="p-3.5 rounded-md bg-amber-50 border border-amber-200 space-y-1">
                  <div className="flex items-center gap-1.5 text-amber-800 font-semibold text-xs">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Observaciones detectadas</span>
                  </div>
                  <ul className="text-xs text-amber-800 list-disc pl-5 space-y-0.5">
                    {preview.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex items-start gap-2.5 p-3 rounded-md bg-[#F7FAF8] border border-[#E4EBE6] text-xs text-[#3C5145]">
                <ShieldCheck className="w-4 h-4 text-[#40916C] shrink-0 mt-0.5" />
                <span>
                  Protección automática: antes de aplicar los datos importados se creará un
                  respaldo local con tu información actual por si deseas revertir el cambio.
                </span>
              </div>
            </>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E4EBE6]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-md border border-[#CBD7CE] text-[#3C5145] hover:bg-[#F4F7F5] cursor-pointer"
            >
              Cancelar
            </button>
            {preview.valid && (
              <button
                type="button"
                onClick={onConfirmImport}
                className="px-4 py-2 text-sm font-semibold rounded-md bg-[#40916C] hover:bg-[#2D6A4F] text-white cursor-pointer"
              >
                Crear respaldo e importar datos
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
