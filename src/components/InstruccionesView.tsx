import React from 'react';
import {
  FileSpreadsheet,
  Save,
  ShieldCheck,
  BookOpen,
} from 'lucide-react';

interface InstruccionesViewProps {
  onExportXlsx: () => void;
  onOpenBackupModal: () => void;
}

export const InstruccionesView: React.FC<InstruccionesViewProps> = ({
  onExportXlsx,
  onOpenBackupModal,
}) => {
  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white border border-[#D4DFD7] rounded-lg p-5">
        <div>
          <h1 className="text-xl font-bold text-[#1B4332]">
            4. Instrucciones de Operación y Excel
          </h1>
          <p className="text-sm text-[#3C5145] mt-1">
            Guía fija de reglas de negocio, fórmulas contables, refuerzos
            sanitarios, GDP, comprobantes PDF y compatibilidad con .xlsx y .csv.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenBackupModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md border border-[#1B4332] text-[#1B4332] hover:bg-[#D8F3DC] transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Gestionar Respaldos</span>
          </button>
          <button
            type="button"
            onClick={onExportXlsx}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#40916C] hover:bg-[#2D6A4F] text-white transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Descargar Plantilla .xlsx</span>
          </button>
        </div>
      </div>

      {/* Reglas estrictas de separación */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="bg-white border border-[#D4DFD7] rounded-lg p-5 space-y-3">
          <div className="flex items-center gap-2 text-[#1B4332]">
            <ShieldCheck className="w-5 h-5 text-[#40916C]" />
            <h2 className="text-base font-bold">
              1. Separación Estricta de Líneas de Negocio
            </h2>
          </div>

          <div className="space-y-3 text-sm text-[#2D4236] leading-relaxed">
            <div>
              <h3 className="font-semibold text-[#1B4332]">
                Línea 1 — Ganado Propio y de Familia
              </h3>
              <p className="text-xs text-[#3C5145] mt-1">
                Cada integrante obtiene un ID automático (<code>INT-01</code>,{' '}
                <code>INT-02</code>, etc.) y opera de forma 100% independiente. Esta
                línea <strong>nunca</strong> genera deuda al dueño, abonos de hotel ni
                reparto de kilos. El Costo Total Puesto se calcula como{' '}
                <code>(Peso Total kg × Precio/kg) + Flete/Comisión</code>, y la
                Utilidad Neta es <code>Ingreso Neto de Venta - Costo Puesto</code>{' '}
                cuando se registra venta.
              </p>
            </div>

            <div className="border-t border-[#E4EBE6] pt-3">
              <h3 className="font-semibold text-[#1B4332]">
                Línea 2 — Ganado al Aumento (Sociedad 50%)
              </h3>
              <p className="text-xs text-[#3C5145] mt-1">
                Cada socio obtiene un ID automático (<code>SOC-01</code>,{' '}
                <code>SOC-02</code>, etc.). Cuando se registra{' '}
                <code>Peso Venta &gt; 0</code>, los Kilos Ganados equivalen a{' '}
                <code>Peso Venta - Peso Inicial</code>. Por defecto se reparte el 50%
                para el socio y 50% para la finca, calculando Valor Bruto del Socio,
                Deducciones, Neto a Pagar, Pagos Realizados y Saldo Pendiente.
              </p>
            </div>

            <div className="border-t border-[#E4EBE6] pt-3">
              <h3 className="font-semibold text-[#1B4332]">
                Línea 3 — Resumen Independiente y Control Sanitario Interno
              </h3>
              <p className="text-xs text-[#3C5145] mt-1">
                <strong>Resumen Independiente</strong> consolida Ganado Propio /
                Familia mostrando también sus gastos vinculados sin cargos de hotel.{' '}
                <strong>Sanidad y Gastos</strong> se gestiona directamente dentro de
                Línea 1 y Línea 2 (con alertas visuales de refuerzos pendientes),
                junto con la ganancia diaria de peso (GDP) y comprobantes imprimibles en PDF.
              </p>
            </div>
          </div>
        </section>

        <section className="bg-white border border-[#D4DFD7] rounded-lg p-5 space-y-3">
          <div className="flex items-center gap-2 text-[#1B4332]">
            <BookOpen className="w-5 h-5 text-[#40916C]" />
            <h2 className="text-base font-bold">
              2. Guardado Local en el PC y Respaldos Automáticos
            </h2>
          </div>

          <div className="space-y-3 text-xs text-[#3C5145] leading-relaxed">
            <p>
              <strong>Guardado persistente en el equipo:</strong> Toda la información
              (integrantes, lotes, animales, socios, liquidaciones, pesajes, sanidad y
              gastos) se guarda automáticamente en el archivo local{' '}
              <code>datos_ganaderia/hotel_ganadero_datos.json</code> dentro de la
              carpeta de la aplicación y se replica en el navegador (IndexedDB /
              localStorage), sin depender de internet ni de servidores externos.
            </p>
            <p>
              <strong>Carpeta dedicada de respaldos:</strong> En{' '}
              <code>respaldos_ganaderia/</code> se generan copias automáticas con fecha
              y hora (<code>respaldo_YYYY-MM-DD_HH-MM-SS_*.json</code>) al iniciar, al
              crear/editar/liquidar/eliminar registros, al exportar o importar Excel y
              al cerrar la aplicación, conservando los últimos 30 respaldos automáticos
              más tus copias manuales.
            </p>
            <p>
              <strong>Botones siempre visibles:</strong> Usa{' '}
              <strong>Respaldar ahora</strong> en la barra superior para crear un
              archivo manual inmediato, o haz clic en el indicador de{' '}
              <strong>Local PC</strong> para abrir la carpeta de respaldos, descargar
              copias locales (.json / .xlsx) o restaurar una versión anterior.
            </p>
            <p>
              <strong>Datos base precargados (Finanzas_Hotel_Ganadero_Pro_v8):</strong>{' '}
              Incluye a <code>INT-01</code> (Nestor Andres Velasco Rugeles) con{' '}
              <code>Lote-01</code> (20 cab., 4.638 kg, $41.523.000 + sus 20 animales),{' '}
              <code>Lote-02</code> (15 cab., 2.797 kg, $25.874.500) y{' '}
              <code>Lote-03</code> (40 cab., 8.000 kg, $70.900.000).
            </p>
          </div>
        </section>
      </div>

      {/* Compatibilidad Excel */}
      <section className="bg-white border border-[#D4DFD7] rounded-lg p-5 space-y-4">
        <h2 className="text-base font-bold text-[#1B4332]">
          3. Compatibilidad con Excel (.xlsx y .csv)
        </h2>
        <p className="text-xs text-[#3C5145] leading-relaxed">
          Al hacer clic en <strong>Exportar (.xlsx / .csv)</strong> en la barra
          superior, puedes descargar el libro completo de Excel (8 hojas), una
          tabla individual en <code>.xlsx</code> o <code>.csv</code>, todas las
          tablas en <code>.csv</code> o el paquete completo <strong>Todo (.zip)</strong>{' '}
          con todos los archivos de la aplicación listos para abrir o importar en
          Excel, eligiendo la carpeta en Windows. Si editas cualquier{' '}
          <code>.xlsx</code> o <code>.csv</code> y lo vuelves a subir con{' '}
          <strong>Cargar .xlsx</strong>, la aplicación valida los datos y crea
          automáticamente un respaldo local previo antes de aplicar los cambios.
        </p>

        <div className="overflow-x-auto border border-[#E4EBE6] rounded-md">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#EDF7EF] text-[#1B4332] border-b border-[#D4DFD7]">
                <th className="py-2.5 px-3 font-semibold">Hoja de Excel</th>
                <th className="py-2.5 px-3 font-semibold">Contenido</th>
                <th className="py-2.5 px-3 font-semibold">Columnas Clave</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EFEA] text-[#2D4236]">
              <tr>
                <td className="py-2.5 px-3 font-mono font-semibold">
                  Ganado Propio Familia
                </td>
                <td className="py-2.5 px-3">Integrantes y lotes propios/familiares</td>
                <td className="py-2.5 px-3">
                  ID Integrante, Nombre Integrante, Tipo/Parentesco, ID Lote, Fecha
                  Compra, Proveedor, Categoría, Cabezas, Peso Total (kg), Precio/kg,
                  Flete/Comisión, Costo Total Puesto, Cabezas Vendidas, Ingreso Neto
                  Venta
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-3 font-mono font-semibold">
                  Animales Propios
                </td>
                <td className="py-2.5 px-3">Inventario individual por arete</td>
                <td className="py-2.5 px-3">
                  ID / Arete, Lote, ID Integrante, Fecha Ingreso, Raza, Sexo (Macho /
                  Hembra / Mixto), Peso Ingreso (kg), Estado (En Hotel / Vendido /
                  Baja), Observaciones
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-3 font-mono font-semibold">
                  Ganado al Aumento 50%
                </td>
                <td className="py-2.5 px-3">Socios y liquidaciones al aumento</td>
                <td className="py-2.5 px-3">
                  ID Socio, Nombre Socio, ID Lote, Fecha Ingreso, Categoría, Cabezas,
                  Peso Inicial (kg), Peso Venta (kg), Precio Venta/kg, % Socio,
                  Deducciones, Pagos Realizados
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-3 font-mono font-semibold">
                  Resumen Independiente
                </td>
                <td className="py-2.5 px-3">Consolidado de consulta e impresión</td>
                <td className="py-2.5 px-3">
                  ID, Nombre, Tipo/Parentesco, Lotes, Cabezas Activas, Cabezas
                  Vendidas, Kilos de Ingreso, Costo Puesto, Gastos / Sanidad, Ingreso
                  por Venta, Utilidad Neta
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-3 font-mono font-semibold">Pesajes</td>
                <td className="py-2.5 px-3">
                  Control de pesajes por lote o arete (Línea 1 y Línea 2)
                </td>
                <td className="py-2.5 px-3">
                  Linea, ID Pesaje, Lote, Arete / Animal, Integrante / Socio, Fecha,
                  Cabezas, Peso Registrado (kg), Peso Base (kg), Kilos Ganados Acum.
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-3 font-mono font-semibold">
                  Gastos_Sanidad
                </td>
                <td className="py-2.5 px-3">
                  Vacunas, purgas, baños, sal, alimento, fletes y gastos operativos
                </td>
                <td className="py-2.5 px-3">
                  ID Registro, Fecha, Linea, ID Integrante / Socio, Integrante / Socio,
                  Lote, Animal / Arete, Rubro / Categoria, Producto / Detalle, Cabezas,
                  Proxima Aplicacion, Valor / Monto, Medio de Pago, Observaciones
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-3 font-mono font-semibold">
                  Ventas_Detalle
                </td>
                <td className="py-2.5 px-3">
                  Historial detallado de ventas parciales por arete y lote (Línea 1)
                </td>
                <td className="py-2.5 px-3">
                  ID Venta, Fecha, ID Integrante, Integrante, Lote, Arete / Detalle,
                  Cabezas, Peso Salida (kg), Precio/kg Venta, Ingreso Neto, Comprador
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-3 font-mono font-semibold">Instrucciones</td>
                <td className="py-2.5 px-3">Reglas y fórmulas de referencia</td>
                <td className="py-2.5 px-3">Sección, Regla, Fórmula</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
