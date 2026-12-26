export type CaliberTier = "Bajo" | "Medio" | "Alto";

export const CALIBER_TIERS: {
  value: CaliberTier;
  label: string;
  hint: string;
  rank: number;
}[] = [
  { value: "Bajo", label: "Bajo", hint: "Pistolas", rank: 1 },
  { value: "Medio", label: "Medio", hint: "Con bolso", rank: 2 },
  { value: "Alto", label: "Alto", hint: "Zona Norte · con bolso", rank: 3 },
];

export function caliberRank(caliber: string): number {
  const lower = caliber.trim().toLowerCase();
  if (lower.startsWith("alto")) return 3;
  if (lower.startsWith("medio")) return 2;
  if (lower.startsWith("bajo")) return 1;
  return 0;
}

export interface EstablishedRobberyRule {
  name: string;
  minRobbers: number;
  maxRobbers: number;
  minPolice: number;
  maxCaliber: string;
  defaultCaliber: CaliberTier;
  maxCaliberRank: number;
  requiresBag: boolean;
  maxHostages: number;
  hostagesLabel: string;
  helmetRule: string;
  reinforcementsAfter25m: string;
  canLootDownedPolice: boolean;
}

export interface OtherIllegalRoleRule {
  name: string;
  sectionRef: string;
  keyRequirements: string;
  maxCaliber: string;
  defaultCaliber: CaliberTier;
  clothingHelmet: string;
}

export const CALIBER_OPTIONS: CaliberTier[] = ["Bajo", "Medio", "Alto"];

export const GENERAL_ROBBERY_NOTICE =
  "En todos los robos establecidos aplica: solo ODs reconocidas, ropa oficial de tu OD obligatoria, /133 previo especificando calibre, +1 policial, espera máx. 10 min y duración máx. 25 min (después entran refuerzos policiales). Bolso obligatorio si portan medio o alto calibre.";

export const ESTABLISHED_ROBBERIES: EstablishedRobberyRule[] = [
  {
    name: "Banco Central",
    minRobbers: 8,
    maxRobbers: 12,
    minPolice: 9,
    maxCaliber: "Medio (con bolso)",
    defaultCaliber: "Medio",
    maxCaliberRank: 2,
    requiresBag: true,
    maxHostages: 3,
    hostagesLabel: "3",
    helmetRule: "Solo si se negocia",
    reinforcementsAfter25m: "+5",
    canLootDownedPolice: true,
  },
  {
    name: "Banco Paleto",
    minRobbers: 8,
    maxRobbers: 12,
    minPolice: 9,
    maxCaliber: "Alto (Zona Norte, con bolso)",
    defaultCaliber: "Alto",
    maxCaliberRank: 3,
    requiresBag: true,
    maxHostages: 2,
    hostagesLabel: "2",
    helmetRule: "Sí (Zona Norte)",
    reinforcementsAfter25m: "+5",
    canLootDownedPolice: true,
  },
  {
    name: "Bobcat",
    minRobbers: 8,
    maxRobbers: 12,
    minPolice: 9,
    maxCaliber: "Medio (con bolso)",
    defaultCaliber: "Medio",
    maxCaliberRank: 2,
    requiresBag: true,
    maxHostages: 0,
    hostagesLabel: "No (0)",
    helmetRule: "No (Ciudad, sin rehén)",
    reinforcementsAfter25m: "+5",
    canLootDownedPolice: true,
  },
  {
    name: "Casino",
    minRobbers: 8,
    maxRobbers: 12,
    minPolice: 9,
    maxCaliber: "Medio (con bolso)",
    defaultCaliber: "Medio",
    maxCaliberRank: 2,
    requiresBag: true,
    maxHostages: 0,
    hostagesLabel: "No (0)*",
    helmetRule: "No (Ciudad, sin rehén)",
    reinforcementsAfter25m: "+5",
    canLootDownedPolice: true,
  },
  {
    name: "Containers",
    minRobbers: 6,
    maxRobbers: 8,
    minPolice: 7,
    maxCaliber: "Medio (Ciudad) / Alto (Norte) (con bolso)",
    defaultCaliber: "Medio",
    maxCaliberRank: 3,
    requiresBag: true,
    maxHostages: 0,
    hostagesLabel: "No (0)",
    helmetRule: "No (Ciudad) / Sí (Norte)",
    reinforcementsAfter25m: "+5",
    canLootDownedPolice: true,
  },
  {
    name: "Joyería",
    minRobbers: 6,
    maxRobbers: 8,
    minPolice: 7,
    maxCaliber: "Medio (con bolso)",
    defaultCaliber: "Medio",
    maxCaliberRank: 2,
    requiresBag: true,
    maxHostages: 1,
    hostagesLabel: "1",
    helmetRule: "Solo si se negocia",
    reinforcementsAfter25m: "+3",
    canLootDownedPolice: true,
  },
  {
    name: "Banco Estado (Fleeca)",
    minRobbers: 2,
    maxRobbers: 4,
    minPolice: 4,
    maxCaliber: "Medio (con bolso)",
    defaultCaliber: "Medio",
    maxCaliberRank: 2,
    requiresBag: true,
    maxHostages: 1,
    hostagesLabel: "1",
    helmetRule: "Solo si se negocia",
    reinforcementsAfter25m: "+3",
    canLootDownedPolice: true,
  },
  {
    name: "Camión Blindado",
    minRobbers: 4,
    maxRobbers: 6,
    minPolice: 5,
    maxCaliber: "Medio (con bolso)",
    defaultCaliber: "Medio",
    maxCaliberRank: 2,
    requiresBag: true,
    maxHostages: 0,
    hostagesLabel: "No (0)*",
    helmetRule: "No (Ciudad) / Sí (Norte)",
    reinforcementsAfter25m: "+3",
    canLootDownedPolice: false,
  },
  {
    name: "Tiendas (24/7)",
    minRobbers: 1,
    maxRobbers: 3,
    minPolice: 3,
    maxCaliber: "Bajo (pistolas)",
    defaultCaliber: "Bajo",
    maxCaliberRank: 1,
    requiresBag: false,
    maxHostages: 1,
    hostagesLabel: "1",
    helmetRule: "Solo si se negocia (o Norte)",
    reinforcementsAfter25m: "+2",
    canLootDownedPolice: false,
  },
  {
    name: "Robo a Casa",
    minRobbers: 1,
    maxRobbers: 4,
    minPolice: 2,
    maxCaliber: "Bajo (pistolas)",
    defaultCaliber: "Bajo",
    maxCaliberRank: 1,
    requiresBag: false,
    maxHostages: 1,
    hostagesLabel: "1",
    helmetRule: "Solo si se negocia (o Norte)",
    reinforcementsAfter25m: "+2",
    canLootDownedPolice: false,
  },
  {
    name: "Cajero",
    minRobbers: 1,
    maxRobbers: 2,
    minPolice: 4,
    maxCaliber: "Bajo (pistolas)",
    defaultCaliber: "Bajo",
    maxCaliberRank: 1,
    requiresBag: false,
    maxHostages: 0,
    hostagesLabel: "No (0)*",
    helmetRule: "No (Ciudad) / Sí (Norte)",
    reinforcementsAfter25m: "+2",
    canLootDownedPolice: false,
  },
  {
    name: "Robo a Vehículo",
    minRobbers: 1,
    maxRobbers: 2,
    minPolice: 4,
    maxCaliber: "Bajo (pistolas)",
    defaultCaliber: "Bajo",
    maxCaliberRank: 1,
    requiresBag: false,
    maxHostages: 0,
    hostagesLabel: "No (0)*",
    helmetRule: "No (Ciudad) / Sí (Norte)",
    reinforcementsAfter25m: "+2",
    canLootDownedPolice: false,
  },
];

export const OTHER_ILLEGAL_ROLES: OtherIllegalRoleRule[] = [
  {
    name: "Desguace",
    sectionRef: "Bitácora AOD",
    keyRequirements: "Registro interno AOD en canal Desguace (1572216669231775775).",
    maxCaliber: "Bajo (Ciudad) / Alto (Norte)",
    defaultCaliber: "Bajo",
    clothingHelmet: "Ropa OD obligatoria.",
  },
  {
    name: "ZR",
    sectionRef: "Bitácora AOD",
    keyRequirements: "Procedimiento en Zona Roja; registro automático en canal ZR AOD.",
    maxCaliber: "Según normativa de zona + bolso si medio/alto",
    defaultCaliber: "Medio",
    clothingHelmet: "Ropa OD obligatoria.",
  },
  {
    name: "Licorería",
    sectionRef: "Bitácora AOD",
    keyRequirements: "Robo a Licorería; registro automático en canal Licorería AOD.",
    maxCaliber: "Bajo (pistolas)",
    defaultCaliber: "Bajo",
    clothingHelmet: "Ropa OD obligatoria.",
  },
  {
    name: "Ammu-Nation",
    sectionRef: "Bitácora AOD",
    keyRequirements: "Robo a Ammu-Nation; registro automático en canal Ammu-Nation AOD.",
    maxCaliber: "Medio (con bolso)",
    defaultCaliber: "Medio",
    clothingHelmet: "Ropa OD obligatoria.",
  },
  {
    name: "Yate",
    sectionRef: "Bitácora AOD",
    keyRequirements: "Procedimiento a Yate; registro automático en canal Yate AOD.",
    maxCaliber: "Medio / Alto (con bolso)",
    defaultCaliber: "Medio",
    clothingHelmet: "Ropa OD obligatoria.",
  },
  {
    name: "Pollería",
    sectionRef: "Bitácora AOD",
    keyRequirements: "Procedimiento a Pollería; registro automático en canal Pollería AOD.",
    maxCaliber: "Medio (con bolso)",
    defaultCaliber: "Medio",
    clothingHelmet: "Ropa OD obligatoria.",
  },
  {
    name: "Lifeinvader",
    sectionRef: "Bitácora AOD",
    keyRequirements: "Procedimiento a Lifeinvader; registro automático en canal Lifeinvader AOD.",
    maxCaliber: "Medio (con bolso)",
    defaultCaliber: "Medio",
    clothingHelmet: "Ropa OD obligatoria.",
  },
  {
    name: "Secuestro PD",
    sectionRef: "#sec-25",
    keyRequirements:
      "Mín. 8 policías activos. Propósito IC válido + aviso previo mín. 5 s + entorno. Registro automático en canal Secuestro PD AOD.",
    maxCaliber: "Bajo (Ciudad) / Alto (Norte)",
    defaultCaliber: "Medio",
    clothingHelmet: "Ropa OD obligatoria. Casco solo en Norte.",
  },
  {
    name: "Extracción de droga",
    sectionRef: "Rol ilegal",
    keyRequirements: "Mantener entorno y constancia de cantidad retirada en bitácora.",
    maxCaliber: "Bajo (Ciudad) / Alto (Norte)",
    defaultCaliber: "Bajo",
    clothingHelmet: "Ropa OD obligatoria. Casco permitido en Zona Norte.",
  },
  {
    name: "Asalto a civiles",
    sectionRef: "#sec-9, #sec-17",
    keyRequirements: "Mín. 2 policías disponibles. /133 dentro de los 20 s.",
    maxCaliber: "Bajo (Ciudad) / Alto (Norte)",
    defaultCaliber: "Bajo",
    clothingHelmet: "Si es rol de OD: ropa OD. Casco solo en Norte.",
  },
  {
    name: "Secuestros",
    sectionRef: "#sec-25",
    keyRequirements:
      "Propósito IC válido (no trolling). Aviso previo mín. 5 s + entorno al efectuarlo. Para secuestrar policías: mín. 8 policías activos.",
    maxCaliber: "Bajo (Ciudad) / Alto (Norte)",
    defaultCaliber: "Bajo",
    clothingHelmet: "Ropa OD obligatoria. Casco solo en Norte.",
  },
  {
    name: "Drops",
    sectionRef: "#sec-22",
    keyRequirements:
      "Solo ODs y Policía. Sin alianzas. Prohibido lutear. Permitido disparar a conductores/ocupantes. Entorno al huir con el Drop.",
    maxCaliber: "Según zona (Ciudad/Norte) + bolso si medio/alto",
    defaultCaliber: "Medio",
    clothingHelmet: "Ropa OD. Cascos y blindados permitidos según normativa vigente.",
  },
  {
    name: "Guerra de Bandas",
    sectionRef: "#sec-21",
    keyRequirements:
      '1 vs 1, sin policía ni 3ras ODs, sin mínimo de polis/SAMU. Rol previo obligatorio (no valen alertas de territorio) + /133 diciendo "Guerra de Bandas". Cateo permitido; ganador obligado a dar atención médica.',
    maxCaliber: "Según zona + bolso si medio/alto",
    defaultCaliber: "Medio",
    clothingHelmet: "Ropa OD obligatoria. Casco solo en Norte.",
  },
  {
    name: "Asalto a HQ enemiga",
    sectionRef: "#sec-20",
    keyRequirements: "Investigación IC documentada en Discord + autorización de Staff.",
    maxCaliber: "Según zona + bolso si medio/alto",
    defaultCaliber: "Alto",
    clothingHelmet: "Ropa OD obligatoria. Casco solo en Norte.",
  },
  {
    name: "Grafitis",
    sectionRef: "#sec-19",
    keyRequirements:
      "OD reconocida + sprays. Sin mínimo de polis ni entorno (salvo si hay tiroteo).",
    maxCaliber: "—",
    defaultCaliber: "Bajo",
    clothingHelmet: "Ropa OD obligatoria.",
  },
  {
    name: "Allanamientos",
    sectionRef: "#sec-24",
    keyRequirements:
      "Investigación IC + Staff + Ministros. Aviso 20 min antes (21:00–00:00). Máx. 15 polis.",
    maxCaliber: "Alto calibre dentro del perímetro del HQ (con bolso)",
    defaultCaliber: "Alto",
    clothingHelmet: "Ropa OD.",
  },
];

export const QUICK_GEAR_RULES = [
  {
    title: "Vestimenta (#sec-18, 18.2)",
    detail: "La normativa nunca exige ropa táctica; exige la vestimenta oficial de tu OD.",
  },
  {
    title: "Bolso obligatorio (#sec-12, 12.4)",
    detail:
      "Obligatorio siempre que lleves escopetas, subametralladoras o rifles de asalto (ir sin bolso conlleva sanción).",
  },
  {
    title: "Casco — Zona Norte (#sec-25, 25.5)",
    detail: "Permitido en Zona Norte (los de estilo militar generan sospecha policial).",
  },
  {
    title: "Casco — Ciudad (#sec-25, 25.5)",
    detail:
      "Prohibido a pie (solo casco de moto andando en moto), salvo negociación con rehén en un robo permitido o en Drops.",
  },
];

export function findEstablishedRobbery(crimeType: string): EstablishedRobberyRule | null {
  const normalized = crimeType.trim().toLowerCase();
  if (!normalized) return null;
  return (
    ESTABLISHED_ROBBERIES.find(
      (r) =>
        r.name.toLowerCase() === normalized ||
        (normalized === "24/7" && r.name === "Tiendas (24/7)") ||
        (normalized.includes("fleeca") && r.name === "Banco Estado (Fleeca)"),
    ) || null
  );
}

export interface InternalAodChannelRule {
  label: string;
  channelId: string;
  keywords: string[];
}

export const AOD_INTERNAL_CHANNELS: InternalAodChannelRule[] = [
  { label: "Autos", channelId: "1572216669231775775", keywords: ["robo a vehiculo", "vehiculo", "auto", "desguace"] },
  { label: "ZR", channelId: "1572216669231775776", keywords: ["zr", "zona roja"] },
  { label: "Badulaque (24/7)", channelId: "1572216669231775777", keywords: ["badulaque", "24/7", "tienda"] },
  { label: "Licorería", channelId: "1572216669231775778", keywords: ["licoreria", "licoleria"] },
  { label: "Casas", channelId: "1572216669231775779", keywords: ["robo a casa", "casa"] },
  { label: "Fleeca", channelId: "1572216669231775780", keywords: ["fleeca", "flecca", "banco estado"] },
  { label: "Joyería", channelId: "1572216669231775781", keywords: ["joyeria"] },
  { label: "Yate", channelId: "1572216669231775782", keywords: ["yate"] },
  { label: "Contenedores", channelId: "1572216669231775783", keywords: ["container", "contenedor"] },
  { label: "Bobcat", channelId: "1572216669231775784", keywords: ["bobcat"] },
  { label: "Banco Paleto", channelId: "1572216669382774815", keywords: ["paleto"] },
  { label: "Banco Central", channelId: "1572216669382774816", keywords: ["banco central"] },
  { label: "Secuestros PD", channelId: "1572216669382774817", keywords: ["secuestro pd", "secuestro policia", "secuestro"] },
];

function normalizeText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function resolveInternalAodChannel(
  crimeType: string,
): InternalAodChannelRule | null {
  const norm = normalizeText(crimeType);
  if (!norm) return null;
  for (const ch of AOD_INTERNAL_CHANNELS) {
    for (const kw of ch.keywords) {
      if (kw === "zr") {
        if (norm === "zr" || /\bzr\b/.test(norm)) return ch;
      } else if (norm.includes(kw)) {
        return ch;
      }
    }
  }
  return null;
}

export function findOtherIllegalRole(crimeType: string): OtherIllegalRoleRule | null {
  const normalized = crimeType.trim().toLowerCase();
  if (!normalized) return null;
  return (
    OTHER_ILLEGAL_ROLES.find((r) => r.name.toLowerCase() === normalized) || null
  );
}
