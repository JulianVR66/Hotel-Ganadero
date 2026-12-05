import React, { useRef } from 'react';
import {
  Upload,
  Save,
  FolderOpen,
  HardDrive,
} from 'lucide-react';
import { BusinessTab } from '../types/cattle';
import { formatTimeOnly } from '../utils/format';
import { CsvSection } from '../utils/excel';
import { ExportMenu, ExportMenuCounts } from './ExportMenu';

interface TopHeaderProps {
  activeTab: BusinessTab;
  onSelectTab: (tab: BusinessTab) => void;
  lastSavedAt: string;
  diskConnected: boolean;
  exportCounts: ExportMenuCounts;
  onQuickBackupNow: () => void;
  onOpenBackupModal: () => void;
  onExportXlsx: () => void;
  onExportSectionXlsx: (section: CsvSection) => void;
  onExportCsv: (section: CsvSection) => void;
  onExportAllCsvZip: () => void;
  onExportCompleteBundle: () => void;
  onSelectImportFile: (file: File) => void;
}

const TABS: Array<{ id: BusinessTab; label: string }> = [
  { id: 'propio', label: '1. Ganado Propio / Familia' },
  { id: 'aumento', label: '2. Ganado al Aumento 50%' },
  { id: 'resumen', label: '3. Resumen Independiente' },
  { id: 'instrucciones', label: '4. Instrucciones' },
];

export const TopHeader: React.FC<TopHeaderProps> = ({
  activeTab,
  onSelectTab,
  lastSavedAt,
  diskConnected,
  exportCounts,
  onQuickBackupNow,
  onOpenBackupModal,
  onExportXlsx,
  onExportSectionXlsx,
  onExportCsv,
  onExportAllCsvZip,
  onExportCompleteBundle,
  onSelectImportFile,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onSelectImportFile(file);
    }
    e.target.value = '';
  };

  return (
    <header className="sticky top-0 z-30 bg-[#1B4332] text-white border-b border-[#143325] shadow-sm print:hidden">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3 py-3">
          {/* Zona 1: Marca */}
          <div className="flex items-center shrink-0">
            <span className="text-lg font-bold tracking-tight text-white whitespace-nowrap">
              Hotel Ganadero
            </span>
          </div>

          {/* Zona 2: Pestañas de líneas de negocio */}
          <nav
            aria-label="Líneas de negocio"
            className="order-3 xl:order-2 w-full xl:w-auto flex items-center gap-1 overflow-x-auto pb-1 xl:pb-0"
          >
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectTab(tab.id)}
                  className={`px-3 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D8F3DC] ${
                    isActive
                      ? 'bg-[#D8F3DC] text-[#1B4332] font-semibold'
                      : 'text-[#E8F5EB] hover:bg-[#265A43] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Zona 3: Guardado local + Respaldar ahora + Carpeta + Exportar .xlsx / .csv */}
          <div className="order-2 xl:order-3 flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenBackupModal}
              title={
                diskConnected
                  ? 'Guardado persistente en el equipo + respaldo en navegador. Clic para ver carpeta de respaldos.'
                  : 'Guardado local en navegador (IndexedDB). Clic para gestionar respaldos.'
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-md bg-[#143527] hover:bg-[#265A43] text-[#D8F3DC] border border-[#2D6A4F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <HardDrive className="w-3.5 h-3.5 text-[#74C69D] shrink-0" />
              <span className="hidden md:inline tabular-nums">
                {diskConnected ? 'Local PC' : 'Navegador'} ·{' '}
                {formatTimeOnly(lastSavedAt)}
              </span>
              <FolderOpen className="w-3.5 h-3.5 text-[#B7E4C7] shrink-0" />
            </button>

            <button
              type="button"
              onClick={onQuickBackupNow}
              title="Guardar respaldo inmediato con fecha y hora en la carpeta local"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md bg-[#2D6A4F] hover:bg-[#40916C] text-white border border-[#52B788]/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5 shrink-0" />
              <span>Respaldar ahora</span>
            </button>

            <ExportMenu
              counts={exportCounts}
              onExportFullXlsx={onExportXlsx}
              onExportSectionXlsx={onExportSectionXlsx}
              onExportCsv={onExportCsv}
              onExportAllCsvZip={onExportAllCsvZip}
              onExportCompleteBundle={onExportCompleteBundle}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md bg-white/10 hover:bg-white/20 text-white border border-white/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 shrink-0" />
              <span>Cargar .xlsx</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv,.json"
              onChange={handleFileChange}
              className="hidden"
              aria-label="Cargar archivo Excel, CSV o respaldo JSON"
            />
          </div>
        </div>
      </div>
    </header>
  );
};
