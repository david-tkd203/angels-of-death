from datetime import timedelta

from django.core.cache import cache
from django.db.models import Count, Q, Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.audit import record_audit
from accounts.permissions import IsAODAdmin, IsAODMember

from .discord_publisher import (
    DiscordPublishError,
    DiscordPublisher,
    ensure_default_aod_channel,
    resolve_channel_config,
)
from .formatters import format_alert_133, format_entorno, format_formal_bitacora
from .models import (
    ActEvidenceImage,
    BusinessStory,
    BusinessStoryImage,
    CriminalAct,
    DiscordChannelConfig,
    LootItem,
)
from .serializers import (
    ActEvidenceImageSerializer,
    BusinessStoryImageSerializer,
    BusinessStorySerializer,
    CriminalActSerializer,
    DiscordChannelConfigSerializer,
    FinishCriminalActSerializer,
    LootItemSerializer,
    RetroactiveCriminalActSerializer,
    StartCriminalActSerializer,
    UpdateCriminalActSerializer,
)


class CriminalActListCreateView(APIView):
    permission_classes = [IsAODMember]

    def get(self, request):
        queryset = CriminalAct.objects.select_related(
            "created_by",
            "created_by__discord_profile",
            "discord_channel_config",
        ).prefetch_related("loot_items", "evidence_images")

        status_filter = request.query_params.get("status")
        if status_filter:
            queryset = queryset.filter(status=status_filter)

        search = request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(crime_type__icontains=search)
                | Q(operation_code__icontains=search)
                | Q(postal_code__icontains=search)
            )

        serializer = CriminalActSerializer(
            queryset[:100],
            many=True,
            context={"request": request},
        )
        return Response(serializer.data)

    def post(self, request):
        serializer = StartCriminalActSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        act = serializer.save(
            created_by=request.user,
            status=CriminalAct.Status.IN_PROGRESS,
            started_at=timezone.now(),
        )
        act.entorno_text = format_entorno(act)
        act.alert_133_text = format_alert_133(act)
        act.save(update_fields=["entorno_text", "alert_133_text"])

        record_audit(
            action="ACT_STARTED",
            summary=f"Inicio de procedimiento: {act.crime_type} (CP {act.postal_code}) con {act.participant_count} integrantes.",
            request=request,
            target_type="criminal_act",
            target_id=act.pk,
            metadata={
                "crime_type": act.crime_type,
                "postal_code": act.postal_code,
                "weapon_caliber": act.weapon_caliber,
                "participant_nicknames": act.participant_nicknames,
            },
        )

        return Response(
            CriminalActSerializer(act, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class CriminalActDetailView(APIView):
    permission_classes = [IsAODMember]

    def get(self, request, pk: int):
        act = get_object_or_404(
            CriminalAct.objects.prefetch_related("loot_items", "evidence_images"),
            pk=pk,
        )
        return Response(CriminalActSerializer(act, context={"request": request}).data)

    def patch(self, request, pk: int):
        act = get_object_or_404(
            CriminalAct.objects.prefetch_related("loot_items", "evidence_images"),
            pk=pk,
        )
        previous_crime = act.crime_type
        serializer = UpdateCriminalActSerializer(act, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        act = serializer.save()
        act.entorno_text = format_entorno(act)
        if "alert_133_text" not in request.data:
            act.alert_133_text = format_alert_133(act)
        update_fields = ["entorno_text", "alert_133_text"]
        if act.status == CriminalAct.Status.COMPLETED:
            act.bitacora_text = format_formal_bitacora(act)
            update_fields.append("bitacora_text")
        act.save(update_fields=update_fields)

        record_audit(
            action="ACT_UPDATED",
            summary=f"Actualización de procedimiento {act.operation_code or f'#{act.pk}'}: '{previous_crime}' → '{act.crime_type}' (CP {act.postal_code}).",
            request=request,
            target_type="criminal_act",
            target_id=act.pk,
            metadata={
                "operation_code": act.operation_code,
                "previous_crime_type": previous_crime,
                "crime_type": act.crime_type,
                "postal_code": act.postal_code,
                "weapon_caliber": act.weapon_caliber,
                "vehicle_model": act.vehicle_model,
                "participant_nicknames": act.participant_nicknames,
            },
        )
        return Response(CriminalActSerializer(act, context={"request": request}).data)

    def delete(self, request, pk: int):
        act = get_object_or_404(CriminalAct, pk=pk)
        profile = getattr(request.user, "discord_profile", None)
        is_admin = bool(profile and profile.is_aod_admin) or request.user.is_staff
        if act.created_by != request.user and not is_admin:
            return Response(
                {"detail": "Solo el responsable o un administrador puede eliminar este registro."},
                status=status.HTTP_403_FORBIDDEN,
            )
        act_id = act.pk
        crime_type = act.crime_type
        postal_code = act.postal_code
        act.delete()
        record_audit(
            action="ACT_DELETED",
            summary=f"Eliminación de procedimiento #{act_id}: {crime_type} (CP {postal_code}).",
            request=request,
            target_type="criminal_act",
            target_id=act_id,
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class ActiveCriminalActView(APIView):
    permission_classes = [IsAODMember]

    def get(self, request):
        act = (
            CriminalAct.objects.filter(status=CriminalAct.Status.IN_PROGRESS)
            .prefetch_related("loot_items", "evidence_images")
            .first()
        )
        if not act:
            return Response({"active_act": None})
        return Response(
            {"active_act": CriminalActSerializer(act, context={"request": request}).data}
        )


class RetroactiveCriminalActCreateView(APIView):
    """Creates a completed criminal act directly in history without live entorno or stopwatch."""

    permission_classes = [IsAODMember]

    def post(self, request):
        serializer = RetroactiveCriminalActSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        started_at = data.get("started_at") or timezone.now()
        duration_minutes = data.get("duration_minutes")
        duration_seconds = (
            int(duration_minutes) * 60 if duration_minutes is not None else None
        )
        ended_at = (
            started_at + timedelta(seconds=duration_seconds)
            if duration_seconds is not None
            else started_at
        )

        unit_payout = data["dealer_unit_payout"]
        quantity = data["dealer_quantity"]
        explicit_total = data.get("dirty_money_total")
        total_dirty_money = (
            explicit_total if explicit_total is not None else unit_payout * quantity
        )

        act = CriminalAct.objects.create(
            created_by=request.user,
            crime_type=data["crime_type"],
            postal_code=data["postal_code"],
            participant_count=data["participant_count"],
            participant_nicknames=data["participant_nicknames"],
            weapon_caliber=data["weapon_caliber"],
            clothing_color=data.get("clothing_color", ""),
            rival_clothing_color=data.get("rival_clothing_color", ""),
            vehicle_model=data.get("vehicle_model", ""),
            vehicle_color=data.get("vehicle_color", ""),
            status=CriminalAct.Status.COMPLETED,
            started_at=started_at,
            ended_at=ended_at,
            duration_seconds=duration_seconds,
            alert_133_used=data["alert_133_used"],
            is_successful=data["is_successful"],
            outcome_reason=data["outcome_reason"],
            outcome_notes=data["outcome_notes"],
            police_dip_count=data["police_dip_count"],
            police_pn_count=data["police_pn_count"],
            dealer_unit_payout=unit_payout,
            dealer_quantity=quantity,
            dirty_money_total=total_dirty_money,
            bitacora_style=data["bitacora_style"],
        )

        for item in data.get("loot_items", []):
            LootItem.objects.create(
                act=act,
                name=item["name"],
                quantity=item["quantity"],
            )

        act.bitacora_text = format_formal_bitacora(act)
        act.save(update_fields=["bitacora_text"])

        record_audit(
            action="ACT_RETROACTIVE_CREATED",
            summary=f"Registro posterior en historial: {act.crime_type} (#{act.pk}) — {'VICTORIA' if act.is_successful else 'DERROTA'}.",
            request=request,
            target_type="criminal_act",
            target_id=act.pk,
            metadata={
                "is_successful": act.is_successful,
                "outcome_reason": act.outcome_reason,
                "dirty_money_total": act.dirty_money_total,
                "participant_nicknames": act.participant_nicknames,
            },
        )

        if data.get("publish_to_discord"):
            config = resolve_channel_config(data.get("discord_channel_config_id"))
            try:
                result = DiscordPublisher.publish_act(act, config, force_resend=False)
                if not result.skipped_duplicate:
                    record_audit(
                        action="DISCORD_PUBLISHED",
                        summary=f"Bitácora posterior #{act.pk} ({act.crime_type}) publicada en Discord.",
                        request=request,
                        target_type="criminal_act",
                        target_id=act.pk,
                        metadata={
                            "message_id": result.message_id,
                            "channel_name": config.name if config else "default",
                            "channel_id": config.channel_id if config else "",
                        },
                    )
            except DiscordPublishError as exc:
                record_audit(
                    action="DISCORD_PUBLISH_FAILED",
                    summary=f"Error al publicar bitácora posterior #{act.pk} en Discord.",
                    request=request,
                    target_type="criminal_act",
                    target_id=act.pk,
                    metadata={"error": str(exc)[:250]},
                )

        act = (
            CriminalAct.objects.prefetch_related("loot_items", "evidence_images")
            .get(pk=act.pk)
        )
        return Response(
            CriminalActSerializer(act, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class LootItemListCreateView(APIView):
    permission_classes = [IsAODMember]

    def post(self, request, act_id: int):
        act = get_object_or_404(CriminalAct, pk=act_id)
        serializer = LootItemSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        item = serializer.save(act=act)
        if act.status == CriminalAct.Status.COMPLETED:
            act.bitacora_text = format_formal_bitacora(act)
            act.save(update_fields=["bitacora_text"])
        return Response(LootItemSerializer(item).data, status=status.HTTP_201_CREATED)


class LootItemDetailView(APIView):
    permission_classes = [IsAODMember]

    def patch(self, request, act_id: int, item_id: int):
        item = get_object_or_404(LootItem, pk=item_id, act_id=act_id)
        serializer = LootItemSerializer(item, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        if item.act.status == CriminalAct.Status.COMPLETED:
            item.act.bitacora_text = format_formal_bitacora(item.act)
            item.act.save(update_fields=["bitacora_text"])
        return Response(serializer.data)

    def delete(self, request, act_id: int, item_id: int):
        item = get_object_or_404(LootItem, pk=item_id, act_id=act_id)
        act = item.act
        item.delete()
        if act.status == CriminalAct.Status.COMPLETED:
            act.bitacora_text = format_formal_bitacora(act)
            act.save(update_fields=["bitacora_text"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class TriggerAlert133View(APIView):
    permission_classes = [IsAODMember]

    def post(self, request, act_id: int):
        act = get_object_or_404(CriminalAct, pk=act_id)
        used = bool(request.data.get("used", True))
        custom_text = str(request.data.get("alert_133_text", "")).strip()

        act.alert_133_used = used
        act.alert_133_triggered_at = timezone.now() if used else None
        act.alert_133_text = custom_text or format_alert_133(act)
        act.save(
            update_fields=["alert_133_used", "alert_133_triggered_at", "alert_133_text"]
        )
        record_audit(
            action="ACT_ALERT_133_TOGGLED",
            summary=f"Protocolo /133 {'activado' if used else 'desactivado'} en {act.crime_type} (#{act.pk}).",
            request=request,
            target_type="criminal_act",
            target_id=act.pk,
            metadata={"used": used},
        )
        return Response(CriminalActSerializer(act, context={"request": request}).data)


class FinishCriminalActView(APIView):
    permission_classes = [IsAODMember]

    def post(self, request, act_id: int):
        act = get_object_or_404(
            CriminalAct.objects.prefetch_related("loot_items", "evidence_images"),
            pk=act_id,
        )
        serializer = FinishCriminalActSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        now = timezone.now()
        ended_at = act.ended_at or now
        duration = max(0, int((ended_at - act.started_at).total_seconds()))

        unit_payout = data["dealer_unit_payout"]
        quantity = data["dealer_quantity"]
        explicit_total = data.get("dirty_money_total")
        total_dirty_money = (
            explicit_total if explicit_total is not None else unit_payout * quantity
        )

        act.status = CriminalAct.Status.COMPLETED
        act.ended_at = ended_at
        act.duration_seconds = duration
        act.is_successful = data["is_successful"]
        act.outcome_reason = data["outcome_reason"]
        act.outcome_notes = data["outcome_notes"]
        act.police_dip_count = data["police_dip_count"]
        act.police_pn_count = data["police_pn_count"]
        act.dealer_unit_payout = unit_payout
        act.dealer_quantity = quantity
        act.dirty_money_total = total_dirty_money
        act.bitacora_style = data["bitacora_style"]
        act.bitacora_text = format_formal_bitacora(act)
        act.save()

        record_audit(
            action="ACT_FINISHED",
            summary=f"Cierre de {act.crime_type} (#{act.pk}): {'VICTORIA' if act.is_successful else 'DERROTA'} ({act.get_outcome_reason_display()}), dinero sucio ${act.dirty_money_total:,}.",
            request=request,
            target_type="criminal_act",
            target_id=act.pk,
            metadata={
                "is_successful": act.is_successful,
                "outcome_reason": act.outcome_reason,
                "dirty_money_total": act.dirty_money_total,
                "duration_seconds": act.duration_seconds,
            },
        )

        if data.get("publish_to_discord") and not act.discord_published:
            config = resolve_channel_config(data.get("discord_channel_config_id"))
            try:
                result = DiscordPublisher.publish_act(act, config, force_resend=False)
                if not result.skipped_duplicate:
                    record_audit(
                        action="DISCORD_PUBLISHED",
                        summary=f"Bitácora #{act.pk} ({act.crime_type}) publicada automáticamente en Discord.",
                        request=request,
                        target_type="criminal_act",
                        target_id=act.pk,
                        metadata={
                            "message_id": result.message_id,
                            "channel_name": config.name if config else "default",
                            "channel_id": config.channel_id if config else "",
                        },
                    )
            except DiscordPublishError as exc:
                record_audit(
                    action="DISCORD_PUBLISH_FAILED",
                    summary=f"Error al publicar bitácora #{act.pk} en Discord.",
                    request=request,
                    target_type="criminal_act",
                    target_id=act.pk,
                    metadata={"error": str(exc)[:250]},
                )

        act.refresh_from_db()
        return Response(CriminalActSerializer(act, context={"request": request}).data)


class PublishActDiscordView(APIView):
    permission_classes = [IsAODMember]
    throttle_scope = "discord_publish"

    def post(self, request, act_id: int):
        act = get_object_or_404(
            CriminalAct.objects.prefetch_related("loot_items", "evidence_images"),
            pk=act_id,
        )
        raw_target = str(request.data.get("target", "both")).strip().lower()
        target = raw_target if raw_target in ("both", "nacion_rp", "aod_internal") else "both"
        force_resend = bool(request.data.get("force_resend", False))
        style = request.data.get("bitacora_style")
        if style in dict(CriminalAct.BitacoraStyle.choices):
            act.bitacora_style = style
            act.bitacora_text = format_formal_bitacora(act)
            act.save(update_fields=["bitacora_style", "bitacora_text"])

        if force_resend:
            lock_key = f"discord:publish_cooldown:{act.pk}:{target}"
            if not cache.add(lock_key, True, timeout=10):
                return Response(
                    {
                        "detail": (
                            "Esta bitácora ya fue enviada hace unos segundos a ese destino. "
                            "Espere 10 segundos antes de reenviar."
                        ),
                        "act": CriminalActSerializer(act, context={"request": request}).data,
                    },
                    status=status.HTTP_429_TOO_MANY_REQUESTS,
                )

        config_id = request.data.get("discord_channel_config_id")
        config = resolve_channel_config(config_id) if target != "aod_internal" else None
        try:
            if target == "aod_internal":
                result = DiscordPublisher.publish_act_internal(
                    act, force_resend=force_resend
                )
            else:
                result = DiscordPublisher.publish_act(
                    act,
                    config,
                    force_resend=force_resend,
                    mirror_internal=(target == "both"),
                )
            if not result.skipped_duplicate:
                record_audit(
                    action="DISCORD_PUBLISHED",
                    summary=f"Bitácora #{act.pk} ({act.crime_type}) {'reenviada' if force_resend else 'publicada'} en Discord ({target}).",
                    request=request,
                    target_type="criminal_act",
                    target_id=act.pk,
                    metadata={
                        "target": target,
                        "message_id": result.message_id,
                        "force_resend": force_resend,
                        "channel_name": config.name if config else target,
                        "channel_id": act.aod_internal_channel_id if target == "aod_internal" else (config.channel_id if config else ""),
                    },
                )
        except DiscordPublishError as exc:
            record_audit(
                action="DISCORD_PUBLISH_FAILED",
                summary=f"Fallo al publicar bitácora #{act.pk} en Discord ({target}).",
                request=request,
                target_type="criminal_act",
                target_id=act.pk,
                metadata={"target": target, "error": str(exc)[:250]},
            )
            return Response(
                {
                    "detail": str(exc),
                    "act": CriminalActSerializer(act, context={"request": request}).data,
                },
                status=status.HTTP_502_BAD_GATEWAY,
            )

        act.refresh_from_db()
        return Response(CriminalActSerializer(act, context={"request": request}).data)


class EvidenceUploadView(APIView):
    permission_classes = [IsAODMember]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request, act_id: int):
        act = get_object_or_404(CriminalAct, pk=act_id)
        serializer = ActEvidenceImageSerializer(
            data=request.data,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        evidence = serializer.save(act=act)
        return Response(
            ActEvidenceImageSerializer(evidence, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class EvidenceDeleteView(APIView):
    permission_classes = [IsAODMember]

    def delete(self, request, act_id: int, image_id: int):
        evidence = get_object_or_404(ActEvidenceImage, pk=image_id, act_id=act_id)
        if evidence.image:
            evidence.image.delete(save=False)
        evidence.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class OperationsStatsView(APIView):
    permission_classes = [IsAODMember]

    def get(self, request):
        completed = CriminalAct.objects.filter(status=CriminalAct.Status.COMPLETED)
        agg = completed.aggregate(
            total_completed=Count("id"),
            total_dirty_money=Sum("dirty_money_total"),
        )
        wins = completed.filter(is_successful=True).count()
        losses = completed.filter(is_successful=False).count()
        in_progress = CriminalAct.objects.filter(
            status=CriminalAct.Status.IN_PROGRESS
        ).count()
        return Response(
            {
                "in_progress": in_progress,
                "total_completed": agg["total_completed"] or 0,
                "wins": wins,
                "losses": losses,
                "total_dirty_money": agg["total_dirty_money"] or 0,
            }
        )


class DiscordChannelConfigListCreateView(APIView):
    def get_permissions(self):
        if self.request.method == "GET":
            return [IsAODMember()]
        return [IsAODAdmin()]

    def get(self, request):
        ensure_default_aod_channel()
        configs = DiscordChannelConfig.objects.all()
        serializer = DiscordChannelConfigSerializer(
            configs,
            many=True,
            context={"request": request},
        )
        return Response(serializer.data)

    def post(self, request):
        serializer = DiscordChannelConfigSerializer(
            data=request.data,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        config = serializer.save()
        record_audit(
            action="DISCORD_CHANNEL_CREATED",
            summary=f"Canal Discord creado: {config.name} ({config.delivery_mode}).",
            request=request,
            target_type="discord_channel",
            target_id=config.pk,
            metadata={
                "server_type": config.server_type,
                "guild_id": config.guild_id,
                "delivery_mode": config.delivery_mode,
                "channel_id": config.channel_id,
            },
        )
        return Response(
            DiscordChannelConfigSerializer(config, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class DiscordChannelConfigDetailView(APIView):
    permission_classes = [IsAODAdmin]

    def patch(self, request, pk: int):
        config = get_object_or_404(DiscordChannelConfig, pk=pk)
        serializer = DiscordChannelConfigSerializer(
            config,
            data=request.data,
            partial=True,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        record_audit(
            action="DISCORD_CHANNEL_UPDATED",
            summary=f"Canal Discord modificado: {updated.name} ({updated.delivery_mode}).",
            request=request,
            target_type="discord_channel",
            target_id=updated.pk,
            metadata={
                "server_type": updated.server_type,
                "guild_id": updated.guild_id,
                "delivery_mode": updated.delivery_mode,
                "channel_id": updated.channel_id,
                "is_default": updated.is_default,
            },
        )
        return Response(serializer.data)

    def delete(self, request, pk: int):
        config = get_object_or_404(DiscordChannelConfig, pk=pk)
        config_id = config.pk
        config_name = config.name
        config.delete()
        record_audit(
            action="DISCORD_CHANNEL_DELETED",
            summary=f"Canal Discord eliminado: {config_name} (#{config_id}).",
            request=request,
            target_type="discord_channel",
            target_id=config_id,
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class DiscordChannelTestView(APIView):
    permission_classes = [IsAODAdmin]
    throttle_scope = "discord_publish"

    def post(self, request, pk: int):
        config = get_object_or_404(DiscordChannelConfig, pk=pk)
        lock_key = f"discord:test_cooldown:{config.pk}"
        if not cache.add(lock_key, True, timeout=10):
            return Response(
                {
                    "detail": (
                        "Ya se envió un mensaje de prueba recientemente a este canal. "
                        "Espere 10 segundos antes de probar nuevamente."
                    )
                },
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )
        try:
            message_id = DiscordPublisher.send_test_message(config)
        except DiscordPublishError as exc:
            cache.delete(lock_key)
            record_audit(
                action="DISCORD_CHANNEL_TESTED",
                summary=f"Prueba de conexión fallida en canal {config.name}.",
                request=request,
                target_type="discord_channel",
                target_id=config.pk,
                metadata={"success": False, "error": str(exc)[:250]},
            )
            return Response({"detail": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)
        record_audit(
            action="DISCORD_CHANNEL_TESTED",
            summary=f"Prueba de conexión exitosa en canal {config.name}.",
            request=request,
            target_type="discord_channel",
            target_id=config.pk,
            metadata={"success": True, "message_id": message_id, "channel_id": config.channel_id},
        )
        return Response(
            {
                "detail": "Mensaje de prueba enviado correctamente a Discord.",
                "message_id": message_id,
            }
        )


class BusinessStoryListCreateView(APIView):
    permission_classes = [IsAODMember]

    def get(self, request):
        queryset = BusinessStory.objects.select_related("created_by").prefetch_related(
            "images"
        )

        deal_type = request.query_params.get("deal_type", "").strip()
        if deal_type:
            queryset = queryset.filter(deal_type=deal_type)

        trust_level = request.query_params.get("trust_level", "").strip()
        if trust_level:
            queryset = queryset.filter(trust_level=trust_level)

        search = request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(contact_name__icontains=search)
                | Q(related_act_code__icontains=search)
                | Q(contact_phone__icontains=search)
                | Q(contact_affiliation__icontains=search)
                | Q(member_nickname__icontains=search)
                | Q(items_summary__icontains=search)
                | Q(story_text__icontains=search)
            )

        serializer = BusinessStorySerializer(
            queryset[:200],
            many=True,
            context={"request": request},
        )
        return Response(serializer.data)

    def post(self, request):
        data = request.data.copy()
        if not str(data.get("member_nickname", "")).strip():
            profile = getattr(request.user, "discord_profile", None)
            data["member_nickname"] = (
                profile.display_nickname if profile else request.user.username
            )

        serializer = BusinessStorySerializer(
            data=data,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        story = serializer.save(created_by=request.user)

        record_audit(
            action="STORY_CREATED",
            summary=f"Registro de historia/negocio con {story.contact_name} ({story.get_deal_type_display()}) por {story.member_nickname}.",
            request=request,
            target_type="business_story",
            target_id=story.pk,
            metadata={
                "contact_name": story.contact_name,
                "deal_type": story.deal_type,
                "trust_level": story.trust_level,
            },
        )
        return Response(
            BusinessStorySerializer(story, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class BusinessStoryDetailView(APIView):
    permission_classes = [IsAODMember]

    @staticmethod
    def _can_modify(user, story: BusinessStory) -> bool:
        profile = getattr(user, "discord_profile", None)
        is_admin = bool(profile and profile.is_aod_admin) or user.is_staff
        return is_admin or story.created_by_id == user.id

    def patch(self, request, pk: int):
        story = get_object_or_404(BusinessStory, pk=pk)
        if not self._can_modify(request.user, story):
            return Response(
                {"detail": "Solo el autor o un administrador puede editar este registro."},
                status=status.HTTP_403_FORBIDDEN,
            )
        serializer = BusinessStorySerializer(
            story,
            data=request.data,
            partial=True,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        record_audit(
            action="STORY_UPDATED",
            summary=f"Actualización de historia/negocio #{story.pk} ({story.contact_name}).",
            request=request,
            target_type="business_story",
            target_id=story.pk,
        )
        return Response(serializer.data)

    def delete(self, request, pk: int):
        story = get_object_or_404(BusinessStory, pk=pk)
        if not self._can_modify(request.user, story):
            return Response(
                {"detail": "Solo el autor o un administrador puede eliminar este registro."},
                status=status.HTTP_403_FORBIDDEN,
            )
        story_id = story.pk
        contact = story.contact_name
        story.delete()
        record_audit(
            action="STORY_DELETED",
            summary=f"Eliminación de historia/negocio #{story_id} ({contact}).",
            request=request,
            target_type="business_story",
            target_id=story_id,
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class BusinessStoryImageUploadView(APIView):
    permission_classes = [IsAODMember]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request, story_id: int):
        story = get_object_or_404(BusinessStory, pk=story_id)
        if not BusinessStoryDetailView._can_modify(request.user, story):
            return Response(
                {"detail": "Solo el autor o un administrador puede adjuntar fotos a este registro."},
                status=status.HTTP_403_FORBIDDEN,
            )
        serializer = BusinessStoryImageSerializer(
            data=request.data,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        img = serializer.save(story=story)
        return Response(
            BusinessStoryImageSerializer(img, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class BusinessStoryImageDeleteView(APIView):
    permission_classes = [IsAODMember]

    def delete(self, request, story_id: int, image_id: int):
        img = get_object_or_404(BusinessStoryImage, pk=image_id, story_id=story_id)
        if not BusinessStoryDetailView._can_modify(request.user, img.story):
            return Response(
                {"detail": "Solo el autor o un administrador puede eliminar fotos de este registro."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if img.image:
            img.image.delete(save=False)
        img.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class PublishBusinessStoryDiscordView(APIView):
    permission_classes = [IsAODMember]
    throttle_scope = "discord_publish"

    def post(self, request, story_id: int):
        story = get_object_or_404(
            BusinessStory.objects.prefetch_related("images"),
            pk=story_id,
        )
        raw_target = str(request.data.get("target", "historia")).strip().lower()
        target = "bitacora" if raw_target == "bitacora" else "historia"
        force_resend = bool(request.data.get("force_resend", False))
        if force_resend:
            lock_key = f"discord:story_cooldown:{story.pk}:{target}"
            if not cache.add(lock_key, True, timeout=10):
                return Response(
                    {
                        "detail": (
                            "Esta historia ya fue enviada a ese canal hace unos segundos. "
                            "Espere 10 segundos antes de reenviar."
                        ),
                        "story": BusinessStorySerializer(
                            story, context={"request": request}
                        ).data,
                    },
                    status=status.HTTP_429_TOO_MANY_REQUESTS,
                )

        try:
            result = DiscordPublisher.publish_story(
                story,
                target=target,
                force_resend=force_resend,
            )
            if not result.skipped_duplicate:
                record_audit(
                    action="STORY_DISCORD_PUBLISHED",
                    summary=f"Historia #{story.pk} ({story.contact_name}) {'reenviada' if force_resend else 'publicada'} en canal {target.upper()} de Discord.",
                    request=request,
                    target_type="business_story",
                    target_id=story.pk,
                    metadata={
                        "message_id": result.message_id,
                        "target": target,
                        "force_resend": force_resend,
                    },
                )
        except DiscordPublishError as exc:
            record_audit(
                action="STORY_DISCORD_PUBLISH_FAILED",
                summary=f"Fallo al publicar historia #{story.pk} en canal {target.upper()} de Discord.",
                request=request,
                target_type="business_story",
                target_id=story.pk,
                metadata={"target": target, "error": str(exc)[:250]},
            )
            return Response(
                {
                    "detail": str(exc),
                    "story": BusinessStorySerializer(
                        story, context={"request": request}
                    ).data,
                },
                status=status.HTTP_502_BAD_GATEWAY,
            )

        story.refresh_from_db()
        return Response(BusinessStorySerializer(story, context={"request": request}).data)
