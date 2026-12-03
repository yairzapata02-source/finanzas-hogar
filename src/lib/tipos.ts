// Filas tal como están en Supabase (montos como number: COP con hasta 2 decimales).

export interface Base {
  id: string
  creado_en?: string
  actualizado_en?: string
  creado_por?: string | null
  eliminado_en?: string | null
}

export type TipoBilletera = 'banco' | 'efectivo' | 'ahorro' | 'tarjeta_credito' | 'por_cobrar'

export interface Billetera extends Base {
  appsheet_id?: number | null
  nombre: string
  tipo: TipoBilletera
  saldo_inicial: number
  imagen?: string | null
  activa: boolean
  orden: number
}

export interface Categoria extends Base {
  appsheet_id?: number | null
  nombre: string
  presupuesto_mensual?: number | null // se fija en la categoría principal
  imagen?: string | null
  orden: number
  padre_id?: string | null // subcategoría de…
}

export interface Tienda extends Base {
  appsheet_id?: number | null
  nombre: string
  imagen?: string | null
}

export type Unidad = 'und' | 'kg' | 'lb' | 'l'

export type GrupoAlimento =
  | 'cereales_tuberculos' | 'frutas' | 'verduras' | 'lacteos' | 'carnes_huevos' | 'leguminosas'
  | 'grasas' | 'azucares_dulces' | 'snacks_salados' | 'bebidas' | 'condimentos_salsas' | 'comidas_preparadas'

export interface Producto extends Base {
  codigo_barras?: string | null
  codigo_anterior?: string | null
  nombre: string
  categoria_id: string // subcategoría (o principal sin hijas)
  unidad: Unidad
  imagen?: string | null
  activo: boolean
  grupo_alimento?: GrupoAlimento | null
  procesamiento?: 1 | 2 | 3 | 4 | null // escala NOVA
  contenido?: number | null // por unidad de compra
  unidad_contenido?: 'g' | 'ml' | 'und' | null
  marca?: string | null
}

export interface Compra extends Base {
  fecha: string
  tienda_id: string
  billetera_id: string
  total_factura?: number | null
  foto_recibo?: string | null
  nota?: string | null
  programado_id?: string | null
  programado_periodo?: string | null // AAAA-MM de la cuota que paga
}

/** Gasto que se repite cada cierto número de meses (arriendo, SOAT…). */
export interface Programado extends Base {
  tipo?: 'gasto' | 'ahorro' // ahorro: al marcarlo se registra una transferencia billetera_id → destino_id
  nombre: string
  producto_id?: string | null // solo gasto
  tienda_id?: string | null // solo gasto
  billetera_id?: string | null
  destino_id?: string | null // solo ahorro
  monto?: number | null // vacío = variable
  cada_meses: number
  mes_inicio: string // AAAA-MM-DD
  dia: number
  activo: boolean
  nota?: string | null
}

export interface Gasto extends Base {
  appsheet_id?: number | null
  compra_id: string
  producto_id: string
  cantidad: number
  precio_unitario: number
  orden?: number | null
  total?: number // calculado en la BD; en local se recalcula
  nota?: string | null
}

export type FuenteIngreso = 'salario' | 'reembolso' | 'venta' | 'ajuste' | 'otro'

export interface Ingreso extends Base {
  appsheet_id?: number | null
  fecha: string
  billetera_id: string
  monto: number
  fuente: FuenteIngreso
  nota?: string | null
}

export interface Transferencia extends Base {
  appsheet_id?: number | null
  fecha: string
  origen_id: string
  destino_id: string
  monto: number
  nota?: string | null
  programado_id?: string | null
  programado_periodo?: string | null // AAAA-MM de la cuota que paga
}

export interface Cobro extends Base {
  appsheet_id?: number | null
  fecha: string
  billetera_id: string
  producto_id?: string | null
  gasto_id?: string | null
  monto: number
  nota?: string | null
}

export interface ItemLista extends Base {
  producto_id: string
  cantidad: number
  comprado: boolean
  compra_id?: string | null
}

export interface Receta extends Base {
  appsheet_id?: number | null
  nombre: string
  tipo?: string | null
  instrucciones?: string | null
  imagen?: string | null
  porciones?: number | null
  tiempo_min?: number | null
  dificultad?: 'facil' | 'media' | 'dificil' | null
  favorita: boolean
}

export interface RecetaIngrediente extends Base {
  receta_id: string
  producto_id?: string | null
  nombre_libre?: string | null
  cantidad?: string | null         // texto para mostrar
  cantidad_compra?: number | null  // en la unidad de compra del producto, para el costo
  orden: number
  nota?: string | null
}

export interface RecetaPaso extends Base {
  receta_id: string
  orden: number
  texto: string
  temporizador_seg?: number | null
}

export interface Preparacion extends Base {
  receta_id: string
  fecha: string
  nota?: string | null
  calificacion?: number | null
  foto?: string | null
}

export interface Tablas {
  billeteras: Billetera
  categorias: Categoria
  tiendas: Tienda
  productos: Producto
  compras: Compra
  gastos: Gasto
  ingresos: Ingreso
  transferencias: Transferencia
  cobros: Cobro
  lista_mercado: ItemLista
  recetas: Receta
  receta_ingredientes: RecetaIngrediente
  receta_pasos: RecetaPaso
  preparaciones: Preparacion
  programados: Programado
}

export type NombreTabla = keyof Tablas

export const TABLAS: NombreTabla[] = [
  'billeteras', 'categorias', 'tiendas', 'productos', 'compras', 'gastos',
  'ingresos', 'transferencias', 'cobros', 'lista_mercado',
  'recetas', 'receta_ingredientes', 'receta_pasos', 'preparaciones', 'programados',
]

// Columnas que maneja el servidor: no se envían al guardar
export const SOLO_SERVIDOR = ['total', 'creado_en', 'actualizado_en', 'creado_por'] as const
