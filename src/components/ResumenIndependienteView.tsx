import React, { useMemo } from 'react';
import {
  Download,
  FileSpreadsheet,
  GripVertical,
  ShieldCheck,
} from 'lucide-react';
import {
  AnimalPropio,
  Integrante,
  LoteAumento,
  LotePropio,
  SanidadGastoRecord,
  SocioAumento,
} from '../types/cattle';
import {
  calcMetricasAumento,
  calcResumenPorIntegrante,
  formatCurrency,
  formatKg,
} from '../utils/format';
import { CsvSection } from '../utils/excel';
import { applyTabOrder } from '../utils/reorder';
import { useScopedDragReorder } from '../hooks/useScopedDragReorder';

interface ResumenIndependienteViewProps {
  integrantes: Integrante[];
  lotesPropios: LotePropio[];
  animalesPropios: AnimalPropio[];
  sociosAumento: SocioAumento[];
  lotesAumento: LoteAumento[];
  sanidadGastos: SanidadGastoRecord[];
  customOrder?: string[];
  onReorder?: (orderedIds: string[]) => void;
  onExportCsv: (section: CsvSection) => void;
  onExportXlsx: () => void;
}

export const ResumenIndependienteView: React.FC<
  ResumenIndependienteViewProps
> = ({
  integrantes,
  lotesPropios,
  animalesPropios,
  sociosAumento,
  lotesAumento,
  sanidadGastos,
  customOrder,
  onReorder,
  onExportCsv,
  onExportXlsx,
}) => {
  const resumenRows = useMemo(
    () =>
      calcResumenPorIntegrante(
        integrantes,
        lotesPropios,
        animalesPropios,
        sanidadGastos
      ),
    [integrantes, lotesPropios, animalesPropios, sanidadGastos]
  );

  const orderedResumenRows = useMemo(
    () => applyTabOrder(resumenRows, (r) => r.id, customOrder, 'end'),
    [resumenRows, customOrder]
  );

  const resumenDrag = useScopedDragReorder({
    groupKey: 'resumen:integrantes',
    allDisplayIds: orderedResumenRows.map((r) => r.id),
    visibleIds: orderedResumenRows.map((r) => r.id),
    onReorder: (_groupKey, ids) => onReorder?.(ids),
  });

  const totalesPropio = useMemo(() => {
    return resumenRows.reduce(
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
  }, [resumenRows]);

  const totalesAumento = useMemo(() => {
    return lotesAumento.reduce(
      (acc, l) => {
        const m = calcMetricasAumento(l);
        return {
          lotes: acc.lotes + 1,
          cabezas: acc.cabezas + l.cabezas,
          kilosGanados: acc.kilosGanados + m.kilosGanados,
          kilosSocio: acc.kilosSocio + m.kilosSocio,
          kilosFinca: acc.kilosFinca + m.kilosFinca,
          netoPagarSocio: acc.netoPagarSocio + m.netoPagarSocio,
          pagosRealizados: acc.pagosRealizados + m.pagosRealizados,
          saldoPendiente: acc.saldoPendiente + m.saldoPendiente,
        };
      },
      {
        lotes: 0,
        cabezas: 0,
        kilosGanados: 0,
        kilosSocio: 0,
        kilosFinca: 0,
        netoPagarSocio: 0,
        pagosRealizados: 0,
        saldoPendiente: 0,
      }
    );
  }, [lotesAumento]);

  const gastosResumen = useMemo(() => {
    let propio = 0;
    let aumento = 0;
    let general = 0;
    for (const g of sanidadGastos) {
      const val = g.costoTotal || 0;
      if (g.linea === 'propio') propio += val;
      else if (g.linea === 'aumento') aumento += val;
      else general += val;
    }
    return {
      propio,
      aumento,
      general,
      total: propio + aumento + general,
    };
  }, [sanidadGastos]);

  return (
    <div className="space-y-6">
      {/* Encabezado Línea 3 */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white border border-[#D4DFD7] rounded-lg p-5">
        <div>
          <h1 className="text-xl font-bold text-[#1B4332]">
            Línea 3 — Resumen Independiente
          </h1>
          <p className="text-sm text-[#3C5145] mt-1">
            Consolidado financiero y de inventario por integrante de Ganado Propio /
            Familia, incluyendo sus gastos vinculados sin deudas de hotel ni mezcla
            con sociedad al aumento.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onExportCsv('resumen')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md border border-[#1B4332] text-[#1B4332] hover:bg-[#D8F3DC] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Exportar Resumen .csv</span>
          </button>
          <button
            type="button"
            onClick={onExportXlsx}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#40916C] hover:bg-[#2D6A4F] text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Exportar Excel Completo (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* Tabla principal consolidada por integrante */}
      <div className="bg-white border border-[#D4DFD7] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E4EBE6] bg-[#FAFBF9] flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#1B4332]">
            Consolidado por Integrante — Ganado Propio y de Familia
          </h2>
          <span className="inline-flex items-center gap-1.5 text-xs text-[#3C5145]">
            <ShieldCheck className="w-4 h-4 text-[#40916C]" />
            <span>Sin cargos de hotel · Utilidad calculada sobre lotes con venta</span>
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#EDF7EF] text-[#1B4332] border-b border-[#D4DFD7]">
                <th className="py-3 px-3 font-semibold whitespace-nowrap">ID</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap">Nombre</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap">
                  Tipo / Parentesco
                </th>
                <th className="py-3 px-3 font-semibold text-right whitespace-nowrap">
                  Lotes
                </th>
                <th className="py-3 px-3 font-semibold text-right whitespace-nowrap">
                  Cabezas Activas
                </th>
                <th className="py-3 px-3 font-semibold text-right whitespace-nowrap">
                  Cabezas Vendidas
                </th>
                <th className="py-3 px-3 font-semibold text-right whitespace-nowrap">
                  Kilos de Ingreso
                </th>
                <th className="py-3 px-3 font-semibold text-right whitespace-nowrap">
                  Costo Puesto
                </th>
                <th className="py-3 px-3 font-semibold text-right whitespace-nowrap">
                  Gastos / Sanidad
                </th>
                <th className="py-3 px-3 font-semibold text-right whitespace-nowrap">
                  Ingreso por Venta
                </th>
                <th className="py-3 px-3 font-semibold text-right whitespace-nowrap">
                  Utilidad Neta
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EFEA]">
              {orderedResumenRows.map((row) => {
                const rowDrag = resumenDrag.getItemDragProps(row.id);
                return (
                  <tr
                    key={row.id}
                    draggable={rowDrag.draggable}
                    onDragStart={rowDrag.onDragStart}
                    onDragOver={rowDrag.onDragOver}
                    onDragLeave={rowDrag.onDragLeave}
                    onDrop={rowDrag.onDrop}
                    onDragEnd={rowDrag.onDragEnd}
                    className={`hover:bg-[#F7FAF8] transition-colors ${rowDrag.indicatorClassName}`}
                  >
                    <td className="py-3 px-3 font-mono font-semibold text-[#1B4332] whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        {resumenDrag.canDrag && (
                          <span
                            title="Arrastra para mover arriba o abajo"
                            className="text-[#7A8F82] hover:text-[#1B4332] cursor-grab active:cursor-grabbing shrink-0"
                          >
                            <GripVertical className="w-3.5 h-3.5" />
                          </span>
                        )}
                        <span>{row.id}</span>
                      </div>
                    </td>
                  <td className="py-3 px-3 font-medium text-[#111C16] whitespace-nowrap">
                    {row.nombre}
                  </td>
                  <td className="py-3 px-3 text-[#3C5145] whitespace-nowrap">
                    {row.tipoParentesco}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">
                    {row.lotes}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-medium">
                    {row.cabezasActivas}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">
                    {row.cabezasVendidas}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">
                    {formatKg(row.kilosIngreso)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-[#1B4332]">
                    {formatCurrency(row.costoPuesto)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#3C5145]">
                    {formatCurrency(row.gastosSanidad)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">
                    {formatCurrency(row.ingresoVenta)}
                  </td>
                  <td
                    className={`py-3 px-3 text-right font-mono tabular-nums font-bold ${
                      row.utilidadNeta >= 0 ? 'text-[#1B4332]' : 'text-red-700'
                    }`}
                  >
                    <div>{formatCurrency(row.utilidadNeta)}</div>
                    {row.gastosSanidad > 0 && row.ingresoVenta > 0 && (
                      <div className="text-[11px] font-normal text-[#52665A]">
                        Tras gastos:{' '}
                        {formatCurrency(row.utilidadNeta - row.gastosSanidad)}
                      </div>
                    )}
                  </td>
                </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-[#1B4332] text-white font-semibold">
                <td className="py-3 px-3 font-mono">TOTAL</td>
                <td className="py-3 px-3" colSpan={2}>
                  Ganado Propio y de Familia ({resumenRows.length} integrantes)
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums">
                  {totalesPropio.lotes}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums">
                  {totalesPropio.cabezasActivas}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums">
                  {totalesPropio.cabezasVendidas}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums">
                  {formatKg(totalesPropio.kilosIngreso)}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums">
                  {formatCurrency(totalesPropio.costoPuesto)}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums">
                  {formatCurrency(totalesPropio.gastosSanidad)}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums">
                  {formatCurrency(totalesPropio.ingresoVenta)}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums">
                  {formatCurrency(totalesPropio.utilidadNeta)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Bloque separado de referencia para Ganado al Aumento (Línea 2) */}
      <div className="bg-white border border-[#D4DFD7] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E4EBE6] bg-[#FAFBF9] flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#1B4332]">
            Referencia Separada — Línea 2: Ganado al Aumento (Sociedad)
          </h2>
          <span className="text-xs text-[#52665A]">
            Cuentas totalmente independientes de Ganado Propio / Familia
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E4EBE6]">
          <div className="p-4">
            <p className="text-xs text-[#52665A]">Socios y Lotes</p>
            <p className="text-lg font-bold text-[#1B4332] mt-1 tabular-nums">
              {sociosAumento.length} socios · {totalesAumento.lotes} lotes
            </p>
            <p className="text-xs text-[#52665A] mt-0.5 tabular-nums">
              {totalesAumento.cabezas} cabezas · Gastos reg.:{' '}
              {formatCurrency(gastosResumen.aumento)}
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs text-[#52665A]">Kilos Ganados (Reparto)</p>
            <p className="text-lg font-bold text-[#1B4332] mt-1 tabular-nums">
              {formatKg(totalesAumento.kilosGanados)}
            </p>
            <p className="text-xs text-[#52665A] mt-0.5 tabular-nums">
              Socio: {formatKg(totalesAumento.kilosSocio)} · Finca:{' '}
              {formatKg(totalesAumento.kilosFinca)}
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs text-[#52665A]">Neto a Pagar a Socios</p>
            <p className="text-lg font-bold text-[#1B4332] mt-1 tabular-nums">
              {formatCurrency(totalesAumento.netoPagarSocio)}
            </p>
            <p className="text-xs text-[#52665A] mt-0.5 tabular-nums">
              Pagado: {formatCurrency(totalesAumento.pagosRealizados)}
            </p>
          </div>
          <div className="p-4 bg-[#F7FBF8]">
            <p className="text-xs text-[#52665A]">Saldo Pendiente Sociedades</p>
            <p
              className={`text-lg font-bold mt-1 tabular-nums ${
                totalesAumento.saldoPendiente > 0
                  ? 'text-amber-700'
                  : 'text-[#1B4332]'
              }`}
            >
              {formatCurrency(totalesAumento.saldoPendiente)}
            </p>
            <p className="text-xs text-[#52665A] mt-0.5">
              Liquidación exclusiva de Línea 2
            </p>
          </div>
        </div>
      </div>

      {/* Bloque separado de Gastos y Sanidad por Línea */}
      <div className="bg-white border border-[#D4DFD7] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E4EBE6] bg-[#FAFBF9] flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#1B4332]">
            Resumen de Gastos y Sanidad por Línea
          </h2>
          <span className="text-xs text-[#52665A] tabular-nums">
            Total general registrado: {formatCurrency(gastosResumen.total)}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#E4EBE6]">
          <div className="p-4">
            <p className="text-xs text-[#52665A]">Ganado Propio / Familia</p>
            <p className="text-lg font-bold text-[#1B4332] mt-1 tabular-nums">
              {formatCurrency(gastosResumen.propio)}
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs text-[#52665A]">Ganado al Aumento (50%)</p>
            <p className="text-lg font-bold text-[#1B4332] mt-1 tabular-nums">
              {formatCurrency(gastosResumen.aumento)}
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs text-[#52665A]">Gastos Generales / Finca</p>
            <p className="text-lg font-bold text-[#1B4332] mt-1 tabular-nums">
              {formatCurrency(gastosResumen.general)}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
