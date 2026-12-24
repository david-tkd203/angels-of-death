export function formatStopwatch(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function formatDurationLabel(totalSeconds: number | null): string {
  if (totalSeconds === null || totalSeconds === undefined) return "—";
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  if (hours > 0) return `${hours} h ${minutes} min ${seconds} seg`;
  if (minutes > 0) return `${minutes} min ${seconds} seg`;
  return `${seconds} seg`;
}

export function formatCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return `$${safe.toLocaleString("es-CL")}`;
}

export function isGangWarCrime(crimeType: string | null | undefined): boolean {
  return (crimeType || "").toLowerCase().includes("guerra de bandas");
}

export function sanitize133Clothing(raw: string | null | undefined, fallback: string): string {
  let cleaned = (raw || "").trim();
  cleaned = cleaned
    .replace(/\(\s*(?:vestimenta\s+)?(?:oficial\s+)?(?:de\s+)?(?:angels\s+of\s+death|aod|mc|od)\b[^)]*\)/gi, "")
    .replace(/\b(?:oficial\s+(?:de\s+)?)?(?:angels\s+of\s+death(?:\s+mc)?|aod(?:\s+mc)?)\b/gi, "")
    .replace(/\(\s*\)/g, "")
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s,.\-—–|/]+|[\s,.\-—–|/]+$/g, "");
  return cleaned || fallback;
}

export function buildEntornoPreview(params: {
  crimeType: string;
  participantCount: number;
  clothingColor: string;
  rivalClothingColor?: string;
  vehicleModel: string;
  vehicleColor: string;
  postalCode: string;
  weaponCaliber?: string;
}): string {
  const cp = params.postalCode.trim() || "[CP]";
  if (isGangWarCrime(params.crimeType)) {
    const ourColor = sanitize133Clothing(params.clothingColor, "Rojo");
    const rivalColor = sanitize133Clothing(params.rivalClothingColor, "[Color otra banda]");
    return `/133 Guerra de Bandas en el CP ${cp}. Se reporta un enfrentamiento entre sujetos con vestimenta de color ${ourColor} y sujetos con vestimenta de color ${rivalColor}. Se requiere la ayuda de las fuerzas de orden público para frenar a los delincuentes.`;
  }

  const sujetos = params.participantCount === 1 ? "sujeto" : "sujetos";
  const crime = params.crimeType.trim() || "[Tipo de delito]";
  const clothingClean = sanitize133Clothing(params.clothingColor, "[Color de vestimenta]");
  const clothingClause = /^(vestimenta|ropa)\b/i.test(clothingClean)
    ? `con ${clothingClean}`
    : `con vestimenta de color ${clothingClean}`;
  const vehicle = params.vehicleModel.trim() || "[Modelo del vehículo]";
  const vehicleColor = params.vehicleColor.trim() || "[Color del vehículo]";
  const caliber = params.weaponCaliber?.trim()
    ? `, portando armamento de calibre ${params.weaponCaliber.trim()}`
    : "";
  return `/133 Se reporta un presunto procedimiento delictual de ${crime} en el CP ${cp}. Se divisan ${params.participantCount} ${sujetos} ${clothingClause}${caliber}, desplazándose en un vehículo ${vehicle} de color ${vehicleColor}.`;
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("es-CL", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}
