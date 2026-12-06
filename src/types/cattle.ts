export type BusinessTab =
  | 'propio'
  | 'aumento'
  | 'resumen'
  | 'instrucciones';

export type EstadoAnimal = 'En Hotel' | 'Vendido' | 'Baja';

export type SexoAnimal = 'Macho' | 'Hembra' | 'Mixto';

export const CATEGORIAS_GANADO = [
  'Novillos Levante',
  'Novillos Ceba',
  'Terneros (Machos Cría)',
  'Terneras (Hembras Cría)',
  'Novillas / Levante Hembras',
  'Vacas Paridas',
  'Vacas Horras',
  'Toros / Reproductores',
  'Lote Mixto',
] as const;

export const CATEGORIA_OTRA = 'Otra (escribir)';

export const RAZAS_GANADO = [
  'Cebú Comercial',
  'Varias Razas / Lote Mixto',
  'Brahman',
  'Brahman Rojo',
  'Nelore',
  'Gyr',
  'Guzerá',
  'F1 (Cebú x Taurino)',
  'Girolando',
  'Simmental',
  'Simbrah',
  'Brangus',
  'Braford',
  'Angus',
  'Aberdeen Angus',
  'Red Angus',
  'Charolais',
  'Limousin',
  'Hereford',
  'Santa Gertrudis',
  'Beefmaster',
  'Senepol',
  'Red Poll',
  'Wagyu',
  'Romosinuano',
  'Blanco Orejinegro (BON)',
  'Costeño con Cuernos',
  'Sanmartinero',
  'Hartón del Valle',
  'Lucerna',
  'Normando',
  'Holstein',
  'Jersey',
  'Pardo Suizo',
  'Criollo / Mestizo',
] as const;

export const RAZA_OTRA = 'Otra raza (escribir)';

export const SIN_LOTE_ID = 'SIN_LOTE';

export const RUBROS_GASTO_SANIDAD = [
  'Sanidad / Vacunas',
  'Desparasitación / Purga',
  'Baño / Control Ectoparásitos',
  'Sal Mineral / Suplementos',
  'Concentrado / Alimento',
  'Herrajes / Marcación / Heridas',
  'Flete / Transporte',
  'Mano de Obra / Vaquería',
  'Otros Gastos',
] as const;

export const RUBRO_OTRO = 'Otro rubro (escribir)';

export const TIPOS_SANIDAD_GASTO = RUBROS_GASTO_SANIDAD;

export const MEDIOS_PAGO_GASTO = [
  'Efectivo / Caja',
  'Transferencia / Banco',
  'Cuenta Propia Integrante',
  'Crédito / Proveedor',
  'Otro',
] as const;

export type TipoSanidadGasto = (typeof RUBROS_GASTO_SANIDAD)[number] | string;

export type LineaNegocio = 'propio' | 'aumento';

export type LineaGasto = LineaNegocio | 'general';

export interface Integrante {
  id: string; // INT-01, INT-02, ...
  nombre: string;
  tipoParentesco: string; // Ej: Propio, Familiar, Hijo/a, Hermano/a, etc.
  notas?: string;
  creadoEn: string;
}

export interface LotePropio {
  id: string; // Lote-01, Lote-02, ...
  integranteId: string;
  fechaCompra: string; // YYYY-MM-DD
  proveedor: string;
  categoria: string;
  raza?: string;
  cabezas: number;
  pesoTotalKg: number;
  precioKg: number;
  fletePorCabeza?: number;
  fleteComision: number;
  costoTotalPuesto: number;
  cabezasVendidas: number;
  ingresoNetoVenta: number;
  fechaVenta?: string;
  comprador?: string;
  observaciones?: string;
}

export interface AnimalIndividualBase {
  id: string;
  loteId: string;
  fechaIngreso: string;
  raza: string;
  sexo: SexoAnimal;
  pesoIngresoKg: number;
  estado: EstadoAnimal;
  observaciones?: string;
}

export interface AnimalPropio extends AnimalIndividualBase {
  integranteId: string;
}

export interface AnimalAumento extends AnimalIndividualBase {
  socioId: string;
}

export interface VentaParcialPropio {
  id: string; // VEN-01, VEN-02, ...
  fecha: string; // YYYY-MM-DD
  integranteId: string;
  loteId: string;
  animalIds: string[];
  areteDetalle: string;
  cabezas: number;
  pesoSalidaKg: number;
  precioVentaKg: number;
  ingresoNeto: number;
  comprador?: string;
  observaciones?: string;
}

export interface VentaPropioPayload {
  loteId: string;
  modoAcumulacion: 'sumar' | 'reemplazar';
  cabezasVendidas: number;
  pesoSalidaKg: number;
  precioVentaKg: number;
  ingresoNetoVenta: number;
  fechaVenta?: string;
  comprador?: string;
  observaciones?: string;
  selectedAnimalIds: string[];
  autoMarcarCantidad: boolean;
  crearFichaSiNoExiste: boolean;
}

export interface VentaParcialAumento {
  id: string; // VAUM-01, VAUM-02, ...
  fecha: string; // YYYY-MM-DD
  socioId: string;
  loteId: string;
  animalIds: string[];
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
  pagoSocio: number;
  comprador?: string;
  observaciones?: string;
}

export interface VentaAumentoPayload {
  loteId: string;
  modoAcumulacion: 'sumar' | 'reemplazar';
  cabezasVendidas: number;
  pesoSalidaKg: number;
  precioVentaKg: number;
  porcentajeSocio: number;
  valorTotalVenta: number;
  deducciones: number;
  pagoSocio: number;
  fechaVenta?: string;
  comprador?: string;
  observaciones?: string;
  selectedAnimalIds: string[];
  autoMarcarCantidad: boolean;
  crearFichaSiNoExiste: boolean;
}

export interface SocioAumento {
  id: string; // SOC-01, SOC-02, ...
  nombre: string;
  contacto?: string;
  porcentajeDefault: number; // Por defecto 50
  notas?: string;
  creadoEn: string;
}

export interface LoteAumento {
  id: string; // AUM-01, AUM-02, ...
  socioId: string;
  fechaIngreso: string;
  categoria: string;
  raza?: string;
  descripcionLote: string;
  cabezas: number;
  pesoInicialKg: number;
  fletePorCabeza?: number;
  fleteComision?: number;
  cabezasVendidas?: number;
  pesoBaseVendidoKg?: number;
  pesoVentaKg: number;
  precioVentaKg: number;
  valorBrutoSocioAcum?: number;
  porcentajeSocio: number; // Por defecto 50
  deducciones: number;
  pagosRealizados: number;
  fechaLiquidacion?: string;
  comprador?: string;
  observaciones?: string;
}

export interface PesajeRecord {
  id: string; // PES-01, PES-02, ...
  linea: LineaNegocio;
  loteId: string;
  animalId?: string; // Opcional si el pesaje es individual
  fecha: string; // YYYY-MM-DD
  cabezasPesadas: number;
  pesoTotalKg: number;
  observaciones?: string;
}

export interface SanidadGastoRecord {
  id: string; // SAN-01, SAN-02, ...
  linea: LineaGasto; // 'propio' | 'aumento' | 'general'
  ownerId?: string; // INT-xx o SOC-xx vinculado
  loteId: string; // ID del lote o SIN_LOTE ('Todo el lote / Sin lote específico')
  animalId?: string; // Arete opcional si aplica a un animal puntual
  fecha: string; // YYYY-MM-DD
  tipo: TipoSanidadGasto; // Rubro / Categoría del gasto
  productoDetalle: string;
  cabezasTratadas: number;
  proximaAplicacion?: string; // Fecha opcional de refuerzo sanitario
  costoTotal: number; // Valor / Monto ($)
  medioPago?: string; // Efectivo / Caja, Transferencia / Banco, etc.
  observaciones?: string;
}

export interface AppDataState {
  version: string;
  lastSavedAt: string;
  integrantes: Integrante[];
  lotesPropios: LotePropio[];
  animalesPropios: AnimalPropio[];
  ventasPropios: VentaParcialPropio[];
  sociosAumento: SocioAumento[];
  lotesAumento: LoteAumento[];
  animalesAumento: AnimalAumento[];
  ventasAumento: VentaParcialAumento[];
  pesajes: PesajeRecord[];
  sanidadGastos: SanidadGastoRecord[];
  tabOrders?: Record<string, string[]>;
}

export interface LocalBackupSnapshot {
  id: string;
  timestamp: string;
  motivo: string;
  data: AppDataState;
}

export interface DiskBackupItem {
  fileName: string;
  fullPath: string;
  sizeBytes: number;
  createdAt: string;
  tipo: 'automatico' | 'manual';
  motivo: string;
  counts: {
    integrantes: number;
    lotesPropios: number;
    animalesPropios: number;
    lotesAumento: number;
    animalesAumento?: number;
    ventasAumento?: number;
    pesajes: number;
    sanidadGastos: number;
  };
}

export interface LocalStoragePaths {
  dataFile: string;
  dataDir: string;
  backupsDir: string;
  maxAutoBackups: number;
}

export interface ResumenIntegranteRow {
  id: string;
  nombre: string;
  tipoParentesco: string;
  lotes: number;
  cabezasActivas: number;
  cabezasVendidas: number;
  kilosIngreso: number;
  costoPuesto: number;
  gastosSanidad: number;
  ingresoVenta: number;
  utilidadNeta: number;
}

export interface MetricasAumento {
  kilosGanados: number;
  kilosSocio: number;
  kilosFinca: number;
  valorBrutoSocio: number;
  deducciones: number;
  netoPagarSocio: number;
  pagosRealizados: number;
  saldoPendiente: number;
  tieneVenta: boolean;
}
