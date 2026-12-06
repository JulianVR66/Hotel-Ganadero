import { AnimalPropio, AppDataState } from '../types/cattle';

// Pesos individuales de los 20 animales del Lote-01 cuya suma exacta es 4.638 kg
const LOTE_01_WEIGHTS = [
  228, 234, 219, 241, 226, 238, 224, 245, 230, 222,
  236, 229, 243, 218, 235, 227, 239, 231, 242, 231,
];

const LOTE_01_ANIMALES: AnimalPropio[] = LOTE_01_WEIGHTS.map((peso, index) => ({
  id: `L01-${String(index + 1).padStart(2, '0')}`,
  loteId: 'Lote-01',
  integranteId: 'INT-01',
  fechaIngreso: '2026-11-21',
  raza: 'Cebú Comercial',
  sexo: 'Macho',
  pesoIngresoKg: peso,
  estado: 'En Hotel',
  observaciones: 'Ingreso inicial Lote-01 — Gerardo Arisa',
}));

export function createInitialDataState(): AppDataState {
  return {
    version: 'v8-pro',
    lastSavedAt: new Date().toISOString(),
    integrantes: [
      {
        id: 'INT-01',
        nombre: 'Nestor Andres Velasco Rugeles',
        tipoParentesco: 'Propio',
        notas: 'Propietario principal — Línea 1 independiente sin deudas de hotel.',
        creadoEn: '2026-11-21',
      },
    ],
    lotesPropios: [
      {
        id: 'Lote-01',
        integranteId: 'INT-01',
        fechaCompra: '2026-11-21',
        proveedor: 'Gerardo Arisa',
        categoria: 'Novillos Levante',
        raza: 'Cebú Comercial',
        cabezas: 20,
        pesoTotalKg: 4638,
        precioKg: 8500,
        fletePorCabeza: 105000,
        fleteComision: 2100000,
        costoTotalPuesto: 41523000,
        cabezasVendidas: 0,
        ingresoNetoVenta: 0,
        observaciones: 'Lote base con 20 animales inventariados individualmente.',
      },
      {
        id: 'Lote-02',
        integranteId: 'INT-01',
        fechaCompra: '2026-11-21',
        proveedor: 'Gerardo Arisa',
        categoria: 'Novillos Levante',
        raza: 'Cebú Comercial',
        cabezas: 15,
        pesoTotalKg: 2797,
        precioKg: 8500,
        fletePorCabeza: 140000,
        fleteComision: 2100000,
        costoTotalPuesto: 25874500,
        cabezasVendidas: 0,
        ingresoNetoVenta: 0,
        observaciones: 'Lote base Finanzas_Hotel_Ganadero_Pro_v8.',
      },
      {
        id: 'Lote-03',
        integranteId: 'INT-01',
        fechaCompra: '2026-11-21',
        proveedor: 'Gerardo Arisa',
        categoria: 'Novillos Levante',
        raza: 'Cebú Comercial',
        cabezas: 40,
        pesoTotalKg: 8000,
        precioKg: 8600,
        fletePorCabeza: 52500,
        fleteComision: 2100000,
        costoTotalPuesto: 70900000,
        cabezasVendidas: 0,
        ingresoNetoVenta: 0,
        observaciones: 'Lote base Finanzas_Hotel_Ganadero_Pro_v8.',
      },
    ],
    animalesPropios: LOTE_01_ANIMALES,
    ventasPropios: [],
    sociosAumento: [],
    lotesAumento: [],
    animalesAumento: [],
    ventasAumento: [],
    pesajes: [],
    sanidadGastos: [],
    tabOrders: {},
  };
}
