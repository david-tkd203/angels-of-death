import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ActForm } from "../components/ActForm";
import { FinishActModal } from "../components/FinishActModal";
import { LiveOperationPanel } from "../components/LiveOperationPanel";
import { RetroactiveActModal } from "../components/RetroactiveActModal";
import { StoryView } from "../components/StoryView";
import type { CriminalAct } from "../types";
import {
  buildEntornoPreview,
  formatCurrency,
  formatStopwatch,
} from "../utils/formatters";

const SAMPLE_ACT: CriminalAct = {
  id: 1,
  operation_code: "AOD-001",
  created_by_nickname: "Azazel",
  crime_type: "Banco Fleeca",
  participant_count: 2,
  participant_nicknames: ["Azazel", "Penumbra"],
  clothing_color: "Negro y rojo",
  vehicle_model: "Kamacho",
  vehicle_color: "Negro mate",
  postal_code: "7050",
  weapon_caliber: "Medio (con bolso)",
  entorno_text:
    "/133 Se reporta un presunto procedimiento delictual de Banco Fleeca en el CP 7050.",
  status: "IN_PROGRESS",
  started_at: new Date(Date.now() - 125_000).toISOString(),
  ended_at: null,
  duration_seconds: null,
  alert_133_used: false,
  alert_133_triggered_at: null,
  alert_133_text:
    "/133 Se informa que los 2 sujetos descendieron del vehículo Kamacho y se disponen a abrir fuego para abatir a los oficiales presentes.",
  is_successful: null,
  outcome_reason: "",
  outcome_reason_label: "",
  outcome_notes: "",
  police_dip_count: 0,
  police_pn_count: 0,
  dealer_unit_payout: 0,
  dealer_quantity: 1,
  dirty_money_total: 0,
  bitacora_style: "OFFICIAL",
  bitacora_text: "",
  discord_published: false,
  discord_published_at: null,
  discord_channel_config: null,
  discord_message_id: "",
  discord_last_error: "",
  loot_items: [{ id: 10, name: "Lingotes de oro", quantity: 20, created_at: "" }],
  evidence_images: [],
  created_at: "",
  updated_at: "",
};

describe("formatters", () => {
  it("formats stopwatch and currency accurately", () => {
    expect(formatStopwatch(65)).toBe("01:05");
    expect(formatStopwatch(3661)).toBe("01:01:01");
    expect(formatCurrency(1994934)).toContain("1.994.934");
  });

  it("builds a formal /133 entorno preview without leaking any AOD reference", () => {
    const text = buildEntornoPreview({
      crimeType: "24/7",
      participantCount: 3,
      clothingColor: "Negro y rojo (oficial AOD)",
      vehicleModel: "Kamacho",
      vehicleColor: "Rojo",
      postalCode: "3012",
    });
    expect(text).toContain("/133");
    expect(text).not.toContain("/entorno");
    expect(text).not.toContain("AOD");
    expect(text).not.toContain("Angels of Death");
    expect(text).toContain("Negro y rojo");
    expect(text).toContain("24/7");
    expect(text).toContain("CP 3012");
    expect(text).toContain("Kamacho");
  });

  it("builds a single /133 entorno for Guerra de Bandas with our color, rival color, CP and police help", () => {
    const text = buildEntornoPreview({
      crimeType: "Guerra de Bandas",
      participantCount: 4,
      clothingColor: "Rojo",
      rivalClothingColor: "Verde",
      vehicleModel: "",
      vehicleColor: "",
      postalCode: "8104",
    });
    expect(text).toContain("/133 Guerra de Bandas");
    expect(text).toContain("CP 8104");
    expect(text).toContain("Rojo");
    expect(text).toContain("Verde");
    expect(text).toContain("fuerzas de orden público para frenar a los delincuentes");
  });
});

describe("Criminal Act live UI workflow", () => {
  it("submits ActForm with member nicknames selected from synced AOD guild roster", async () => {
    const onStart = vi.fn().mockResolvedValue(undefined);
    render(
      <ActForm
        defaultNickname="Azazel"
        members={[
          {
            discord_id: "333444555666777888",
            discord_username: "penumbra_rp",
            nickname: "Penumbra",
            display_nickname: "Penumbra",
            avatar_url: "",
            is_aod_admin: false,
          },
        ]}
        membersSource="discord_guild"
        onStart={onStart}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Código Postal/i), {
      target: { value: "7050" },
    });
    fireEvent.change(screen.getByLabelText(/Modelo del vehículo/i), {
      target: { value: "Kamacho" },
    });
    fireEvent.change(screen.getByLabelText(/Color de la camioneta/i), {
      target: { value: "Negro mate" },
    });

    fireEvent.click(screen.getByRole("radio", { name: /Calibre Medio/i }));
    fireEvent.click(screen.getByRole("button", { name: /\+ Penumbra/i }));

    fireEvent.click(
      screen.getByRole("button", { name: /Enviar entorno e iniciar cronómetro/i }),
    );

    await waitFor(() => expect(onStart).toHaveBeenCalledTimes(1));
    expect(onStart).toHaveBeenCalledWith(
      expect.objectContaining({
        postal_code: "7050",
        vehicle_model: "Kamacho",
        vehicle_color: "Negro mate",
        weapon_caliber: "Medio",
        participant_nicknames: ["Azazel", "Penumbra"],
      }),
      expect.any(Boolean),
    );
  });

  it("renders LiveOperationPanel stopwatch, loot list, pre-finish photo upload, parallel /133 and finish button", async () => {
    const onToggle133 = vi.fn().mockResolvedValue(undefined);
    const onUploadEvidence = vi.fn().mockResolvedValue(undefined);
    const onOpenFinish = vi.fn();

    render(
      <LiveOperationPanel
        act={SAMPLE_ACT}
        onAddLoot={vi.fn().mockResolvedValue(undefined)}
        onUpdateLoot={vi.fn().mockResolvedValue(undefined)}
        onDeleteLoot={vi.fn().mockResolvedValue(undefined)}
        onToggleAlert133={onToggle133}
        onUploadEvidence={onUploadEvidence}
        onOpenFinishModal={onOpenFinish}
      />,
    );

    expect(screen.getByTestId("live-stopwatch").textContent).toMatch(/^\d{2}:\d{2}/);
    expect(screen.getByText("Lingotes de oro")).toBeInTheDocument();

    const prePhoto = new File(["loot"], "botin-vivo.png", { type: "image/png" });
    fireEvent.change(screen.getByLabelText(/Cargar foto del botín antes de terminar/i), {
      target: { files: [prePhoto] },
    });
    await waitFor(() =>
      expect(onUploadEvidence).toHaveBeenCalledWith([prePhoto], "Botín obtenido"),
    );

    fireEvent.click(screen.getByRole("button", { name: /Activar y copiar \/133/i }));
    await waitFor(() =>
      expect(onToggle133).toHaveBeenCalledWith(true, expect.stringContaining("/133")),
    );

    fireEvent.click(screen.getByRole("button", { name: /Delito terminado/i }));
    expect(onOpenFinish).toHaveBeenCalledTimes(1);
  });

  it("allows finishing a successful act without photos (optional) and calculates dealer total", async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    render(
      <FinishActModal
        act={SAMPLE_ACT}
        channels={[]}
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Motivo de éxito o fracaso/i), {
      target: { value: "ESCAPARON_PERSECUCION" },
    });
    fireEvent.change(screen.getByLabelText(/Monto total en dinero sucio/i), {
      target: { value: "51000000" },
    });

    expect(screen.getByText(/51\.000\.000/)).toBeInTheDocument();

    // Submitting without photos must succeed because photos are optional
    fireEvent.click(
      screen.getByRole("button", { name: /Confirmar y generar bitácora/i }),
    );
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
    expect(onConfirm).toHaveBeenCalledWith(
      expect.objectContaining({
        is_successful: true,
        outcome_reason: "ESCAPARON_PERSECUCION",
        dealer_unit_payout: 51000000,
        dealer_quantity: 1,
        dirty_money_total: 51000000,
      }),
      [],
    );
  });

  it("allows recording a retroactive criminal act directly from History without entorno or stopwatch", async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    render(
      <RetroactiveActModal
        defaultNickname="Azazel"
        members={[]}
        channels={[]}
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Modelo del vehículo/i), {
      target: { value: "Suburban semiblindada" },
    });
    fireEvent.change(screen.getByLabelText(/Color del vehículo/i), {
      target: { value: "Rojo" },
    });
    fireEvent.change(screen.getByLabelText(/Monto total en dinero sucio/i), {
      target: { value: "2990900" },
    });

    const lootFile = new File(["loot"], "botin.png", { type: "image/png" });
    const teamFile = new File(["team"], "equipo.png", { type: "image/png" });
    fireEvent.change(screen.getByLabelText(/Foto botín/i), {
      target: { files: [lootFile] },
    });
    fireEvent.change(screen.getByLabelText(/Foto equipo/i), {
      target: { files: [teamFile] },
    });

    fireEvent.click(screen.getByRole("button", { name: /Guardar en historial y Discord/i }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
    expect(onConfirm).toHaveBeenCalledWith(
      expect.objectContaining({
        crime_type: "Tiendas (24/7)",
        participant_nicknames: ["Azazel"],
        vehicle_model: "Suburban semiblindada",
        vehicle_color: "Rojo",
        dirty_money_total: 2990900,
        is_successful: true,
        publish_to_discord: true,
      }),
      [
        { file: lootFile, caption: "Botín obtenido" },
        { file: teamFile, caption: "Equipo participante" },
      ],
    );
  });

  it("allows recording a business story with contact name, approximate sale, and optional phone", async () => {
    const onCreateStory = vi.fn().mockResolvedValue(undefined);
    render(
      <StoryView
        stories={[]}
        defaultNickname="Azazel"
        onCreateStory={onCreateStory}
        onUpdateStory={vi.fn().mockResolvedValue(undefined)}
        onDeleteStory={vi.fn().mockResolvedValue(undefined)}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Contar historia \/ negocio/i }));
    fireEvent.change(screen.getByLabelText(/Nombre o apodo de la persona/i), {
      target: { value: "El Turco" },
    });
    fireEvent.change(screen.getByLabelText(/Qué vendió o negoció aproximadamente/i), {
      target: { value: "Aprox. 60 coca leaf" },
    });
    fireEvent.change(screen.getByLabelText(/Historia \/ relato detallado/i), {
      target: { value: "Trato rápido en zona norte, sin incidentes." },
    });

    const photo1 = new File(["img1"], "trato1.png", { type: "image/png" });
    const photo2 = new File(["img2"], "trato2.png", { type: "image/png" });
    fireEvent.change(screen.getByLabelText(/Fotografías del negocio/i), {
      target: { files: [photo1, photo2] },
    });

    fireEvent.click(screen.getByRole("button", { name: /Registrar historia/i }));
    await waitFor(() => expect(onCreateStory).toHaveBeenCalledTimes(1));
    expect(onCreateStory).toHaveBeenCalledWith(
      expect.objectContaining({
        contact_name: "El Turco",
        contact_phone: "",
        items_summary: "Aprox. 60 coca leaf",
      }),
      [photo1, photo2],
      "bitacora",
    );
  });
});
