export interface Asesor {
  id: string;
  nombre: string;
}

export interface Headcount {
  cargo: "lider comercial" | "asesor integral";
  cantidad: number;
}

export interface ActividadAdministrativa {
  id: string;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  descripcion: string;
  cargos: ("lider comercial" | "asesor integral")[];
}

export interface DiaSinOperacion {
  id: string;
  fecha: string;
  novedad: string;
}

export interface Tienda {
  PV: string;
  TIENDA: string;
  CATEGORIA: string | null;
  apertura_lj: string;
  clausura_lj: string;
  apertura_vs: string;
  clausura_vs: string;
  apertura_df: string;
  clausura_df: string;
  headcount?: Headcount[];
  actividades?: ActividadAdministrativa[];
  dias_sin_operacion?: DiaSinOperacion[];
}

export interface Version {
  id: number;
  user_id: number;
  timestamp: string;
  data: string;
  description: string;
  user_name?: string;
}

// Definición de roles permitidos en el sistema
export type UserRole = "admin" | "jefe_comercial" | "lider";

// Interfaz que representa al usuario autenticado
export interface User {
  id: number;
  name: string;
  email: string;
  picture: string;
  role: UserRole;
  tienda_id?: string; // Lista de IDs de tiendas separada por comas (para Líderes)
  regional_id?: string; // ID de la regional asignada (para Jefes Comerciales)
}

// Estructura de la jerarquía organizacional (Regional -> Jefe Comercial -> Tienda)
export interface JerarquiaItem {
  PV: string; // ID de la tienda (Punto de Venta)
  "PUNTO DE VENTA": string; // Nombre de la tienda
  "JEFE COMERCIAL": string;
  "NOMBRE DIRECCION  REGIONAL": string;
}

// Estructura compleja que almacena todos los horarios de todas las tiendas y semanas
export interface HorariosSemana {
  [pv: string]: {
    horario_del_mes: {
      [semana: string]: {
        horario_semanal: {
          [asesor: string]: {
            [dia: string]: number[]; // Array de horas asignadas (ej: [9, 10, 11])
          };
        };
        fechas?: {
          [dia: string]: string;
        };
        actividades_detalladas?: {
          [asesor: string]: {
            [dia: string]: {
              [hora: string]: string;
            };
          };
        };
        horas_por_asesor?: {
          [asesor: string]: {
            total: number;
            ls: number;
            comp: number;
          };
        };
      };
    };
  };
}
