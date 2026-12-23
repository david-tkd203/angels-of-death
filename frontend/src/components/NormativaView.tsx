import { Play } from "lucide-react";

import {
  ESTABLISHED_ROBBERIES,
  GENERAL_ROBBERY_NOTICE,
  OTHER_ILLEGAL_ROLES,
  QUICK_GEAR_RULES,
} from "../data/robberyRules";

interface NormativaViewProps {
  onSelectCrime: (crimeName: string) => void;
}

export function NormativaView({ onSelectCrime }: NormativaViewProps) {
  return (
    <div>
      <div className="section-block">
        <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>
          Normativa de Robos — La Nación RP
        </h2>
        <p style={{ margin: "6px 0 18px", fontSize: 13.5, color: "var(--text-secondary)", lineHeight: 1.55 }}>
          {GENERAL_ROBBERY_NOTICE}
        </p>

        <div className="table-wrap">
          <table className="rules-table">
            <thead>
              <tr>
                <th>Robo</th>
                <th>Ladrones</th>
                <th>Polis mín.</th>
                <th>Calibre máx.</th>
                <th>Rehenes</th>
                <th>Casco</th>
                <th>&gt;25m</th>
                <th>Cateo</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {ESTABLISHED_ROBBERIES.map((row) => (
                <tr key={row.name}>
                  <td style={{ fontWeight: 600, color: "var(--text-primary)" }}>{row.name}</td>
                  <td className="mono">
                    {row.minRobbers}–{row.maxRobbers}
                  </td>
                  <td className="mono">{row.minPolice}</td>
                  <td>{row.maxCaliber}</td>
                  <td>{row.hostagesLabel}</td>
                  <td>{row.helmetRule}</td>
                  <td className="mono" style={{ color: "var(--amber)", fontWeight: 600 }}>
                    {row.reinforcementsAfter25m}
                  </td>
                  <td>
                    <span
                      style={{
                        fontWeight: 600,
                        color: row.canLootDownedPolice ? "var(--emerald)" : "#fca5a5",
                      }}
                    >
                      {row.canLootDownedPolice ? "Sí" : "No"}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => onSelectCrime(row.name)}
                    >
                      <Play size={12} />
                      Usar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p style={{ margin: "12px 0 0", fontSize: 12, color: "var(--text-muted)" }}>
          * Punto 23.8: rehenes habilitados únicamente en Banco Central, Paleto, Fleeca, Joyería, Tiendas y Casas.
        </p>
      </div>

      <div className="section-block">
        <h3 style={{ margin: "0 0 14px", fontSize: 16, fontWeight: 700 }}>
          Otros Delitos y Roles Ilegales
        </h3>

        <div className="table-wrap">
          <table className="rules-table">
            <thead>
              <tr>
                <th>Actividad</th>
                <th>Requisitos clave</th>
                <th>Calibre máx.</th>
                <th>Vestimenta / Casco</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {OTHER_ILLEGAL_ROLES.map((row) => (
                <tr key={row.name}>
                  <td style={{ fontWeight: 600, color: "var(--text-primary)", whiteSpace: "nowrap" }}>
                    {row.name}
                    <div style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 400 }}>
                      {row.sectionRef}
                    </div>
                  </td>
                  <td>{row.keyRequirements}</td>
                  <td>{row.maxCaliber}</td>
                  <td>{row.clothingHelmet}</td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => onSelectCrime(row.name)}
                    >
                      <Play size={12} />
                      Usar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="section-block">
        <h3 style={{ margin: "0 0 14px", fontSize: 16, fontWeight: 700 }}>
          Reglas rápidas de Vestimenta, Bolso y Casco
        </h3>
        <div className="grid-2" style={{ gap: 24 }}>
          {QUICK_GEAR_RULES.map((item) => (
            <div key={item.title} style={{ borderLeft: "2px solid var(--border-strong)", paddingLeft: 14 }}>
              <div style={{ fontWeight: 600, fontSize: 13.5, color: "var(--text-primary)" }}>
                {item.title}
              </div>
              <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.5 }}>
                {item.detail}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
