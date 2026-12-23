export const NACION_RP_NORMATIVAS_URL = "https://nacionroleplay.cl/normativas";

export interface SlashCommandItem {
  command: string;
  description: string;
  highlight?: boolean;
}

export interface KeybindItem {
  key: string;
  action: string;
  category: "General" | "Animaciones" | "Vehículos" | "Voz";
}

export const GAPCAM_COMMANDS: SlashCommandItem[] = [
  { command: "/gapcamsnap", description: "Tomar y enviar una fotografía a Discord.", highlight: true },
  { command: "/gapcamclip", description: "Grabar y subir un clip de video.", highlight: true },
  { command: "/gapcam", description: "Abrir el menú de cámaras." },
  { command: "/gapcamview", description: "Activar la cámara 360." },
  { command: "/gapcamhorizon", description: "Activar/desactivar el bloqueo del horizonte." },
  { command: "/gapcamvideos", description: "Consultar los videos guardados." },
  { command: "/gapcamunstuck", description: "Recuperar la cámara si queda bloqueada." },
];

export const GAPCAM_UNBIND_KEYS = [
  { key: "B", action: "Activar/desactivar cámara" },
  { key: "H", action: "Bloqueo del horizonte" },
  { key: "N", action: "Enviar fotografía a Discord" },
  { key: "M", action: "Grabar y subir un clip" },
];

export const KEYBINDS: KeybindItem[] = [
  { key: "F1", action: "Teléfono / Guía del servidor", category: "General" },
  { key: "F2", action: "Inventario", category: "General" },
  { key: "F3", action: "Menú de trabajos / Propiedades", category: "General" },
  { key: "F4", action: "Menú de animaciones", category: "Animaciones" },
  { key: "F5", action: "Menú rápido de propiedades", category: "General" },
  { key: "F6", action: "Menú de acciones de trabajo / Controles adicionales del vehículo", category: "Vehículos" },
  { key: "F7", action: "Facturas / Tablet", category: "General" },
  { key: "F9", action: "Bloquear o desbloquear vehículo", category: "Vehículos" },
  { key: "F10", action: "Marcador / Menú de banda", category: "General" },
  { key: "F11", action: "Cambiar distancia / rango de voz", category: "Voz" },
  { key: "Z", action: "Menú radial de interacciones", category: "General" },
  { key: "X", action: "Levantar las manos / Cancelar animación", category: "Animaciones" },
  { key: "B", action: "Cinturón de seguridad / Señalar", category: "Vehículos" },
  { key: "G", action: "Encender vehículo / Interacciones", category: "Vehículos" },
  { key: "J", action: "Control crucero", category: "Vehículos" },
  { key: "U", action: "Menú de despacho", category: "General" },
  { key: "M", action: "Sistema de teléfono", category: "General" },
  { key: "CAPS LOCK", action: "Animaciones favoritas", category: "Animaciones" },
  { key: "ALT IZQUIERDO", action: "Interactuar con objetivos / OX Target (ALT + Mouse)", category: "Animaciones" },
  { key: "CTRL IZQUIERDO", action: "Agacharse", category: "Animaciones" },
  { key: "T", action: "Abrir chat", category: "General" },
  { key: "0", action: "Cargar a otra persona", category: "General" },
  { key: "Botón lateral mouse", action: "Hablar por radio (si tienes una radio activa)", category: "Voz" },
];
