import React from 'react';
import { Printer, X, FileCheck2 } from 'lucide-react';
import {
  calcGdpInfo,
  formatCurrency,
  formatDateTime,
  formatKg,
} from '../utils/format';

export type ReceiptModalData =
  | {
      kind: 'venta_propio';
      folio: string;
      fechaVenta: string;
      propietarioId: string;
      propietarioNombre: string;
      parentesco: string;
      loteId: string;
      categoria: string;
      fechaIngreso: string;
      areteDetalle: string;
      cabezas: number;
      pesoIngresoBaseKg: number;
      pesoSalidaKg: number;
      precioVentaKg: number;
      ingresoNeto: number;
      costoPuestoProporcional: number;
      gastosLoteTotal: number;
      comprador?: string;
      observaciones?: string;
    }
  | {
      kind: 'lote_propio';
      folio: string;
      fechaVenta: string;
      propietarioId: string;
      propietarioNombre: string;
      parentesco: string;
      loteId: string;
      categoria: string;
      proveedor: string;
      fechaIngreso: string;
      cabezasTotales: number;
      cabezasVendidas: number;
      pesoIngresoTotalKg: number;
      pesoSalidaTotalKg: number;
      ingresoNeto: number;
      costoPuestoTotal: number;
      gastosLoteTotal: number;
      comprador?: string;
      observaciones?: string;
      detalleVentas: Array<{
        id: string;
        fecha: string;
        areteDetalle: string;
        cabezas: number;
        pesoSalidaKg: number;
        ingresoNeto: number;
        comprador?: string;
      }>;
    }
  | {
      kind: 'liquidacion_aumento';
      folio: string;
      fechaLiquidacion: string;
      socioId: string;
      socioNombre: string;
      socioContacto?: string;
      loteId: string;
      categoria: string;
      descripcionLote: string;
      fechaIngreso: string;
      cabezas: number;
      pesoInicialKg: number;
      pesoVentaKg: number;
      precioVentaKg: number;
      porcentajeSocio: number;
      kilosGanados: number;
      kilosSocio: number;
      kilosFinca: number;
      valorBrutoSocio: number;
      deducciones: number;
      netoPagarSocio: number;
      pagosRealizados: number;
      saldoPendiente: number;
      gastosLote: number;
      observaciones?: string;
    }
  | {
      kind: 'venta_aumento';
      folio: string;
      fechaVenta: string;
      socioId: string;
      socioNombre: string;
      socioContacto?: string;
      loteId: string;
      categoria: string;
      descripcionLote: string;
      fechaIngreso: string;
      areteDetalle: string;
      cabezas: number;
      pesoIngresoBaseKg: number;
      pesoSalidaKg: number;
      precioVentaKg: number;
      porcentajeSocio: number;
      kilosGanados: number;
      kilosSocio: number;
      kilosFinca: number;
      valorTotalVenta: number;
      valorBrutoSocio: number;
      deducciones: number;
      netoPagarSocio: number;
      pagoSocio: number;
      comprador?: string;
      observaciones?: string;
    };

interface VentaReceiptModalProps {
  receipt: ReceiptModalData | null;
  onClose: () => void;
}

export const VentaReceiptModal: React.FC<VentaReceiptModalProps> = ({
  receipt,
  onClose,
}) => {
  if (!receipt) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:static print:inset-auto print:bg-white print:p-0 print:block"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div className="w-full max-w-3xl bg-white rounded-lg border border-[#D4DFD7] shadow-2xl overflow-hidden max-h-[92vh] flex flex-col print:max-h-none print:shadow-none print:border-0 print:rounded-none">
        {/* Barra de acciones (oculta al imprimir/PDF) */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#1B4332] text-white print:hidden">
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-[#D8F3DC]" />
            <h2 id="receipt-modal-title" className="text-sm font-semibold">
              Vista Previa de Comprobante / Liquidación ({receipt.folio})
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-[#40916C] hover:bg-[#52B788] text-white cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir / Guardar PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded text-[#D8F3DC] hover:bg-[#265A43] cursor-pointer"
              aria-label="Cerrar comprobante"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Documento imprimible */}
        <div
          id="printable-receipt"
          className="p-6 sm:p-8 overflow-y-auto print:overflow-visible space-y-6 text-[#111C16] bg-white"
        >
          {/* Membrete */}
          <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b-2 border-[#1B4332]">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#40916C]">
                Hotel Ganadero — Gestión Pecuaria
              </p>
              <h1 className="text-xl font-bold text-[#1B4332] mt-0.5">
                {receipt.kind === 'venta_propio'
                  ? 'Comprobante de Venta Individual'
                  : receipt.kind === 'lote_propio'
                  ? 'Liquidación Consolidada de Lote'
                  : receipt.kind === 'venta_aumento'
                  ? 'Comprobante de Venta y Reparto al Aumento'
                  : 'Liquidación de Sociedad al Aumento (50%)'}
              </h1>
              <p className="text-xs text-[#52665A] mt-1">
                {receipt.kind === 'liquidacion_aumento' ||
                receipt.kind === 'venta_aumento'
                  ? 'Línea 2: Reparto sobre kilos ganados en sociedad.'
                  : 'Línea 1: Ganado Propio / Familia (100% independiente, sin cargos de hotel).'}
              </p>
            </div>
            <div className="text-right text-xs space-y-1 tabular-nums">
              <div className="inline-block px-3 py-1 rounded bg-[#EDF7EF] border border-[#B7E4C7] font-mono font-bold text-[#1B4332]">
                Folio: {receipt.folio}
              </div>
              <p className="text-[#52665A]">
                Fecha operación:{' '}
                <strong className="text-[#111C16]">
                  {receipt.kind === 'liquidacion_aumento'
                    ? receipt.fechaLiquidacion
                    : receipt.fechaVenta}
                </strong>
              </p>
              <p className="text-[11px] text-[#6B7D72]">
                Emitido: {formatDateTime(new Date().toISOString())}
              </p>
            </div>
          </div>

          {receipt.kind === 'venta_propio' && (() => {
            const gdp =
              receipt.pesoSalidaKg > 0 && receipt.pesoIngresoBaseKg > 0
                ? calcGdpInfo(
                    receipt.pesoIngresoBaseKg,
                    receipt.pesoSalidaKg,
                    receipt.fechaIngreso,
                    receipt.fechaVenta,
                    receipt.cabezas
                  )
                : null;
            const utilidadEst =
              receipt.ingresoNeto - receipt.costoPuestoProporcional;

            return (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-[#FAFBF9] border border-[#D4DFD7] rounded-md p-4">
                  <div className="space-y-1.5">
                    <p>
                      <span className="text-[#52665A]">Propietario / Integrante:</span>{' '}
                      <strong className="text-[#1B4332]">
                        {receipt.propietarioId} — {receipt.propietarioNombre}
                      </strong>{' '}
                      ({receipt.parentesco})
                    </p>
                    <p>
                      <span className="text-[#52665A]">Lote / Categoría:</span>{' '}
                      <strong className="font-mono">{receipt.loteId}</strong> ·{' '}
                      {receipt.categoria}
                    </p>
                    <p>
                      <span className="text-[#52665A]">Fecha ingreso base:</span>{' '}
                      <span className="tabular-nums">{receipt.fechaIngreso}</span>
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <p>
                      <span className="text-[#52665A]">Comprador:</span>{' '}
                      <strong>{receipt.comprador || 'Sin especificar'}</strong>
                    </p>
                    <p>
                      <span className="text-[#52665A]">ID / Aretes vendidos:</span>{' '}
                      <strong className="font-mono text-[#1B4332]">
                        {receipt.areteDetalle}
                      </strong>
                    </p>
                    <p>
                      <span className="text-[#52665A]">Cabezas facturadas:</span>{' '}
                      <strong className="font-mono">{receipt.cabezas} cab.</strong>
                    </p>
                  </div>
                </div>

                <div className="border border-[#D4DFD7] rounded-md overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#EDF7EF] text-[#1B4332] border-b border-[#D4DFD7]">
                        <th className="py-2.5 px-3 font-semibold">Concepto</th>
                        <th className="py-2.5 px-3 font-semibold text-right">
                          Detalle / Cantidad
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8EFEA] tabular-nums">
                      <tr>
                        <td className="py-2.5 px-3 text-[#3C5145]">
                          Peso base de ingreso (estimado/ficha)
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">
                          {formatKg(receipt.pesoIngresoBaseKg)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 text-[#3C5145]">
                          Peso de salida en báscula
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-[#1B4332]">
                          {receipt.pesoSalidaKg > 0
                            ? formatKg(receipt.pesoSalidaKg)
                            : 'No registrado'}
                        </td>
                      </tr>
                      {gdp && (
                        <>
                          <tr>
                            <td className="py-2.5 px-3 text-[#3C5145]">
                              Kilos ganados / Rendimiento en peso
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-semibold text-[#1B4332]">
                              {gdp.kilosGanados > 0 ? '+' : ''}
                              {formatKg(gdp.kilosGanados)}
                              {gdp.rendimientoPct !== null
                                ? ` (${gdp.rendimientoPct >= 0 ? '+' : ''}${gdp.rendimientoPct.toFixed(1)}%)`
                                : ''}
                            </td>
                          </tr>
                          <tr>
                            <td className="py-2.5 px-3 text-[#3C5145]">
                              Estadía y Ganancia Diaria de Peso (GDP)
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono">
                              {gdp.dias} días ·{' '}
                              {gdp.gdpKgDia !== null
                                ? `${gdp.gdpKgDia.toFixed(2)} kg/cab/día (${gdp.gdpGramosDia} g/día)`
                                : '—'}
                            </td>
                          </tr>
                        </>
                      )}
                      <tr>
                        <td className="py-2.5 px-3 text-[#3C5145]">
                          Precio pactado por kilogramo
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">
                          {receipt.precioVentaKg > 0
                            ? `${formatCurrency(receipt.precioVentaKg)} / kg`
                            : receipt.pesoSalidaKg > 0
                            ? `${formatCurrency(
                                Math.round(receipt.ingresoNeto / receipt.pesoSalidaKg)
                              )} / kg`
                            : 'Valor global'}
                        </td>
                      </tr>
                      <tr className="bg-[#FAFBF9]">
                        <td className="py-2.5 px-3 text-[#3C5145]">
                          Costo puesto proporcional ({receipt.cabezas} cab.)
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">
                          {formatCurrency(receipt.costoPuestoProporcional)}
                        </td>
                      </tr>
                      <tr className="bg-[#EDF7EF] font-bold text-[#1B4332]">
                        <td className="py-3 px-3">INGRESO NETO DE LA VENTA</td>
                        <td className="py-3 px-3 text-right font-mono text-base">
                          {formatCurrency(receipt.ingresoNeto)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 font-semibold text-[#1B4332]">
                          Utilidad bruta estimada (Ingreso - Costo proporcional)
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono font-bold ${
                            utilidadEst >= 0 ? 'text-[#1B4332]' : 'text-red-700'
                          }`}
                        >
                          {formatCurrency(utilidadEst)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {receipt.gastosLoteTotal > 0 && (
                  <p className="text-[11px] text-[#52665A]">
                    Referencia: el lote completo {receipt.loteId} registra{' '}
                    <strong>{formatCurrency(receipt.gastosLoteTotal)}</strong> en
                    sanidad y gastos acumulados.
                  </p>
                )}
              </>
            );
          })()}

          {receipt.kind === 'lote_propio' && (() => {
            const utilidad = receipt.ingresoNeto - receipt.costoPuestoTotal;
            const gdp =
              receipt.pesoSalidaTotalKg > 0 && receipt.pesoIngresoTotalKg > 0
                ? calcGdpInfo(
                    receipt.pesoIngresoTotalKg,
                    receipt.pesoSalidaTotalKg,
                    receipt.fechaIngreso,
                    receipt.fechaVenta,
                    Math.max(1, receipt.cabezasVendidas)
                  )
                : null;
            return (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-[#FAFBF9] border border-[#D4DFD7] rounded-md p-4">
                  <div className="space-y-1.5">
                    <p>
                      <span className="text-[#52665A]">Propietario / Integrante:</span>{' '}
                      <strong className="text-[#1B4332]">
                        {receipt.propietarioId} — {receipt.propietarioNombre}
                      </strong>{' '}
                      ({receipt.parentesco})
                    </p>
                    <p>
                      <span className="text-[#52665A]">Lote / Categoría:</span>{' '}
                      <strong className="font-mono">{receipt.loteId}</strong> ·{' '}
                      {receipt.categoria}
                    </p>
                    <p>
                      <span className="text-[#52665A]">Proveedor compra:</span>{' '}
                      <span>{receipt.proveedor}</span> ({receipt.fechaIngreso})
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <p>
                      <span className="text-[#52665A]">Comprador principal:</span>{' '}
                      <strong>{receipt.comprador || 'Varios / Sin especificar'}</strong>
                    </p>
                    <p>
                      <span className="text-[#52665A]">Cabezas vendidas / total:</span>{' '}
                      <strong className="font-mono">
                        {receipt.cabezasVendidas} / {receipt.cabezasTotales} cab.
                      </strong>
                    </p>
                    <p>
                      <span className="text-[#52665A]">Peso ingreso lote:</span>{' '}
                      <strong className="font-mono">
                        {formatKg(receipt.pesoIngresoTotalKg)}
                      </strong>
                    </p>
                  </div>
                </div>

                {receipt.detalleVentas.length > 0 && (
                  <div className="border border-[#D4DFD7] rounded-md overflow-hidden">
                    <div className="px-3 py-2 bg-[#FAFBF9] border-b border-[#E4EBE6] text-xs font-bold text-[#1B4332]">
                      Desglose de Ventas Parciales del Lote ({receipt.detalleVentas.length})
                    </div>
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#EDF7EF] text-[#1B4332] border-b border-[#D4DFD7]">
                          <th className="py-2 px-3 font-semibold">ID</th>
                          <th className="py-2 px-3 font-semibold">Fecha</th>
                          <th className="py-2 px-3 font-semibold">Aretes / Detalle</th>
                          <th className="py-2 px-3 font-semibold text-right">Cab.</th>
                          <th className="py-2 px-3 font-semibold text-right">Peso Salida</th>
                          <th className="py-2 px-3 font-semibold text-right">Ingreso</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8EFEA] tabular-nums">
                        {receipt.detalleVentas.map((dv) => (
                          <tr key={dv.id}>
                            <td className="py-2 px-3 font-mono font-semibold text-[#1B4332]">
                              {dv.id}
                            </td>
                            <td className="py-2 px-3">{dv.fecha}</td>
                            <td className="py-2 px-3 font-mono">{dv.areteDetalle}</td>
                            <td className="py-2 px-3 text-right font-mono">{dv.cabezas}</td>
                            <td className="py-2 px-3 text-right font-mono">
                              {dv.pesoSalidaKg > 0 ? formatKg(dv.pesoSalidaKg) : '—'}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-semibold">
                              {formatCurrency(dv.ingresoNeto)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="border border-[#D4DFD7] rounded-md overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs tabular-nums">
                    <tbody className="divide-y divide-[#E8EFEA]">
                      <tr>
                        <td className="py-2.5 px-3 text-[#3C5145]">
                          Costo Total Puesto del Lote (compra + fletes)
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">
                          {formatCurrency(receipt.costoPuestoTotal)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 text-[#3C5145]">
                          Gastos y Sanidad vinculados al lote
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">
                          {formatCurrency(receipt.gastosLoteTotal)}
                        </td>
                      </tr>
                      {gdp && (
                        <tr>
                          <td className="py-2.5 px-3 text-[#3C5145]">
                            Rendimiento promedio registrado ({gdp.dias} días)
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono">
                            {gdp.gdpKgDia !== null
                              ? `${gdp.gdpKgDia.toFixed(2)} kg/cab/día (${gdp.gdpGramosDia} g/d)`
                              : '—'}
                          </td>
                        </tr>
                      )}
                      <tr className="bg-[#EDF7EF] font-bold text-[#1B4332]">
                        <td className="py-3 px-3">TOTAL INGRESO NETO DE VENTAS</td>
                        <td className="py-3 px-3 text-right font-mono text-base">
                          {formatCurrency(receipt.ingresoNeto)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 font-semibold text-[#1B4332]">
                          Utilidad Neta del Lote (Ingreso - Costo Puesto)
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono font-bold ${
                            utilidad >= 0 ? 'text-[#1B4332]' : 'text-red-700'
                          }`}
                        >
                          {formatCurrency(utilidad)}
                        </td>
                      </tr>
                      {receipt.gastosLoteTotal > 0 && (
                        <tr>
                          <td className="py-2.5 px-3 text-[#3C5145]">
                            Utilidad Neta tras descontar gastos y sanidad
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-mono font-bold ${
                              utilidad - receipt.gastosLoteTotal >= 0
                                ? 'text-[#1B4332]'
                                : 'text-red-700'
                            }`}
                          >
                            {formatCurrency(utilidad - receipt.gastosLoteTotal)}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            );
          })()}

          {receipt.kind === 'liquidacion_aumento' && (() => {
            const gdp =
              receipt.pesoVentaKg > 0 && receipt.pesoInicialKg > 0
                ? calcGdpInfo(
                    receipt.pesoInicialKg,
                    receipt.pesoVentaKg,
                    receipt.fechaIngreso,
                    receipt.fechaLiquidacion,
                    receipt.cabezas
                  )
                : null;
            return (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-[#FAFBF9] border border-[#D4DFD7] rounded-md p-4">
                  <div className="space-y-1.5">
                    <p>
                      <span className="text-[#52665A]">Socio al Aumento:</span>{' '}
                      <strong className="text-[#1B4332]">
                        {receipt.socioId} — {receipt.socioNombre}
                      </strong>
                    </p>
                    {receipt.socioContacto && (
                      <p>
                        <span className="text-[#52665A]">Contacto:</span>{' '}
                        <span>{receipt.socioContacto}</span>
                      </p>
                    )}
                    <p>
                      <span className="text-[#52665A]">Lote / Categoría:</span>{' '}
                      <strong className="font-mono">{receipt.loteId}</strong> ·{' '}
                      {receipt.categoria}
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <p>
                      <span className="text-[#52665A]">Descripción:</span>{' '}
                      <strong>{receipt.descripcionLote}</strong>
                    </p>
                    <p>
                      <span className="text-[#52665A]">Fecha ingreso:</span>{' '}
                      <span className="tabular-nums">{receipt.fechaIngreso}</span>
                    </p>
                    <p>
                      <span className="text-[#52665A]">Cabezas / Reparto:</span>{' '}
                      <strong className="font-mono">
                        {receipt.cabezas} cab. · {receipt.porcentajeSocio}% socio
                      </strong>
                    </p>
                  </div>
                </div>

                <div className="border border-[#D4DFD7] rounded-md overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs tabular-nums">
                    <thead>
                      <tr className="bg-[#EDF7EF] text-[#1B4332] border-b border-[#D4DFD7]">
                        <th className="py-2.5 px-3 font-semibold">
                          Concepto de Liquidación
                        </th>
                        <th className="py-2.5 px-3 font-semibold text-right">
                          Valor
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8EFEA]">
                      <tr>
                        <td className="py-2 px-3 text-[#3C5145]">Peso Inicial</td>
                        <td className="py-2 px-3 text-right font-mono">
                          {formatKg(receipt.pesoInicialKg)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 text-[#3C5145]">Peso de Venta</td>
                        <td className="py-2 px-3 text-right font-mono font-semibold">
                          {formatKg(receipt.pesoVentaKg)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 text-[#3C5145]">
                          Kilos Ganados Totales (Socio: {formatKg(receipt.kilosSocio)} ·
                          Finca: {formatKg(receipt.kilosFinca)})
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-semibold text-[#1B4332]">
                          {formatKg(receipt.kilosGanados)}
                        </td>
                      </tr>
                      {gdp && (
                        <tr>
                          <td className="py-2 px-3 text-[#3C5145]">
                            Rendimiento / GDP ({gdp.dias} días)
                          </td>
                          <td className="py-2 px-3 text-right font-mono">
                            {gdp.gdpKgDia !== null
                              ? `${gdp.gdpKgDia.toFixed(2)} kg/cab/día (${gdp.gdpGramosDia} g/d)`
                              : '—'}
                          </td>
                        </tr>
                      )}
                      <tr>
                        <td className="py-2 px-3 text-[#3C5145]">
                          Precio Venta / kg ({receipt.porcentajeSocio}% sobre{' '}
                          {formatKg(receipt.kilosSocio)})
                        </td>
                        <td className="py-2 px-3 text-right font-mono">
                          {formatCurrency(receipt.precioVentaKg)} / kg
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 text-[#3C5145]">
                          Valor Bruto del Socio
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-semibold">
                          {formatCurrency(receipt.valorBrutoSocio)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 text-[#3C5145]">
                          Deducciones aplicadas (Ref. gastos/sanidad:{' '}
                          {formatCurrency(receipt.gastosLote)})
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-red-700">
                          -{formatCurrency(receipt.deducciones)}
                        </td>
                      </tr>
                      <tr className="bg-[#EDF7EF] font-bold text-[#1B4332]">
                        <td className="py-2.5 px-3">NETO A PAGAR AL SOCIO</td>
                        <td className="py-2.5 px-3 text-right font-mono text-sm">
                          {formatCurrency(receipt.netoPagarSocio)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 text-[#3C5145]">Pagos realizados</td>
                        <td className="py-2 px-3 text-right font-mono">
                          {formatCurrency(receipt.pagosRealizados)}
                        </td>
                      </tr>
                      <tr className="font-bold">
                        <td className="py-2.5 px-3 text-[#1B4332]">
                          SALDO PENDIENTE
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono text-sm ${
                            receipt.saldoPendiente > 0
                              ? 'text-amber-700'
                              : 'text-[#1B4332]'
                          }`}
                        >
                          {formatCurrency(receipt.saldoPendiente)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </>
            );
          })()}

          {receipt.kind === 'venta_aumento' && (() => {
            const gdp =
              receipt.pesoSalidaKg > 0 && receipt.pesoIngresoBaseKg > 0
                ? calcGdpInfo(
                    receipt.pesoIngresoBaseKg,
                    receipt.pesoSalidaKg,
                    receipt.fechaIngreso,
                    receipt.fechaVenta,
                    receipt.cabezas
                  )
                : null;
            const saldoVenta = receipt.netoPagarSocio - receipt.pagoSocio;

            return (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-[#FAFBF9] border border-[#D4DFD7] rounded-md p-4">
                  <div className="space-y-1.5">
                    <p>
                      <span className="text-[#52665A]">Socio al Aumento:</span>{' '}
                      <strong className="text-[#1B4332]">
                        {receipt.socioId} — {receipt.socioNombre}
                      </strong>
                    </p>
                    {receipt.socioContacto && (
                      <p>
                        <span className="text-[#52665A]">Contacto:</span>{' '}
                        <span>{receipt.socioContacto}</span>
                      </p>
                    )}
                    <p>
                      <span className="text-[#52665A]">Lote / Categoría:</span>{' '}
                      <strong className="font-mono">{receipt.loteId}</strong> ·{' '}
                      {receipt.categoria}
                    </p>
                    <p>
                      <span className="text-[#52665A]">Fecha ingreso base:</span>{' '}
                      <span className="tabular-nums">{receipt.fechaIngreso}</span>
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <p>
                      <span className="text-[#52665A]">Comprador:</span>{' '}
                      <strong>{receipt.comprador || 'Sin especificar'}</strong>
                    </p>
                    <p>
                      <span className="text-[#52665A]">ID / Aretes vendidos:</span>{' '}
                      <strong className="font-mono text-[#1B4332]">
                        {receipt.areteDetalle}
                      </strong>
                    </p>
                    <p>
                      <span className="text-[#52665A]">Cabezas / Reparto:</span>{' '}
                      <strong className="font-mono">
                        {receipt.cabezas} cab. · {receipt.porcentajeSocio}% socio
                      </strong>
                    </p>
                  </div>
                </div>

                <div className="border border-[#D4DFD7] rounded-md overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs tabular-nums">
                    <thead>
                      <tr className="bg-[#EDF7EF] text-[#1B4332] border-b border-[#D4DFD7]">
                        <th className="py-2.5 px-3 font-semibold">
                          Concepto de Venta y Liquidación
                        </th>
                        <th className="py-2.5 px-3 font-semibold text-right">
                          Detalle / Valor
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8EFEA]">
                      <tr>
                        <td className="py-2 px-3 text-[#3C5145]">
                          Peso base de ingreso (ficha/lote)
                        </td>
                        <td className="py-2 px-3 text-right font-mono">
                          {formatKg(receipt.pesoIngresoBaseKg)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 text-[#3C5145]">
                          Peso de salida en báscula
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-semibold text-[#1B4332]">
                          {formatKg(receipt.pesoSalidaKg)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 text-[#3C5145]">
                          Kilos Ganados (Socio: {formatKg(receipt.kilosSocio)} ·
                          Finca: {formatKg(receipt.kilosFinca)})
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-semibold text-[#1B4332]">
                          {formatKg(receipt.kilosGanados)}
                        </td>
                      </tr>
                      {gdp && (
                        <tr>
                          <td className="py-2 px-3 text-[#3C5145]">
                            Estadía y GDP ({gdp.dias} días)
                          </td>
                          <td className="py-2 px-3 text-right font-mono">
                            {gdp.gdpKgDia !== null
                              ? `${gdp.gdpKgDia.toFixed(2)} kg/cab/d (${gdp.gdpGramosDia} g/d)`
                              : '—'}
                            {gdp.rendimientoPct !== null
                              ? ` · ${gdp.rendimientoPct >= 0 ? '+' : ''}${gdp.rendimientoPct.toFixed(1)}%`
                              : ''}
                          </td>
                        </tr>
                      )}
                      <tr>
                        <td className="py-2 px-3 text-[#3C5145]">
                          Precio Venta / kg · Valor total venta báscula
                        </td>
                        <td className="py-2 px-3 text-right font-mono">
                          {formatCurrency(receipt.precioVentaKg)} / kg ·{' '}
                          {formatCurrency(receipt.valorTotalVenta)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 text-[#3C5145]">
                          Valor Bruto del Socio ({receipt.porcentajeSocio}% sobre{' '}
                          {formatKg(receipt.kilosSocio)})
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-semibold">
                          {formatCurrency(receipt.valorBrutoSocio)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 text-[#3C5145]">
                          Deducciones aplicadas en esta venta
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-red-700">
                          -{formatCurrency(receipt.deducciones)}
                        </td>
                      </tr>
                      <tr className="bg-[#EDF7EF] font-bold text-[#1B4332]">
                        <td className="py-2.5 px-3">NETO A PAGAR AL SOCIO</td>
                        <td className="py-2.5 px-3 text-right font-mono text-sm">
                          {formatCurrency(receipt.netoPagarSocio)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 text-[#3C5145]">
                          Abono / Pago entregado en esta operación
                        </td>
                        <td className="py-2 px-3 text-right font-mono">
                          {formatCurrency(receipt.pagoSocio)}
                        </td>
                      </tr>
                      <tr className="font-bold">
                        <td className="py-2.5 px-3 text-[#1B4332]">
                          SALDO DE ESTA OPERACIÓN
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono text-sm ${
                            saldoVenta > 0 ? 'text-amber-700' : 'text-[#1B4332]'
                          }`}
                        >
                          {formatCurrency(saldoVenta)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </>
            );
          })()}

          {receipt.observaciones && (
            <div className="p-3 rounded bg-[#FAFBF9] border border-[#E4EBE6] text-xs text-[#3C5145]">
              <strong className="text-[#1B4332]">Observaciones:</strong>{' '}
              {receipt.observaciones}
            </div>
          )}

          {/* Firmas */}
          <div className="grid grid-cols-2 gap-8 pt-10 text-xs text-center text-[#52665A]">
            <div className="border-t border-[#94A89B] pt-2">
              <p className="font-semibold text-[#111C16]">
                Entrega / Propietario — Finca
              </p>
              <p className="text-[11px]">Firma y Cédula / NIT</p>
            </div>
            <div className="border-t border-[#94A89B] pt-2">
              <p className="font-semibold text-[#111C16]">
                {receipt.kind === 'liquidacion_aumento' ||
                receipt.kind === 'venta_aumento'
                  ? `Recibe Socio (${receipt.socioNombre})`
                  : `Comprador / Recibe (${receipt.comprador || '________________'})`}
              </p>
              <p className="text-[11px]">Firma y Cédula / NIT</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
