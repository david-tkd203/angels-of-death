import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet-draw";
import "leaflet-draw/dist/leaflet.draw.css";
import {
  Compass,
  Crosshair,
  Eraser,
  Expand,
  History,
  Layers,
  MapPin,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";

import {
  MAP_CATEGORIES,
  NORTH_ZONE_Y_THRESHOLD,
  POIS,
  POSTALS,
  ZONES,
  describeZoneFromY,
  findNearestPostal,
  findPostalByCode,
  inferCrimeLaunchFromPoi,
  isNorthZone,
  normalizeMapText,
  type MapCategoryKey,
  type MapPoi,
  type MapZone,
  type PostalEntry,
} from "../data/nacionMapData";
import type { CaliberTier } from "../data/robberyRules";
import type { CriminalAct } from "../types";
import { formatCurrency } from "../utils/formatters";

const DRAWINGS_STORAGE_KEY = "aod:tactical_map_drawings:v1";

type BaseLayerKey = "atlas" | "sat" | "terr";

export interface MapCrimeLaunchPayload {
  crimeType: string;
  postalCode: string;
  caliber: CaliberTier;
}

interface TacticalMapViewProps {
  activeAct: CriminalAct | null;
  acts: CriminalAct[];
  focusPostalCode?: string | null;
  onClearFocusPostal?: () => void;
  onLaunchCrime: (payload: MapCrimeLaunchPayload) => void;
  onUpdateActiveActPostal?: (postalCode: string) => Promise<void>;
}

const QUICK_SEARCHES: { label: string; q: string }[] = [
  { label: "Robos RP", q: "robo" },
  { label: "Sandy Shores", q: "sandy shores" },
  { label: "Paleto", q: "paleto" },
  { label: "Puerto", q: "puerto" },
  { label: "Fábricas", q: "fabrica" },
  { label: "Lavanderías", q: "lavanderia" },
  { label: "Aeropuerto", q: "aeropuerto" },
  { label: "Zona Norte", q: "zona norte" },
];

const DRAW_SWATCHES = [
  { label: "Carmesí AOD", value: "#c81e2b" },
  { label: "Latón", value: "#d4a44e" },
  { label: "Esmeralda", value: "#2d9d74" },
  { label: "Cielo", value: "#38bdf8" },
];

function escapeHtml(text: string): string {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function makePinIcon(color: string, emoji: string, size = 24, extraClass = ""): L.DivIcon {
  return L.divIcon({
    className: "",
    html: `<div class="aod-map-pin ${extraClass}" style="width:${size}px;height:${size}px;background:${color};">${emoji}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function createGtaCrs(): L.CRS {
  const centerX = 117.3;
  const centerY = 172.8;
  const scaleX = 0.02072;
  const scaleY = 0.0205;
  return L.extend({}, L.CRS.Simple, {
    projection: L.Projection.LonLat,
    scale(zoom: number) {
      return Math.pow(2, zoom);
    },
    zoom(sc: number) {
      return Math.log(sc) / Math.LN2;
    },
    distance(pos1: L.LatLng, pos2: L.LatLng) {
      const dx = pos2.lng - pos1.lng;
      const dy = pos2.lat - pos1.lat;
      return Math.hypot(dx, dy);
    },
    transformation: new L.Transformation(scaleX, centerX, -scaleY, centerY),
    infinite: true,
  });
}

function computePolylineMeters(latlngs: L.LatLng[]): number {
  let total = 0;
  for (let i = 1; i < latlngs.length; i++) {
    const dx = latlngs[i].lng - latlngs[i - 1].lng;
    const dy = latlngs[i].lat - latlngs[i - 1].lat;
    total += Math.hypot(dx, dy);
  }
  return Math.round(total);
}

export function TacticalMapView({
  activeAct,
  acts,
  focusPostalCode = null,
  onClearFocusPostal,
  onLaunchCrime,
  onUpdateActiveActPostal,
}: TacticalMapViewProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayersRef = useRef<Record<BaseLayerKey, L.TileLayer> | null>(null);
  const catLayersRef = useRef<Record<MapCategoryKey, L.LayerGroup> | null>(null);
  const postalsLayerRef = useRef<L.LayerGroup | null>(null);
  const highlightLayerRef = useRef<L.LayerGroup | null>(null);
  const northLineLayerRef = useRef<L.LayerGroup | null>(null);
  const historyLayerRef = useRef<L.LayerGroup | null>(null);
  const activeActLayerRef = useRef<L.LayerGroup | null>(null);
  const drawnItemsRef = useRef<L.FeatureGroup | null>(null);
  const hudCpRef = useRef<HTMLElement | null>(null);
  const hudZoneRef = useRef<HTMLElement | null>(null);
  const hudZoomRef = useRef<HTMLElement | null>(null);
  const isDrawingRef = useRef(false);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [baseLayer, setBaseLayer] = useState<BaseLayerKey>("atlas");
  const [showPostals, setShowPostals] = useState(true);
  const [showNorthBoundary, setShowNorthBoundary] = useState(true);
  const [showHistoryOverlay, setShowHistoryOverlay] = useState(false);
  const [drawColor, setDrawColor] = useState("#c81e2b");
  const [search, setSearch] = useState("");
  const [activeCats, setActiveCats] = useState<Set<MapCategoryKey>>(
    () => new Set<MapCategoryKey>(["robo", "ammu", "t247", "ltd", "licor"]),
  );
  const [isDrawing, setIsDrawing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [drawnCount, setDrawnCount] = useState(0);

  // Refs for latest callbacks inside Leaflet popups & listeners
  const drawColorRef = useRef(drawColor);
  drawColorRef.current = drawColor;
  const showPostalsRef = useRef(showPostals);
  showPostalsRef.current = showPostals;
  const activeActRef = useRef(activeAct);
  activeActRef.current = activeAct;
  const onLaunchCrimeRef = useRef(onLaunchCrime);
  onLaunchCrimeRef.current = onLaunchCrime;
  const onUpdateActiveActPostalRef = useRef(onUpdateActiveActPostal);
  onUpdateActiveActPostalRef.current = onUpdateActiveActPostal;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2400);
  }, []);

  const persistDrawings = useCallback(() => {
    const fg = drawnItemsRef.current;
    if (!fg) return;
    try {
      const payload: unknown[] = [];
      fg.eachLayer((layer) => {
        const styleColor =
          (layer as L.Path).options?.color ||
          ((layer as unknown as { _aodColor?: string })._aodColor ?? "#c81e2b");
        if (layer instanceof L.Circle) {
          const ll = layer.getLatLng();
          payload.push({
            kind: "circle",
            lat: ll.lat,
            lng: ll.lng,
            radius: layer.getRadius(),
            color: styleColor,
          });
        } else if (layer instanceof L.Polygon) {
          const ring = (layer.getLatLngs()[0] as L.LatLng[]) || [];
          payload.push({
            kind: "polygon",
            pts: ring.map((pt) => [pt.lat, pt.lng]),
            color: styleColor,
          });
        } else if (layer instanceof L.Polyline) {
          const pts = (layer.getLatLngs() as L.LatLng[]) || [];
          payload.push({
            kind: "polyline",
            pts: pts.map((pt) => [pt.lat, pt.lng]),
            color: styleColor,
          });
        } else if (layer instanceof L.Marker) {
          const ll = layer.getLatLng();
          payload.push({
            kind: "marker",
            lat: ll.lat,
            lng: ll.lng,
            color: styleColor,
          });
        }
      });
      localStorage.setItem(DRAWINGS_STORAGE_KEY, JSON.stringify(payload));
      setDrawnCount(payload.length);
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const buildPoiPopupHtml = useCallback((poi: MapPoi): string => {
    const meta = MAP_CATEGORIES[poi.cat];
    const launch = inferCrimeLaunchFromPoi(poi);
    const hasActive = Boolean(activeActRef.current);
    const north = isNorthZone(poi.y);
    return `
      <div class="aod-pop">
        <div class="aod-pop-eyebrow">${meta.icon} ${escapeHtml(meta.shortLabel)} · ${north ? "ZONA NORTE" : "CIUDAD / SUR"}</div>
        <div class="aod-pop-title">${escapeHtml(poi.name)}</div>
        <div class="aod-pop-cp">CP <strong>${escapeHtml(poi.cp)}</strong> · <span>${escapeHtml(poi.zone)}</span></div>
        <div class="aod-pop-desc">${escapeHtml(poi.desc)}</div>
        <div class="aod-pop-actions">
          <button type="button" class="aod-pop-btn secondary" data-aod-action="copy-cp" data-cp="${escapeHtml(poi.cp)}">Copiar CP ${escapeHtml(poi.cp)}</button>
          ${
            hasActive
              ? `<button type="button" class="aod-pop-btn primary" data-aod-action="set-active-cp" data-cp="${escapeHtml(poi.cp)}">Mover robo activo</button>`
              : `<button type="button" class="aod-pop-btn primary" data-aod-action="launch-crime" data-crime="${escapeHtml(launch.crimeType)}" data-cp="${escapeHtml(launch.postalCode)}" data-caliber="${escapeHtml(launch.caliber)}">Iniciar ${escapeHtml(launch.crimeType)}</button>`
          }
        </div>
      </div>
    `;
  }, []);

  const renderVisiblePostals = useCallback(() => {
    const map = mapRef.current;
    const layer = postalsLayerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();
    const z = map.getZoom();
    if (hudZoomRef.current) hudZoomRef.current.textContent = String(z);
    if (!showPostalsRef.current || z < 3) return;

    const bounds = map.getBounds().pad(0.08);
    const cls = z >= 5 ? "aod-postal-label lg" : "aod-postal-label";
    const w = z >= 5 ? 42 : 34;
    const h = z >= 5 ? 18 : 15;
    const minDistSq = z === 3 ? 115 * 115 : 0;
    const placed: [number, number][] = [];

    for (let i = 0; i < POSTALS.length; i++) {
      const [code, x, y] = POSTALS[i];
      if (!bounds.contains([y, x])) continue;
      if (minDistSq > 0) {
        let tooClose = false;
        for (let j = 0; j < placed.length; j++) {
          const dx = placed[j][0] - x;
          const dy = placed[j][1] - y;
          if (dx * dx + dy * dy < minDistSq) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;
        placed.push([x, y]);
      }
      L.marker([y, x], {
        interactive: false,
        icon: L.divIcon({
          className: cls,
          html: code,
          iconSize: [w, h],
          iconAnchor: [w / 2, h / 2],
        }),
      }).addTo(layer);
    }
  }, []);

  // Initialize Leaflet Map once
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    const map = L.map(container, {
      crs: createGtaCrs(),
      minZoom: 1,
      maxZoom: 7,
      zoomControl: false,
      dragging: true,
      scrollWheelZoom: true,
      doubleClickZoom: true,
      preferCanvas: false,
      center: [500, 200],
      zoom: 3,
    });
    map.dragging.enable();
    mapRef.current = map;

    L.control.zoom({ position: "topright" }).addTo(map);

    const tileOpts: L.TileLayerOptions = {
      minZoom: 0,
      maxZoom: 7,
      maxNativeZoom: 7,
      tileSize: 256,
      noWrap: true,
      attribution: "Mapa GTA V HD · CPs La Nación RP · AOD MC",
    };

    const atlas = L.tileLayer(
      "https://compromit.github.io/gta5-map/assets/map/tiles-atlas/{z}/{x}/{y}.png",
      tileOpts,
    ).addTo(map);
    const sat = L.tileLayer(
      "https://compromit.github.io/gta5-map/assets/map/tiles-satellite/{z}/{x}/{y}.png",
      tileOpts,
    );
    const terr = L.tileLayer(
      "https://compromit.github.io/gta5-map/assets/map/tiles-terrain/{z}/{x}/{y}.png",
      tileOpts,
    );
    baseLayersRef.current = { atlas, sat, terr };

    // Category POI layers
    const catLayers = {} as Record<MapCategoryKey, L.LayerGroup>;
    (Object.keys(MAP_CATEGORIES) as MapCategoryKey[]).forEach((key) => {
      catLayers[key] = L.layerGroup();
    });
    POIS.forEach((poi) => {
      const meta = MAP_CATEGORIES[poi.cat];
      L.marker([poi.y, poi.x], { icon: makePinIcon(meta.color, meta.icon, 24) })
        .bindPopup(() => buildPoiPopupHtml(poi), { maxWidth: 320 })
        .addTo(catLayers[poi.cat]);
    });
    catLayersRef.current = catLayers;

    // Additional operational layers
    const postalsLayer = L.layerGroup().addTo(map);
    postalsLayerRef.current = postalsLayer;

    const northLineLayer = L.layerGroup().addTo(map);
    L.polyline(
      [
        [NORTH_ZONE_Y_THRESHOLD, -3800],
        [NORTH_ZONE_Y_THRESHOLD, 4200],
      ],
      {
        color: "#c81e2b",
        weight: 2,
        opacity: 0.72,
        dashArray: "10 7",
        interactive: false,
      },
    ).addTo(northLineLayer);
    L.marker([NORTH_ZONE_Y_THRESHOLD + 90, -250], {
      interactive: false,
      icon: L.divIcon({
        className: "aod-boundary-tag",
        html: "▲ ZONA NORTE · ALTO CALIBRE & CASCOS PERMITIDOS (Y ≥ 2100)",
        iconSize: [330, 20],
        iconAnchor: [165, 10],
      }),
    }).addTo(northLineLayer);
    northLineLayerRef.current = northLineLayer;

    highlightLayerRef.current = L.layerGroup().addTo(map);
    historyLayerRef.current = L.layerGroup();
    activeActLayerRef.current = L.layerGroup().addTo(map);

    // Drawn tactical routes & markers (persisted in localStorage)
    const drawnItems = new L.FeatureGroup();
    map.addLayer(drawnItems);
    drawnItemsRef.current = drawnItems;

    const attachDrawingPopup = (layer: L.Layer) => {
      if (layer instanceof L.Polyline && !(layer instanceof L.Polygon)) {
        const pts = layer.getLatLngs() as L.LatLng[];
        const meters = computePolylineMeters(pts);
        const start = pts[0];
        const end = pts[pts.length - 1];
        const startCp = start ? findNearestPostal(start.lng, start.lat).code : "—";
        const endCp = end ? findNearestPostal(end.lng, end.lat).code : "—";
        layer.bindPopup(`
          <div class="aod-pop">
            <div class="aod-pop-eyebrow">RUTA TÁCTICA AOD</div>
            <div class="aod-pop-title">Distancia aprox.: ${meters.toLocaleString("es-CL")} m</div>
            <div class="aod-pop-desc">Origen CP <strong>${startCp}</strong> → Destino CP <strong>${endCp}</strong></div>
          </div>
        `);
      } else if (layer instanceof L.Marker) {
        const ll = layer.getLatLng();
        const np = findNearestPostal(ll.lng, ll.lat);
        layer.bindPopup(`
          <div class="aod-pop">
            <div class="aod-pop-eyebrow">MARCA TÁCTICA AOD</div>
            <div class="aod-pop-title">CP ${np.code}</div>
            <div class="aod-pop-desc">${describeZoneFromY(ll.lat).label}</div>
            <div class="aod-pop-actions">
              <button type="button" class="aod-pop-btn secondary" data-aod-action="copy-cp" data-cp="${np.code}">Copiar CP ${np.code}</button>
            </div>
          </div>
        `);
      }
    };

    try {
      const savedRaw = localStorage.getItem(DRAWINGS_STORAGE_KEY);
      if (savedRaw) {
        const saved = JSON.parse(savedRaw);
        if (Array.isArray(saved)) {
          saved.forEach((item) => {
            const col = typeof item.color === "string" ? item.color : "#c81e2b";
            let layer: L.Layer | null = null;
            if (item.kind === "polyline" && Array.isArray(item.pts)) {
              layer = L.polyline(item.pts, { color: col, weight: 4 });
            } else if (item.kind === "polygon" && Array.isArray(item.pts)) {
              layer = L.polygon(item.pts, { color: col, fillColor: col, weight: 3 });
            } else if (item.kind === "circle" && typeof item.radius === "number") {
              layer = L.circle([item.lat, item.lng], {
                radius: item.radius,
                color: col,
                fillColor: col,
                weight: 3,
              });
            } else if (item.kind === "marker") {
              layer = L.marker([item.lat, item.lng], {
                icon: makePinIcon(col, "★", 26),
              });
              (layer as unknown as { _aodColor?: string })._aodColor = col;
            }
            if (layer) {
              attachDrawingPopup(layer);
              drawnItems.addLayer(layer);
            }
          });
          setDrawnCount(saved.length);
        }
      }
    } catch {
      // Ignore corrupt local drawings
    }

    const drawControl = new L.Control.Draw({
      position: "topright",
      draw: {
        polyline: { shapeOptions: { color: "#c81e2b", weight: 4 } },
        polygon: { allowIntersection: false, shapeOptions: { color: "#c81e2b", weight: 3 } },
        rectangle: { shapeOptions: { color: "#c81e2b", weight: 3 } },
        circle: { shapeOptions: { color: "#c81e2b", weight: 3 } },
        circlemarker: false,
        marker: { icon: makePinIcon("#c81e2b", "★", 26) },
      },
      edit: { featureGroup: drawnItems, remove: true },
    });
    map.addControl(drawControl);

    map.on(L.Draw.Event.DRAWSTART, () => {
      isDrawingRef.current = true;
      setIsDrawing(true);
    });
    map.on(L.Draw.Event.DRAWSTOP, () => {
      isDrawingRef.current = false;
      setIsDrawing(false);
      map.dragging.enable();
    });
    map.on(L.Draw.Event.EDITSTOP, () => {
      map.dragging.enable();
    });
    map.on(L.Draw.Event.DELETESTOP, () => {
      map.dragging.enable();
    });
    map.on(L.Draw.Event.CREATED, (e: L.LeafletEvent) => {
      const evt = e as L.DrawEvents.Created;
      const col = drawColorRef.current;
      const layer = evt.layer;
      if (layer instanceof L.Path) {
        layer.setStyle({ color: col, fillColor: col });
      } else if (layer instanceof L.Marker) {
        layer.setIcon(makePinIcon(col, "★", 26));
        (layer as unknown as { _aodColor?: string })._aodColor = col;
      }
      attachDrawingPopup(layer);
      drawnItems.addLayer(layer);
      persistDrawings();
      map.dragging.enable();
    });
    map.on(L.Draw.Event.EDITED, () => persistDrawings());
    map.on(L.Draw.Event.DELETED, () => persistDrawings());

    // Click anywhere on map → nearest CP + tactical quick actions
    map.on("click", (e: L.LeafletMouseEvent) => {
      if (isDrawingRef.current) return;
      const x = Math.round(e.latlng.lng);
      const y = Math.round(e.latlng.lat);
      const np = findNearestPostal(x, y);
      const zInfo = describeZoneFromY(y);
      const hasActive = Boolean(activeActRef.current);

      L.popup({ maxWidth: 320 })
        .setLatLng(e.latlng)
        .setContent(`
          <div class="aod-pop">
            <div class="aod-pop-eyebrow">${zInfo.isNorth ? "ZONA NORTE" : "CIUDAD / SUR"} · ~${np.dist}m</div>
            <div class="aod-pop-title">CP más cercano: ${np.code}</div>
            <div class="aod-pop-desc">
              <strong>${escapeHtml(zInfo.caliberHint)}</strong><br/>
              ${escapeHtml(zInfo.helmetHint)}<br/>
              <span style="opacity:0.65;font-family:var(--font-mono);font-size:11px;">X: ${x} · Y: ${y}</span>
            </div>
            <div class="aod-pop-actions">
              <button type="button" class="aod-pop-btn secondary" data-aod-action="copy-cp" data-cp="${np.code}">Copiar CP ${np.code}</button>
              ${
                hasActive
                  ? `<button type="button" class="aod-pop-btn primary" data-aod-action="set-active-cp" data-cp="${np.code}">Mover robo activo</button>`
                  : `<button type="button" class="aod-pop-btn primary" data-aod-action="launch-crime" data-crime="Tiendas (24/7)" data-cp="${np.code}" data-caliber="Bajo">Iniciar delito aquí</button>`
              }
            </div>
          </div>
        `)
        .openOn(map);
    });

    // Cursor live HUD updated via DOM refs (zero React re-renders during drag/pan!)
    let lastHudTick = 0;
    map.on("mousemove", (e: L.LeafletMouseEvent) => {
      const now = Date.now();
      if (now - lastHudTick < 50) return;
      lastHudTick = now;
      const x = e.latlng.lng;
      const y = e.latlng.lat;
      const np = findNearestPostal(x, y);
      const north = isNorthZone(y);
      if (hudCpRef.current) hudCpRef.current.textContent = np.code;
      if (hudZoneRef.current) {
        hudZoneRef.current.textContent = north ? "Norte" : "Ciudad/Sur";
        hudZoneRef.current.style.color = north ? "#f8b4b8" : "var(--amber)";
      }
    });

    map.on("moveend zoomend", renderVisiblePostals);
    renderVisiblePostals();

    // Delegated click handler for interactive popup buttons (safe, zero inline JS)
    const onContainerClick = (evt: MouseEvent) => {
      const target = (evt.target as HTMLElement | null)?.closest<HTMLButtonElement>(
        "button[data-aod-action]",
      );
      if (!target) return;
      evt.preventDefault();
      evt.stopPropagation();

      const action = target.dataset.aodAction;
      const cp = target.dataset.cp || "";
      if (action === "copy-cp" && cp) {
        navigator.clipboard?.writeText(cp).catch(() => {});
        showToast(`CP ${cp} copiado al portapapeles`);
      } else if (action === "launch-crime" && cp) {
        const crimeType = target.dataset.crime || "Tiendas (24/7)";
        const caliber = (target.dataset.caliber as CaliberTier) || "Bajo";
        onLaunchCrimeRef.current({ crimeType, postalCode: cp, caliber });
      } else if (action === "set-active-cp" && cp && onUpdateActiveActPostalRef.current) {
        onUpdateActiveActPostalRef.current(cp).then(() => {
          showToast(`CP del procedimiento activo actualizado a ${cp}`);
        });
      }
    };
    container.addEventListener("click", onContainerClick);

    return () => {
      container.removeEventListener("click", onContainerClick);
      map.remove();
      mapRef.current = null;
      baseLayersRef.current = null;
      catLayersRef.current = null;
      postalsLayerRef.current = null;
      highlightLayerRef.current = null;
      northLineLayerRef.current = null;
      historyLayerRef.current = null;
      activeActLayerRef.current = null;
      drawnItemsRef.current = null;
    };
  }, [buildPoiPopupHtml, persistDrawings, renderVisiblePostals, showToast]);

  // Sync base tile layer & canvas background color directly on DOM (never via React style prop)
  useEffect(() => {
    const map = mapRef.current;
    const layers = baseLayersRef.current;
    if (!map || !layers) return;
    (Object.keys(layers) as BaseLayerKey[]).forEach((k) => {
      if (k === baseLayer) {
        if (!map.hasLayer(layers[k])) map.addLayer(layers[k]);
      } else if (map.hasLayer(layers[k])) {
        map.removeLayer(layers[k]);
      }
    });
    if (mapContainerRef.current) {
      mapContainerRef.current.style.backgroundColor =
        baseLayer === "atlas" ? "#12a7d2" : baseLayer === "sat" ? "#133d6b" : "#1862ad";
    }
  }, [baseLayer]);

  // Sync active category layers
  useEffect(() => {
    const map = mapRef.current;
    const layers = catLayersRef.current;
    if (!map || !layers) return;
    (Object.keys(layers) as MapCategoryKey[]).forEach((k) => {
      if (activeCats.has(k)) {
        if (!map.hasLayer(layers[k])) map.addLayer(layers[k]);
      } else if (map.hasLayer(layers[k])) {
        map.removeLayer(layers[k]);
      }
    });
  }, [activeCats]);

  // Sync CP labels visibility
  useEffect(() => {
    const map = mapRef.current;
    const layer = postalsLayerRef.current;
    if (!map || !layer) return;
    if (showPostals) {
      if (!map.hasLayer(layer)) map.addLayer(layer);
      if (map.getZoom() < 3) map.setZoom(3);
      renderVisiblePostals();
    } else {
      if (map.hasLayer(layer)) map.removeLayer(layer);
      layer.clearLayers();
    }
  }, [showPostals, renderVisiblePostals]);

  // Sync Zona Norte boundary line
  useEffect(() => {
    const map = mapRef.current;
    const layer = northLineLayerRef.current;
    if (!map || !layer) return;
    if (showNorthBoundary) {
      if (!map.hasLayer(layer)) map.addLayer(layer);
    } else if (map.hasLayer(layer)) {
      map.removeLayer(layer);
    }
  }, [showNorthBoundary]);

  // Plot Active Operation pulsing beacon
  useEffect(() => {
    const layer = activeActLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (!activeAct?.postal_code) return;
    const entry = findPostalByCode(activeAct.postal_code);
    if (!entry) return;
    const [code, x, y] = entry;
    L.marker([y, x], {
      icon: makePinIcon("#c81e2b", "⚡", 32, "aod-active-beacon"),
      zIndexOffset: 900,
    })
      .bindPopup(`
        <div class="aod-pop">
          <div class="aod-pop-eyebrow">PROCEDIMIENTO EN CURSO · AOD</div>
          <div class="aod-pop-title">${escapeHtml(activeAct.crime_type)}</div>
          <div class="aod-pop-cp">CP <strong>${escapeHtml(code)}</strong> · ${activeAct.participant_count} integrantes</div>
          <div class="aod-pop-desc">Calibre: ${escapeHtml(activeAct.weapon_caliber || "—")}<br/>Integrantes: ${escapeHtml((activeAct.participant_nicknames || []).join(", "))}</div>
          <div class="aod-pop-actions">
            <button type="button" class="aod-pop-btn secondary" data-aod-action="copy-cp" data-cp="${escapeHtml(code)}">Copiar CP ${escapeHtml(code)}</button>
          </div>
        </div>
      `)
      .addTo(layer);
  }, [activeAct]);

  // Plot Completed Acts History overlay
  const mappedCompletedActs = useMemo(() => {
    const list: { act: CriminalAct; entry: PostalEntry }[] = [];
    for (const act of acts) {
      if (act.status !== "COMPLETED" || !act.postal_code) continue;
      const entry = findPostalByCode(act.postal_code);
      if (entry) list.push({ act, entry });
    }
    return list;
  }, [acts]);

  useEffect(() => {
    const map = mapRef.current;
    const layer = historyLayerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();
    if (!showHistoryOverlay) {
      if (map.hasLayer(layer)) map.removeLayer(layer);
      return;
    }
    // Offset overlapping pins slightly so multiple robberies at same CP remain clickable
    const seenCounts = new Map<string, number>();
    mappedCompletedActs.forEach(({ act, entry }) => {
      const [code, x, y] = entry;
      const count = seenCounts.get(code) || 0;
      seenCounts.set(code, count + 1);
      const angle = count * 1.1;
      const radius = count === 0 ? 0 : 28 + count * 10;
      const px = x + Math.cos(angle) * radius;
      const py = y + Math.sin(angle) * radius;
      const won = Boolean(act.is_successful);
      const dateStr = new Date(act.started_at).toLocaleDateString("es-CL");

      L.marker([py, px], {
        icon: makePinIcon(won ? "#2d9d74" : "#991b1b", won ? "✓" : "✕", 24),
      })
        .bindPopup(`
          <div class="aod-pop">
            <div class="aod-pop-eyebrow">${won ? "VICTORIA AOD" : "DERROTA AOD"} · ${escapeHtml(dateStr)}</div>
            <div class="aod-pop-title">${escapeHtml(act.crime_type)}</div>
            <div class="aod-pop-cp">CP <strong>${escapeHtml(code)}</strong> · Botín: ${escapeHtml(formatCurrency(act.dirty_money_total || 0))}</div>
            <div class="aod-pop-desc">${escapeHtml(act.outcome_reason_label || "")}<br/>Equipo: ${escapeHtml((act.participant_nicknames || []).join(", "))}</div>
            <div class="aod-pop-actions">
              <button type="button" class="aod-pop-btn secondary" data-aod-action="copy-cp" data-cp="${escapeHtml(code)}">Copiar CP</button>
              <button type="button" class="aod-pop-btn primary" data-aod-action="launch-crime" data-crime="${escapeHtml(act.crime_type)}" data-cp="${escapeHtml(code)}" data-caliber="Bajo">Repetir golpe</button>
            </div>
          </div>
        `)
        .addTo(layer);
    });
    if (!map.hasLayer(layer)) map.addLayer(layer);
  }, [mappedCompletedActs, showHistoryOverlay]);

  // Resize Leaflet when sidebar or fullscreen changes
  useEffect(() => {
    const timer = window.setTimeout(() => {
      mapRef.current?.invalidateSize();
    }, 240);
    return () => window.clearTimeout(timer);
  }, [sidebarOpen, expanded]);

  // Highlight helpers
  const clearHighlights = useCallback(() => {
    highlightLayerRef.current?.clearLayers();
  }, []);

  const focusPostal = useCallback(
    (entry: PostalEntry) => {
      const map = mapRef.current;
      const hl = highlightLayerRef.current;
      if (!map || !hl) return;
      hl.clearLayers();
      const [code, x, y] = entry;
      const zInfo = describeZoneFromY(y);
      const hasActive = Boolean(activeActRef.current);
      const mk = L.marker([y, x], {
        icon: makePinIcon("#d4a44e", "📍", 30, "aod-pulse-pin"),
      })
        .bindPopup(`
          <div class="aod-pop">
            <div class="aod-pop-eyebrow">${zInfo.isNorth ? "ZONA NORTE" : "CIUDAD / SUR"}</div>
            <div class="aod-pop-title">Código Postal ${escapeHtml(code)}</div>
            <div class="aod-pop-desc">${escapeHtml(zInfo.caliberHint)}<br/>${escapeHtml(zInfo.helmetHint)}</div>
            <div class="aod-pop-actions">
              <button type="button" class="aod-pop-btn secondary" data-aod-action="copy-cp" data-cp="${escapeHtml(code)}">Copiar CP ${escapeHtml(code)}</button>
              ${
                hasActive
                  ? `<button type="button" class="aod-pop-btn primary" data-aod-action="set-active-cp" data-cp="${escapeHtml(code)}">Mover robo activo</button>`
                  : `<button type="button" class="aod-pop-btn primary" data-aod-action="launch-crime" data-crime="Tiendas (24/7)" data-cp="${escapeHtml(code)}" data-caliber="Bajo">Iniciar delito aquí</button>`
              }
            </div>
          </div>
        `)
        .addTo(hl);
      map.setView([y, x], 5, { animate: true });
      mk.openPopup();
    },
    [],
  );

  // React to external focusPostalCode (e.g. "Ver en mapa" from ActForm)
  useEffect(() => {
    if (!focusPostalCode) return;
    const entry = findPostalByCode(focusPostalCode);
    if (entry) {
      focusPostal(entry);
    }
    onClearFocusPostal?.();
  }, [focusPostalCode, focusPostal, onClearFocusPostal]);

  const focusPoi = useCallback(
    (poi: MapPoi, clearFirst = true) => {
      const map = mapRef.current;
      const hl = highlightLayerRef.current;
      if (!map || !hl) return;
      if (clearFirst) hl.clearLayers();
      const meta = MAP_CATEGORIES[poi.cat];
      const mk = L.marker([poi.y, poi.x], {
        icon: makePinIcon(meta.color, meta.icon, 30, "aod-pulse-pin"),
      })
        .bindPopup(() => buildPoiPopupHtml(poi), { maxWidth: 320 })
        .addTo(hl);
      if (clearFirst) {
        map.setView([poi.y, poi.x], 5, { animate: true });
        mk.openPopup();
      }
    },
    [buildPoiPopupHtml],
  );

  const focusZone = useCallback(
    (zone: MapZone, clearFirst = true) => {
      const map = mapRef.current;
      const hl = highlightLayerRef.current;
      if (!map || !hl) return;
      if (clearFirst) hl.clearLayers();

      const latlngs = zone.poly.map((pt) => [pt[1], pt[0]] as [number, number]);
      const poly = L.polygon(latlngs, {
        color: zone.color || "#d4a44e",
        weight: 2.5,
        fillColor: zone.color || "#d4a44e",
        fillOpacity: 0.2,
        dashArray: "6 4",
      }).addTo(hl);

      const center = poly.getBounds().getCenter();
      const np = findNearestPostal(center.lng, center.lat);
      const north = isNorthZone(center.lat);
      poly.bindPopup(`
        <div class="aod-pop">
          <div class="aod-pop-eyebrow">SECTOR TÁCTICO · ${north ? "ZONA NORTE" : "CIUDAD / SUR"}</div>
          <div class="aod-pop-title">${escapeHtml(zone.name)}</div>
          <div class="aod-pop-cp">CP central aprox.: <strong>${escapeHtml(np.code)}</strong></div>
          <div class="aod-pop-desc">${escapeHtml(zone.desc)}</div>
          <div class="aod-pop-actions">
            <button type="button" class="aod-pop-btn secondary" data-aod-action="copy-cp" data-cp="${escapeHtml(np.code)}">Copiar CP ${escapeHtml(np.code)}</button>
            <button type="button" class="aod-pop-btn primary" data-aod-action="launch-crime" data-crime="Tiendas (24/7)" data-cp="${escapeHtml(np.code)}" data-caliber="Bajo">Operar en sector</button>
          </div>
        </div>
      `);

      if (clearFirst) {
        map.fitBounds(poly.getBounds(), { padding: [55, 55], maxZoom: 5 });
        poly.openPopup(center);
      }

      const bounds = poly.getBounds();
      POIS.forEach((p) => {
        if (bounds.contains([p.y, p.x])) {
          const m = MAP_CATEGORIES[p.cat];
          L.marker([p.y, p.x], { icon: makePinIcon(m.color, m.icon, 26, "aod-pulse-pin") })
            .bindPopup(() => buildPoiPopupHtml(p), { maxWidth: 320 })
            .addTo(hl);
        }
      });
    },
    [buildPoiPopupHtml],
  );

  // Search results memo
  const searchResults = useMemo(() => {
    const q = normalizeMapText(search).trim();
    if (!q) {
      return {
        isDefault: true,
        postals: [] as PostalEntry[],
        zones: ZONES.slice(0, 14),
        pois: [] as MapPoi[],
      };
    }
    const tokens = q.split(/\s+/).filter(Boolean);
    const zones = ZONES.filter((z) => {
      const hay = normalizeMapText(`${z.name} ${z.desc} ${z.tags}`);
      return tokens.every((t) => hay.includes(t));
    });
    const pois = POIS.filter((p) => {
      const hay = normalizeMapText(p.tags);
      return tokens.every((t) => hay.includes(t));
    });
    let postals: PostalEntry[] = [];
    if (/^\d{1,5}$/.test(q)) {
      const exact = POSTALS.filter((p) => p[0] === q);
      const pref = POSTALS.filter((p) => p[0] !== q && p[0].startsWith(q)).slice(0, 12);
      postals = [...exact, ...pref];
    }
    return { isDefault: false, postals, zones, pois };
  }, [search]);

  const totalResults =
    searchResults.postals.length + searchResults.zones.length + searchResults.pois.length;

  const handleMarkAllMatches = () => {
    const map = mapRef.current;
    if (!map) return;
    clearHighlights();
    const allPts: [number, number][] = [];
    searchResults.zones.forEach((z) => {
      focusZone(z, false);
      z.poly.forEach((pt) => allPts.push([pt[1], pt[0]]));
    });
    searchResults.pois.forEach((p) => {
      focusPoi(p, false);
      allPts.push([p.y, p.x]);
    });
    if (allPts.length > 0) {
      map.fitBounds(L.latLngBounds(allPts), { padding: [55, 55], maxZoom: 4 });
    }
  };

  const handleToggleCat = (key: MapCategoryKey) => {
    setActiveCats((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleToggleAllCats = () => {
    const allKeys = Object.keys(MAP_CATEGORIES) as MapCategoryKey[];
    setActiveCats((prev) =>
      prev.size === allKeys.length ? new Set<MapCategoryKey>() : new Set(allKeys),
    );
  };

  const handleClearAll = () => {
    clearHighlights();
    drawnItemsRef.current?.clearLayers();
    persistDrawings();
    showToast("Marcas y rutas despejadas");
  };

  const handleJumpToActiveAct = () => {
    if (!activeAct?.postal_code) return;
    const entry = findPostalByCode(activeAct.postal_code);
    if (!entry) {
      showToast(`CP ${activeAct.postal_code} no encontrado en el catálogo de CPs`);
      return;
    }
    mapRef.current?.setView([entry[2], entry[1]], 5, { animate: true });
  };

  return (
    <div className={`tactical-map-page ${expanded ? "is-expanded" : ""}`}>
      {!expanded && (
        <div
          className="section-block"
          style={{
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "space-between",
            gap: 16,
            flexWrap: "wrap",
            paddingBottom: 14,
          }}
        >
          <div>
            <div className="section-eyebrow">Cartografía Táctica · La Nación Roleplay</div>
            <h2 className="page-heading" style={{ margin: 0 }}>
              Mapa Operativo AOD
            </h2>
            <p style={{ margin: "5px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>
              1.687 CPs exactos, 131 puntos clave, 31 sectores y trazado de rutas de escape con lanzamiento directo a delito.
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            {activeAct?.postal_code && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleJumpToActiveAct}
              >
                <Crosshair size={13} />
                Ir al robo activo (CP {activeAct.postal_code})
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setExpanded(true)}
            >
              <Expand size={13} />
              Pantalla completa
            </button>
          </div>
        </div>
      )}

      <div className="tactical-map-shell">
        {sidebarOpen && (
          <aside className="tactical-map-sidebar">
            <div className="tactical-map-sb-section">
              <div style={{ position: "relative" }}>
                <Search
                  size={14}
                  style={{
                    position: "absolute",
                    left: 10,
                    top: "50%",
                    transform: "translateY(-50%)",
                    color: "var(--text-muted)",
                    pointerEvents: "none",
                  }}
                />
                <input
                  type="text"
                  className="input"
                  style={{ paddingLeft: 32, paddingRight: 30, fontSize: 12.5 }}
                  placeholder="Buscar CP, robo, sandy, paleto, banco..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      if (searchResults.postals[0]) focusPostal(searchResults.postals[0]);
                      else if (searchResults.zones[0]) focusZone(searchResults.zones[0], true);
                      else if (searchResults.pois[0]) focusPoi(searchResults.pois[0], true);
                    }
                  }}
                />
                {search && (
                  <button
                    type="button"
                    aria-label="Limpiar búsqueda"
                    onClick={() => setSearch("")}
                    style={{
                      position: "absolute",
                      right: 8,
                      top: "50%",
                      transform: "translateY(-50%)",
                      background: "none",
                      border: "none",
                      color: "var(--text-muted)",
                      cursor: "pointer",
                      padding: 2,
                    }}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <div className="chip-row" style={{ marginTop: 8, gap: 5 }}>
                {QUICK_SEARCHES.map((item) => (
                  <button
                    key={item.q}
                    type="button"
                    className="chip"
                    style={{ fontSize: 10.5, padding: "2px 8px", cursor: "pointer" }}
                    onClick={() => setSearch(item.q)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="tactical-map-sb-section">
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: 7,
                }}
              >
                <span className="section-eyebrow" style={{ marginBottom: 0 }}>
                  <Layers size={11} style={{ verticalAlign: "-1px", marginRight: 4 }} />
                  Capas tácticas
                </span>
                <button
                  type="button"
                  onClick={handleToggleAllCats}
                  style={{
                    background: "none",
                    border: "none",
                    color: "var(--amber)",
                    fontSize: 11,
                    fontWeight: 600,
                    cursor: "pointer",
                    padding: 0,
                  }}
                >
                  {activeCats.size === Object.keys(MAP_CATEGORIES).length
                    ? "Ocultar todas"
                    : "Mostrar todas"}
                </button>
              </div>
              <div className="chip-row" style={{ gap: 5 }}>
                {(Object.entries(MAP_CATEGORIES) as [MapCategoryKey, (typeof MAP_CATEGORIES)[MapCategoryKey]][]).map(
                  ([key, meta]) => {
                    const isOn = activeCats.has(key);
                    return (
                      <button
                        key={key}
                        type="button"
                        className={`chip ${isOn ? "active" : ""}`}
                        onClick={() => handleToggleCat(key)}
                        style={{
                          fontSize: 11,
                          padding: "3px 8px",
                          cursor: "pointer",
                          borderColor: isOn ? meta.color : undefined,
                        }}
                      >
                        <span
                          style={{
                            width: 7,
                            height: 7,
                            borderRadius: "50%",
                            background: meta.color,
                            display: "inline-block",
                          }}
                        />
                        {meta.shortLabel}
                      </button>
                    );
                  },
                )}
              </div>
            </div>

            <div className="tactical-map-sb-section" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div className="segmented" role="tablist" aria-label="Tipo de mapa">
                <button
                  type="button"
                  className={baseLayer === "atlas" ? "active" : ""}
                  onClick={() => setBaseLayer("atlas")}
                >
                  Calles
                </button>
                <button
                  type="button"
                  className={baseLayer === "sat" ? "active" : ""}
                  onClick={() => setBaseLayer("sat")}
                >
                  Satélite
                </button>
                <button
                  type="button"
                  className={baseLayer === "terr" ? "active" : ""}
                  onClick={() => setBaseLayer("terr")}
                >
                  Terreno
                </button>
              </div>

              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className={`btn btn-sm ${showPostals ? "btn-primary" : "btn-secondary"}`}
                  style={{ flex: 1, fontSize: 11 }}
                  onClick={() => setShowPostals((v) => !v)}
                >
                  <MapPin size={12} />
                  CPs: {showPostals ? "ON" : "OFF"}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${showNorthBoundary ? "btn-primary" : "btn-secondary"}`}
                  style={{ flex: 1, fontSize: 11 }}
                  onClick={() => setShowNorthBoundary((v) => !v)}
                  title="Mostrar línea divisoria de Zona Norte (Alto calibre y cascos)"
                >
                  <ShieldAlert size={12} />
                  Línea Norte
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${showHistoryOverlay ? "btn-primary" : "btn-secondary"}`}
                  style={{ flex: 1, fontSize: 11 }}
                  onClick={() => setShowHistoryOverlay((v) => !v)}
                  title="Ver golpes finalizados de AOD sobre el mapa"
                >
                  <History size={12} />
                  Golpes ({mappedCompletedActs.length})
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ fontSize: 11 }}
                  onClick={handleClearAll}
                  title="Limpiar zonas resaltadas y rutas dibujadas"
                >
                  <Eraser size={12} />
                  Limpiar{drawnCount > 0 ? ` (${drawnCount})` : ""}
                </button>
              </div>
            </div>

            <div className="tactical-map-results">
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  padding: "4px 2px 8px",
                  fontSize: 11,
                  color: "var(--text-muted)",
                }}
              >
                <span>
                  {searchResults.isDefault
                    ? "Sectores principales (clic para resaltar)"
                    : `${totalResults} resultado(s) para «${search}»`}
                </span>
                {!searchResults.isDefault &&
                  searchResults.zones.length + searchResults.pois.length > 1 && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ padding: "2px 8px", fontSize: 10.5 }}
                      onClick={handleMarkAllMatches}
                    >
                      Marcar todos
                    </button>
                  )}
              </div>

              {totalResults === 0 ? (
                <div style={{ padding: "18px 8px", fontSize: 12.5, color: "var(--text-muted)" }}>
                  Sin resultados. Pruebe con: <span className="mono">sandy</span>,{" "}
                  <span className="mono">paleto</span>, <span className="mono">fleeca</span>,{" "}
                  <span className="mono">ammu</span>, <span className="mono">lavanderia</span> o un CP
                  (ej. <span className="mono">7050</span>).
                </div>
              ) : (
                <div style={{ borderTop: "1px solid var(--border-subtle)" }}>
                  {searchResults.postals.map((entry) => {
                    const north = isNorthZone(entry[2]);
                    return (
                      <button
                        key={`cp-${entry[0]}`}
                        type="button"
                        className="tactical-map-item"
                        onClick={() => focusPostal(entry)}
                      >
                        <div className="tactical-map-item-top">
                          <span className="tactical-map-item-name">Código Postal {entry[0]}</span>
                          <span className="badge badge-amber mono" style={{ fontSize: 10.5 }}>
                            CP {entry[0]}
                          </span>
                        </div>
                        <div className="tactical-map-item-desc">
                          {north ? "Zona Norte (Alto cal. / Cascos OK)" : "Ciudad / Sur"}
                        </div>
                      </button>
                    );
                  })}

                  {searchResults.zones.map((zone) => (
                    <button
                      key={`z-${zone.name}`}
                      type="button"
                      className="tactical-map-item"
                      onClick={() => focusZone(zone, true)}
                    >
                      <div className="tactical-map-item-top">
                        <span className="tactical-map-item-name">{zone.name}</span>
                        <span
                          className="badge badge-neutral mono"
                          style={{
                            fontSize: 9.5,
                            borderColor: `${zone.color}77`,
                            color: zone.color,
                          }}
                        >
                          SECTOR
                        </span>
                      </div>
                      <div className="tactical-map-item-desc">{zone.desc}</div>
                    </button>
                  ))}

                  {searchResults.pois.map((poi) => {
                    const meta = MAP_CATEGORIES[poi.cat];
                    const launch = inferCrimeLaunchFromPoi(poi);
                    return (
                      <div key={`p-${poi.cat}-${poi.name}-${poi.cp}`} className="tactical-map-item">
                        <div
                          onClick={() => focusPoi(poi, true)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") focusPoi(poi, true);
                          }}
                          style={{ cursor: "pointer" }}
                        >
                          <div className="tactical-map-item-top">
                            <span className="tactical-map-item-name">
                              {meta.icon} {poi.name}
                            </span>
                            <span className="badge badge-amber mono" style={{ fontSize: 10.5 }}>
                              CP {poi.cp}
                            </span>
                          </div>
                          <div className="tactical-map-item-desc">{poi.desc}</div>
                        </div>
                        <div style={{ display: "flex", gap: 6, marginTop: 7 }}>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ padding: "3px 8px", fontSize: 10.5 }}
                            onClick={() => {
                              navigator.clipboard?.writeText(poi.cp).catch(() => {});
                              showToast(`CP ${poi.cp} copiado`);
                            }}
                          >
                            Copiar CP
                          </button>
                          {!activeAct && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              style={{ padding: "3px 9px", fontSize: 10.5 }}
                              onClick={() => onLaunchCrime(launch)}
                            >
                              <Crosshair size={11} />
                              Iniciar {launch.crimeType}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
        )}

        <div className="tactical-map-stage">
          <div className="tactical-map-floating-top">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setSidebarOpen((v) => !v)}
              title={sidebarOpen ? "Ocultar panel lateral" : "Mostrar panel lateral"}
            >
              {sidebarOpen ? <PanelLeftClose size={14} /> : <PanelLeftOpen size={14} />}
              {sidebarOpen ? "Ocultar panel" : "Menú táctico"}
            </button>
            {expanded && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setExpanded(false)}
              >
                <Minimize2 size={14} />
                Salir pantalla completa
              </button>
            )}
          </div>

          <div ref={mapContainerRef} className="tactical-map-canvas" />

          {isDrawing && (
            <div className="tactical-map-draw-notice mono">
              Modo trazado activo · Clic para dibujar · Presione ESC o «Cancel» para volver a mover el mapa
            </div>
          )}

          <div className="tactical-map-drawbar" title="Color de trazado para rutas y zonas">
            <span className="mono" style={{ fontSize: 10.5, color: "var(--text-muted)" }}>
              Trazo:
            </span>
            {DRAW_SWATCHES.map((sw) => (
              <button
                key={sw.value}
                type="button"
                aria-label={sw.label}
                onClick={() => setDrawColor(sw.value)}
                style={{
                  width: 16,
                  height: 16,
                  borderRadius: "50%",
                  background: sw.value,
                  border:
                    drawColor === sw.value
                      ? "2px solid #f4ede2"
                      : "1px solid rgba(255,255,255,0.28)",
                  cursor: "pointer",
                  padding: 0,
                }}
              />
            ))}
            <input
              type="color"
              aria-label="Color personalizado de dibujo"
              value={drawColor}
              onChange={(e) => setDrawColor(e.target.value)}
              style={{
                width: 20,
                height: 20,
                border: "none",
                background: "none",
                cursor: "pointer",
                padding: 0,
              }}
            />
          </div>

          <div className="tactical-map-hud mono">
            <span>
              <Compass size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />
              CP: <strong ref={hudCpRef}>—</strong>
            </span>
            <span>
              Zona: <strong ref={hudZoneRef} style={{ color: "var(--amber)" }}>—</strong>
            </span>
            <span style={{ color: "var(--text-muted)" }}>
              Zoom <strong ref={hudZoomRef}>3</strong> · Arrastrar = Mover · Clic = CP
            </span>
          </div>

          {toast && <div className="tactical-map-toast">{toast}</div>}
        </div>
      </div>
    </div>
  );
}
