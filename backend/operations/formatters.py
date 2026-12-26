import re

from django.utils import timezone

from .models import BusinessStory, CriminalAct

SPANISH_MONTHS = {
    1: "enero",
    2: "febrero",
    3: "marzo",
    4: "abril",
    5: "mayo",
    6: "junio",
    7: "julio",
    8: "agosto",
    9: "septiembre",
    10: "octubre",
    11: "noviembre",
    12: "diciembre",
}

AOD_ASCII_BANNER = (
    " █████╗  ██████╗ ██████╗\n"
    "██╔══██╗██╔═══██╗██╔══██╗\n"
    "███████║██║   ██║██║  ██║\n"
    "██╔══██║██║   ██║██║  ██║\n"
    "██║  ██║╚██████╔╝██████╔╝\n"
    "╚═╝  ╚═╝ ╚═════╝ ╚═════╝"
)


def format_currency(amount: int) -> str:
    return f"${amount:,}".replace(",", ".")


def format_duration(seconds: int | None) -> str:
    if seconds is None:
        return "No registrada"
    total = max(0, int(seconds))
    hours, rem = divmod(total, 3600)
    minutes, secs = divmod(rem, 60)
    if hours > 0:
        return f"{hours} h {minutes:02d} min {secs:02d} seg"
    if minutes > 0:
        return f"{minutes} min {secs:02d} seg"
    return f"{secs} seg"


def format_nicknames(nicknames: list[str]) -> str:
    cleaned = [str(n).strip() for n in (nicknames or []) if str(n).strip()]
    if not cleaned:
        return "No especificados"
    if len(cleaned) == 1:
        return cleaned[0]
    if len(cleaned) == 2:
        return f"{cleaned[0]} y {cleaned[1]}"
    return f"{', '.join(cleaned[:-1])} y {cleaned[-1]}"


def format_spanish_date(dt) -> str:
    local_dt = timezone.localtime(dt)
    month = SPANISH_MONTHS[local_dt.month]
    return f"{local_dt.day} de {month} de {local_dt.year}"


def format_spanish_time(dt) -> str:
    local_dt = timezone.localtime(dt)
    period = " (madrugada)" if 0 <= local_dt.hour < 6 else ""
    return f"{local_dt.strftime('%H:%M')} horas{period}"


def format_police_summary(dip_count: int, pn_count: int) -> str:
    parts = []
    if dip_count > 0:
        parts.append(f"{dip_count} D.I.P.")
    if pn_count > 0:
        parts.append(f"{pn_count} P.N.")
    if not parts:
        return "Sin presencia policial"
    return " y ".join(parts)


def is_gang_war_crime(crime_type: str | None) -> bool:
    return "guerra de bandas" in (crime_type or "").lower()


_AOD_133_STRIP_PATTERNS = [
    re.compile(r"\(\s*(?:vestimenta\s+)?(?:oficial\s+)?(?:de\s+)?(?:angels\s+of\s+death|aod|mc|od)\b[^)]*\)", re.IGNORECASE),
    re.compile(r"\b(?:oficial\s+(?:de\s+)?)?(?:angels\s+of\s+death(?:\s+mc)?|aod(?:\s+mc)?)\b", re.IGNORECASE),
    re.compile(r"\(\s*\)"),
]


def _sanitize_133_clothing(clothing_color: str, fallback: str = "negro y rojo") -> str:
    """Strips any organization/AOD reference from /133 entornos so police cannot tie calls IC to AOD."""
    cleaned = (clothing_color or "").strip()
    for pattern in _AOD_133_STRIP_PATTERNS:
        cleaned = pattern.sub("", cleaned)
    cleaned = re.sub(r"\s{2,}", " ", cleaned).strip(" ,.-—–|/")
    return cleaned or fallback


def _format_clothing_clause(clothing_color: str) -> str:
    clean = _sanitize_133_clothing(clothing_color)
    lower = clean.lower()
    if lower.startswith(("vestimenta", "ropa")):
        return f"con {clean}"
    return f"con vestimenta de color {clean}"


def format_entorno(act: CriminalAct) -> str:
    if is_gang_war_crime(act.crime_type):
        our_color = _sanitize_133_clothing(act.clothing_color, fallback="Rojo")
        rival_color = _sanitize_133_clothing(act.rival_clothing_color, fallback="sin especificar")
        return (
            f"/133 Guerra de Bandas en el CP {act.postal_code}. "
            f"Se reporta un enfrentamiento entre sujetos con vestimenta de color {our_color} "
            f"y sujetos con vestimenta de color {rival_color}. "
            f"Se requiere la ayuda de las fuerzas de orden público para frenar a los delincuentes."
        )

    sujetos = "sujeto" if act.participant_count == 1 else "sujetos"
    clothing_clause = _format_clothing_clause(act.clothing_color)
    caliber_clause = (
        f", portando armamento de calibre {act.weapon_caliber}"
        if act.weapon_caliber and act.weapon_caliber.strip()
        else ""
    )
    return (
        f"/133 Se reporta un presunto procedimiento delictual de {act.crime_type} "
        f"en el CP {act.postal_code}. Se divisan {act.participant_count} {sujetos} "
        f"{clothing_clause}{caliber_clause}, desplazándose en un vehículo "
        f"{act.vehicle_model} de color {act.vehicle_color}."
    )


def format_alert_133(act: CriminalAct) -> str:
    if is_gang_war_crime(act.crime_type):
        # Guerra de Bandas uses a single /133 entorno (no secondary officer-engagement /133).
        return ""
    sujetos = "el sujeto" if act.participant_count == 1 else f"los {act.participant_count} sujetos"
    clothing_clause = _format_clothing_clause(act.clothing_color)
    caliber_clause = (
        f" con calibre {act.weapon_caliber}"
        if act.weapon_caliber and act.weapon_caliber.strip()
        else ""
    )
    return (
        f"/133 Se informa que {sujetos} {clothing_clause}"
        f"{caliber_clause} descendieron del vehículo {act.vehicle_model} de color "
        f"{act.vehicle_color} en el CP {act.postal_code} y se disponen a abrir fuego "
        f"para abatir a los oficiales presentes."
    )


def _build_outcome_narrative(act: CriminalAct) -> str:
    date_str = format_spanish_date(act.started_at)
    time_str = format_spanish_time(act.started_at)
    police_str = format_police_summary(act.police_dip_count, act.police_pn_count)
    reason = act.outcome_reason
    cp_suffix = f" (CP {act.postal_code})" if act.postal_code and act.postal_code.strip() else ""

    if act.is_successful:
        if reason == CriminalAct.OutcomeReason.GANARON_RINA:
            detail = (
                f"enfrentándose a {police_str}, logrando imponerse en el enfrentamiento "
                "y asegurar la retirada del botín hacia la guarida"
            )
        elif reason == CriminalAct.OutcomeReason.ESCAPARON_PERSECUCION:
            detail = (
                f"tras la intervención de {police_str}, consiguiendo evadir exitosamente "
                "la persecución policial y resguardar el botín en la guarida"
            )
        elif reason == CriminalAct.OutcomeReason.SIN_PRESENCIA_POLICIAL:
            detail = (
                "sin registrarse presencia policial en el sector ante los llamados "
                "realizados, completando la extracción y retirada de manera ordenada"
            )
        else:
            detail = (
                f"con presencia registrada de {police_str}, culminando el procedimiento "
                "de forma favorable para la organización"
            )
        return (
            f"Se deja constancia formal de que el día {date_str}, a las {time_str}, "
            f"integrantes de Angels of Death (AOD) ejecutaron el procedimiento "
            f"correspondiente a {act.crime_type}{cp_suffix}, {detail}."
        )

    if reason == CriminalAct.OutcomeReason.RESULTARON_ABATIDOS:
        fail_detail = (
            f"enfrentándose a {police_str}; no obstante, los integrantes resultaron "
            "abatidos durante el procedimiento"
        )
    else:
        fail_detail = (
            f"enfrentándose a {police_str}, no logrando concretar la retirada "
            "satisfactoria del procedimiento"
        )
    return (
        f"Se deja constancia formal de que el día {date_str}, a las {time_str}, "
        f"integrantes de Angels of Death (AOD) ejecutaron el procedimiento "
        f"correspondiente a {act.crime_type}{cp_suffix}, {fail_detail}."
    )


def _format_loot_lines(act: CriminalAct) -> list[str]:
    lines: list[str] = []
    if act.dirty_money_total > 0:
        if act.dealer_unit_payout > 0 and act.dealer_quantity > 1:
            lines.append(
                f"• Dinero sucio (Dealer): {format_currency(act.dirty_money_total)} "
                f"({act.dealer_quantity} × {format_currency(act.dealer_unit_payout)})"
            )
        else:
            lines.append(
                f"• Dinero sucio (Dealer): {format_currency(act.dirty_money_total)}"
            )
    for item in act.loot_items.all():
        lines.append(f"• {item.quantity} {item.name}")
    if not lines:
        lines.append("• Sin botín registrado")
    return lines


def format_formal_bitacora(act: CriminalAct) -> str:
    date_str = format_spanish_date(act.started_at)
    time_str = format_spanish_time(act.started_at)
    duration_str = format_duration(act.duration_seconds)
    nicknames_str = format_nicknames(act.participant_nicknames)
    police_str = format_police_summary(act.police_dip_count, act.police_pn_count)
    reason_label = act.get_outcome_reason_display() if act.outcome_reason else "No especificado"
    outcome_status = (
        "PROCEDIMIENTO EXITOSO ✅" if act.is_successful else "PROCEDIMIENTO FALLIDO ❌"
    )
    outcome_short = "VICTORIA AOD" if act.is_successful else "DERROTA AOD"

    if act.alert_133_used and act.alert_133_triggered_at:
        alert_133_status = (
            f"Utilizado ({timezone.localtime(act.alert_133_triggered_at).strftime('%H:%M')} hrs)"
        )
    elif act.alert_133_used:
        alert_133_status = "Utilizado"
    else:
        alert_133_status = "No utilizado"

    narrative = _build_outcome_narrative(act)
    loot_block = "\n".join(_format_loot_lines(act))
    notes_section = (
        f"\n📝 OBSERVACIONES FORMALES\n{act.outcome_notes.strip()}\n"
        if act.outcome_notes and act.outcome_notes.strip()
        else ""
    )

    cp_suffix = f" (CP {act.postal_code})" if act.postal_code and act.postal_code.strip() else ""
    op_code = (act.operation_code or (f"AOD-{act.pk:03d}" if act.pk else "")).strip()
    code_line_official = f"**Código de operación:** {op_code}\n" if op_code else ""
    code_line_banner = f"**CÓDIGO DE OPERACIÓN:** {op_code}\n" if op_code else ""
    caliber_line = (
        f"**Calibre declarado:** {act.weapon_caliber}\n"
        if act.weapon_caliber and act.weapon_caliber.strip()
        else ""
    )
    has_gear = bool(
        (act.clothing_color and act.clothing_color.strip())
        or (act.vehicle_model and act.vehicle_model.strip())
    )
    vehicle_part = (
        f"{act.vehicle_model} ({act.vehicle_color})"
        if act.vehicle_model and act.vehicle_model.strip()
        else ""
    )
    clothing_part = act.clothing_color.strip() if act.clothing_color else ""
    gear_summary = " | ".join(p for p in [clothing_part, vehicle_part] if p)
    gear_line_official = f"**Vestimenta y vehículo:** {gear_summary}\n" if has_gear else ""
    gear_line_banner = (
        f"**VEHÍCULO / VESTIMENTA:** {vehicle_part or 'N/A'} | Vestimenta {clothing_part or 'N/A'}\n"
        if has_gear
        else ""
    )

    rival_line_official = (
        f"**Banda rival (color):** {act.rival_clothing_color.strip()}\n"
        if act.rival_clothing_color and act.rival_clothing_color.strip()
        else ""
    )
    rival_line_banner = (
        f"**BANDA RIVAL (COLOR):** {act.rival_clothing_color.strip()}\n"
        if act.rival_clothing_color and act.rival_clothing_color.strip()
        else ""
    )

    if act.bitacora_style == CriminalAct.BitacoraStyle.BANNER:
        police_outcome = (
            "SIN PRESENCIA"
            if (act.police_dip_count == 0 and act.police_pn_count == 0)
            else ("DERROTADA" if act.is_successful else "IMPUSO CONTROL")
        )
        return (
            f"```\n{AOD_ASCII_BANNER}\n```\n"
            f"**📋 BITÁCORA OFICIAL | ANGELS OF DEATH (AOD)**\n\n"
            f"{code_line_banner}"
            f"**PROCEDIMIENTO:** {act.crime_type}{cp_suffix}\n"
            f"**FECHA Y HORA:** {date_str} — {time_str}\n"
            f"**DURACIÓN:** {duration_str}\n"
            f"**RESULTADO:** {outcome_short} ({reason_label})\n"
            f"**PARTICIPANTES ({act.participant_count}):** {nicknames_str}\n"
            f"{gear_line_banner}"
            f"{rival_line_banner}"
            f"{caliber_line}"
            f"**PROTOCOLO /133:** {alert_133_status}\n"
            f"**FUERZAS POLICIALES:** {police_str}\n\n"
            f"{narrative}\n"
            f"{notes_section}\n"
            f"**💰 BOTÍN OBTENIDO**\n"
            f"{loot_block}\n\n"
            f"**ESTADO FINAL:** {outcome_status}\n"
            f"**ORGANIZACIÓN:** ANGELS OF DEATH (AOD)\n"
            f"**POLICÍA:** {police_outcome}\n\n"
            f"*ANGELS OF DEATH — DEATH BEFORE DISHONOR.*"
        )

    return (
        f"📋 **BITÁCORA OFICIAL | ANGELS OF DEATH (AOD)**\n\n"
        f"{code_line_official}"
        f"**Fecha:** {date_str}\n"
        f"**Hora de inicio:** {time_str}\n"
        f"**Duración total:** {duration_str}\n"
        f"**Organización:** Angels of Death (AOD)\n"
        f"**Actividad:** Procedimiento a {act.crime_type}{cp_suffix}\n"
        f"**Integrantes ({act.participant_count}):** {nicknames_str}\n"
        f"{gear_line_official}"
        f"{rival_line_official}"
        f"{caliber_line}"
        f"**Protocolo /133:** {alert_133_status}\n"
        f"**Presencia policial:** {police_str}\n\n"
        f"🏆 **RESULTADO DEL PROCEDIMIENTO**\n"
        f"{narrative}\n"
        f"**Motivo registrado:** {reason_label}\n"
        f"{notes_section}\n"
        f"💰 **BOTÍN OBTENIDO**\n"
        f"{loot_block}\n\n"
        f"**Estado:** {outcome_status}\n\n"
        f"**ANGELS OF DEATH — AOD**\n"
        f"*Unidos por la hermandad, fuertes por la lealtad.*"
    )


def format_business_story_discord(story: BusinessStory) -> str:
    occurred = (
        story.occurred_at.strftime("%d/%m/%Y")
        if story.occurred_at
        else format_spanish_date(story.created_at)
    )
    trust_icon = {
        BusinessStory.TrustLevel.CONFIABLE: "🟢",
        BusinessStory.TrustLevel.NEUTRAL: "🟡",
        BusinessStory.TrustLevel.PRECAUCION: "🔴",
    }.get(story.trust_level, "⚪")

    lines = [
        "📖 **HISTORIA Y NEGOCIOS EN LA CITY | ANGELS OF DEATH (AOD)**",
        "",
        f"**Integrante AOD que reporta:** {story.member_nickname}",
        f"**Fecha:** {occurred}",
        f"**Persona / Apodo:** {story.contact_name}",
    ]
    if story.related_act_code and story.related_act_code.strip():
        lines.append(f"**Código de delito relacionado:** {story.related_act_code.strip()}")
    if story.contact_phone and story.contact_phone.strip():
        lines.append(f"**Teléfono IC:** {story.contact_phone.strip()}")
    if story.contact_affiliation and story.contact_affiliation.strip():
        lines.append(f"**Banda / Facción:** {story.contact_affiliation.strip()}")
    lines.append(f"**Tipo de negocio:** {story.get_deal_type_display()}")
    lines.append(f"**Qué vendió / negoció:** {story.items_summary.strip()}")
    if story.approx_amount and story.approx_amount.strip():
        lines.append(f"**Monto / valor aproximado:** {story.approx_amount.strip()}")
    lines.append(f"**Evaluación integridad OD:** {trust_icon} {story.get_trust_level_display()}")
    lines.append("")
    lines.append("📝 **RELATO DETALLADO**")
    lines.append(story.story_text.strip())
    lines.append("")
    lines.append("**ANGELS OF DEATH — AOD**")
    lines.append("*Registro confidencial para resguardar la integridad de la organización.*")
    return "\n".join(lines)
