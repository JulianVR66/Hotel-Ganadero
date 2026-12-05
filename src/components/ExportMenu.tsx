import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
} from 'lucide-react';
import { CsvSection } from '../utils/excel';

export interface ExportMenuCounts {
  propiosLotes: number;
  animales: number;
  ventas: number;
  aumentoLotes: number;
  animalesAumento?: number;
  ventasAumento?: number;
  pesajes: number;
  sanidad: number;
  integrantes: number;
}

interface ExportMenuProps {
  counts: ExportMenuCounts;
  onExportFullXlsx: () => void;
  onExportSectionXlsx: (section: CsvSection) => void;
  onExportAllSingleCsv: () => void;
  onExportCsv: (section: CsvSection) => void;
}

type ExportFormat = 'xlsx' | 'csv';
type ExportScope = 'all' | CsvSection;

export const ExportMenu: React.FC<ExportMenuProps> = ({
  counts,
  onExportFullXlsx,
  onExportSectionXlsx,
  onExportAllSingleCsv,
  onExportCsv,
}) => {
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<ExportFormat>('xlsx');
  const [scope, setScope] = useState<ExportScope>('all');
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const sectionOptions: Array<{
    value: CsvSection;
    label: string;
    countLabel: string;
  }> = [
    {
      value: 'propio',
      label: 'Ganado Propio / Lotes',
      countLabel: `${counts.propiosLotes} lotes`,
    },
    {
      value: 'animales',
      label: 'Inventario Individual Propio (Aretes)',
      countLabel: `${counts.animales} animales`,
    },
    {
      value: 'ventas',
      label: 'Ventas Detalladas Propio',
      countLabel: `${counts.ventas} ventas`,
    },
    {
      value: 'aumento',
      label: 'Ganado al Aumento 50% (Lotes)',
      countLabel: `${counts.aumentoLotes} lotes`,
    },
    {
      value: 'animales_aumento',
      label: 'Inventario Individual Aumento',
      countLabel: `${counts.animalesAumento ?? 0} animales`,
    },
    {
      value: 'ventas_aumento',
      label: 'Ventas Detalladas al Aumento',
      countLabel: `${counts.ventasAumento ?? 0} ventas`,
    },
    {
      value: 'pesajes',
      label: 'Control de Pesajes',
      countLabel: `${counts.pesajes} pesajes`,
    },
    {
      value: 'sanidad',
      label: 'Sanidad y Gastos',
      countLabel: `${counts.sanidad} registros`,
    },
    {
      value: 'resumen',
      label: 'Resumen Independiente',
      countLabel: `${counts.integrantes} integrantes`,
    },
  ];

  const handleSelectFormat = (nextFormat: ExportFormat) => {
    setFormat(nextFormat);
    setScope('all');
  };

  const handleDownload = () => {
    setOpen(false);
    if (format === 'xlsx') {
      if (scope === 'all') {
        onExportFullXlsx();
      } else {
        onExportSectionXlsx(scope);
      }
      return;
    }

    if (scope === 'all') {
      onExportAllSingleCsv();
    } else {
      onExportCsv(scope);
    }
  };

  const selectedOption = sectionOptions.find((o) => o.value === scope);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="true"
        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md bg-[#40916C] hover:bg-[#52B788] text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>Exportar (.xlsx / .csv)</span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Opciones dinámicas de exportación a Excel o CSV"
          className="absolute right-0 mt-2 w-80 sm:w-96 max-w-[calc(100vw-2rem)] bg-white text-[#111C16] rounded-lg border border-[#D4DFD7] shadow-xl p-4 space-y-3.5 z-50"
        >
          <div className="border-b border-[#E4EBE6] pb-2.5">
            <p className="text-xs font-bold text-[#1B4332]">
              Exportar datos para Excel
            </p>
            <p className="text-[11px] text-[#52665A] mt-0.5">
              Descarga el libro Excel con fórmulas y conexiones entre hojas, o un único archivo CSV completo.
            </p>
          </div>

          {/* Paso 1: Selector dinámico de formato */}
          <div className="space-y-1.5">
            <span className="block text-[11px] font-semibold uppercase tracking-wide text-[#52665A]">
              1. Formato de archivo
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleSelectFormat('xlsx')}
                className={`flex items-center justify-between px-3 py-2 rounded-md border text-xs font-semibold transition-colors cursor-pointer ${
                  format === 'xlsx'
                    ? 'bg-[#EDF7EF] border-[#40916C] text-[#1B4332]'
                    : 'bg-[#FAFBF9] border-[#CBD7CE] text-[#3C5145] hover:bg-[#F2F6F3]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#40916C]" />
                  <span>Excel (.xlsx)</span>
                </span>
                {format === 'xlsx' && (
                  <Check className="w-3.5 h-3.5 text-[#1B4332]" />
                )}
              </button>

              <button
                type="button"
                onClick={() => handleSelectFormat('csv')}
                className={`flex items-center justify-between px-3 py-2 rounded-md border text-xs font-semibold transition-colors cursor-pointer ${
                  format === 'csv'
                    ? 'bg-[#EDF7EF] border-[#40916C] text-[#1B4332]'
                    : 'bg-[#FAFBF9] border-[#CBD7CE] text-[#3C5145] hover:bg-[#F2F6F3]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-[#40916C]" />
                  <span>CSV (.csv)</span>
                </span>
                {format === 'csv' && (
                  <Check className="w-3.5 h-3.5 text-[#1B4332]" />
                )}
              </button>
            </div>
          </div>

          {/* Paso 2: Selector dinámico de contenido */}
          <div className="space-y-1.5">
            <label
              htmlFor="export-menu-scope"
              className="block text-[11px] font-semibold uppercase tracking-wide text-[#52665A]"
            >
              2. Datos a exportar
            </label>
            <select
              id="export-menu-scope"
              value={scope}
              onChange={(e) => setScope(e.target.value as ExportScope)}
              className="w-full px-3 py-2 text-xs font-medium border border-[#CBD7CE] rounded-md bg-white text-[#111C16] focus:outline-none focus:ring-2 focus:ring-[#40916C]"
            >
              <option value="all">
                {format === 'xlsx'
                  ? 'Libro completo — 10 hojas con fórmulas y conexiones (Recomendado)'
                  : 'Todos los datos completos en un solo archivo (.csv)'}
              </option>
              {sectionOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label} ({opt.countLabel})
                </option>
              ))}
            </select>
          </div>

          {/* Resumen dinámico */}
          <div className="p-2.5 rounded-md bg-[#F7FAF8] border border-[#E4EBE6] text-[11px] text-[#3C5145] space-y-0.5">
            <p className="font-semibold text-[#1B4332]">
              {format === 'xlsx'
                ? scope === 'all'
                  ? 'Libro .xlsx con 10 hojas enlazadas por fórmulas reales de Excel (Propios, Aumento, Inventarios, Ventas, Pesajes, Sanidad, Resumen).'
                  : `Hoja individual en .xlsx con fórmulas de cálculo: ${selectedOption?.label ?? ''}.`
                : scope === 'all'
                ? 'Un único archivo .csv (UTF-8 con tildes) con todas las secciones completas de la app listo para abrir o importar.'
                : `Archivo .csv individual (UTF-8 con tildes) listo para Excel: ${
                    selectedOption?.label ?? ''
                  }.`}
            </p>
            <p className="text-[#52665A]">
              Al descargar, podrás elegir la carpeta directamente en Windows.
            </p>
          </div>

          <button
            type="button"
            onClick={handleDownload}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-[#1B4332] hover:bg-[#2D6A4F] text-white transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>
              {format === 'xlsx'
                ? scope === 'all'
                  ? 'Descargar Excel con Fórmulas (.xlsx)'
                  : 'Descargar Tabla (.xlsx)'
                : scope === 'all'
                ? 'Descargar Todo en un CSV (.csv)'
                : 'Descargar Tabla (.csv)'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
};
