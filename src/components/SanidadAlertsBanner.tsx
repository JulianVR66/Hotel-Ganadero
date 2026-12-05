import React, { useMemo } from 'react';
import { BellRing, CalendarClock, CheckCircle2, Edit3, Plus } from 'lucide-react';
import { LineaNegocio, SIN_LOTE_ID, SanidadGastoRecord } from '../types/cattle';
import { getRefuerzoAlertInfo, getTodayIsoDate } from '../utils/format';

interface SanidadAlertsBannerProps {
  linea: LineaNegocio;
  sanidadGastos: SanidadGastoRecord[];
  lotNameMap: Map<string, string>;
  compact?: boolean;
  onGoToSanidad?: () => void;
  onRegisterRefuerzo?: (sourceRecord: SanidadGastoRecord) => void;
  onEditRecord?: (record: SanidadGastoRecord) => void;
}

export const SanidadAlertsBanner: React.FC<SanidadAlertsBannerProps> = ({
  linea,
  sanidadGastos,
  lotNameMap,
  compact = false,
  onGoToSanidad,
  onRegisterRefuerzo,
  onEditRecord,
}) => {
  const alerts = useMemo(() => {
    const today = getTodayIsoDate();
    return sanidadGastos
      .filter((r) => r.linea === linea && Boolean(r.proximaAplicacion?.trim()))
      .map((r) => {
        const info = getRefuerzoAlertInfo(r.proximaAplicacion, today);
        return info ? { record: r, info } : null;
      })
      .filter(
        (
          item
        ): item is {
          record: SanidadGastoRecord;
          info: NonNullable<ReturnType<typeof getRefuerzoAlertInfo>>;
        } => item !== null && item.info.isPendingAlert
      )
      .sort((a, b) => a.info.daysDiff - b.info.daysDiff);
  }, [sanidadGastos, linea]);

  if (alerts.length === 0) return null;

  const vencidosCount = alerts.filter((a) => a.info.status === 'vencido').length;
  const hoyCount = alerts.filter((a) => a.info.status === 'hoy').length;
  const proximosCount = alerts.filter((a) => a.info.status === 'proximo').length;

  const hasUrgent = vencidosCount > 0 || hoyCount > 0;
  const visibleAlerts = compact ? alerts.slice(0, 3) : alerts;

  return (
    <div
      role="region"
      aria-label="Alertas de refuerzos sanitarios"
      className={`rounded-lg border p-4 space-y-3 ${
        hasUrgent
          ? 'bg-red-50/70 border-red-200'
          : 'bg-amber-50/70 border-amber-200'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div
            className={`p-2 rounded-md ${
              hasUrgent
                ? 'bg-red-100 text-red-700'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            <BellRing className="w-4 h-4" />
          </div>
          <div>
            <h3
              className={`text-xs font-bold ${
                hasUrgent ? 'text-red-900' : 'text-amber-900'
              }`}
            >
              Alertas de Refuerzos Sanitarios Pendientes ({alerts.length})
            </h3>
            <p
              className={`text-[11px] mt-0.5 ${
                hasUrgent ? 'text-red-800' : 'text-amber-800'
              }`}
            >
              {vencidosCount > 0 && `${vencidosCount} vencido(s) · `}
              {hoyCount > 0 && `${hoyCount} para aplicar hoy · `}
              {proximosCount > 0 && `${proximosCount} próximo(s) en los siguientes 15 días`}
            </p>
          </div>
        </div>

        {compact && onGoToSanidad && (
          <button
            type="button"
            onClick={onGoToSanidad}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
              hasUrgent
                ? 'bg-red-700 hover:bg-red-800 text-white'
                : 'bg-amber-700 hover:bg-amber-800 text-white'
            }`}
          >
            <CalendarClock className="w-3.5 h-3.5" />
            <span>Gestionar en Sanidad y Gastos</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {visibleAlerts.map(({ record, info }) => {
          const isOverdue = info.status === 'vencido';
          const isToday = info.status === 'hoy';
          const loteLabel =
            record.loteId === SIN_LOTE_ID ? 'Sin lote' : record.loteId;
          const ownerLabel = lotNameMap.get(record.loteId) ?? '';

          return (
            <div
              key={record.id}
              className={`bg-white rounded-md border p-3 flex flex-col justify-between gap-2 text-xs ${
                isOverdue
                  ? 'border-red-300'
                  : isToday
                  ? 'border-amber-400'
                  : 'border-amber-200'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-[#1B4332]">
                    {loteLabel}
                    {record.animalId ? ` · ${record.animalId}` : ''}
                  </span>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-bold rounded-full whitespace-nowrap ${
                      isOverdue
                        ? 'bg-red-100 text-red-800'
                        : isToday
                        ? 'bg-amber-200 text-amber-900'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {info.badgeText}
                  </span>
                </div>

                <p className="font-semibold text-[#111C16] truncate">
                  {record.productoDetalle}
                </p>

                <p className="text-[11px] text-[#52665A] tabular-nums">
                  {record.tipo}
                  {ownerLabel ? ` · ${ownerLabel}` : ''} · Refuerzo:{' '}
                  <strong className="text-[#111C16]">
                    {record.proximaAplicacion}
                  </strong>
                </p>
              </div>

              {!compact && (onRegisterRefuerzo || onEditRecord) && (
                <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-[#EAEFEA]">
                  {onEditRecord && (
                    <button
                      type="button"
                      onClick={() => onEditRecord(record)}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-[#CBD7CE] text-[#3C5145] hover:bg-[#F4F7F5] cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Reprogramar</span>
                    </button>
                  )}
                  {onRegisterRefuerzo && (
                    <button
                      type="button"
                      onClick={() => onRegisterRefuerzo(record)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded bg-[#40916C] hover:bg-[#2D6A4F] text-white cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Aplicar hoy</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {compact && alerts.length > 3 && (
        <div className="flex items-center gap-1.5 text-[11px] text-[#52665A]">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#40916C]" />
          <span>
            Hay {alerts.length - 3} alerta(s) adicional(es) en la pestaña Sanidad y
            Gastos.
          </span>
        </div>
      )}
    </div>
  );
};
