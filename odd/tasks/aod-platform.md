Objective: Build the Angels of Death (AOD) web platform (Django + React) connected to Discord for GTA V "La Nación Roleplay" criminal operations and formal bitácoras.
Branch: feat/aod-platform | Delivery: ask-on-risk (forecast ~1800 authored lines across 5 work units)
Test runners: backend/.venv/Scripts/python.exe backend/manage.py test | npm --prefix frontend test | npm --prefix frontend run build

## Specs

- **S1 — Stack & Discord Identity / OAuth2 (Step 1 priority)**:
  - User request: `"tecnologias preferenciales, django, react"`, `"id servidor de nacion roleplayod: 1402496109003407360"`, `"id servidor interno de angels of death: 1572216667205804065"`, `"mi id de usuario: 563180352911310853"`, `"anda en orden, primero la 1 y despues la 23"`.
  - Acceptance criteria:
    - Django + DRF backend and React + Vite + TypeScript frontend.
    - Discord OAuth2 login verifying membership in internal AOD server `1572216667205804065`.
    - User ID `563180352911310853` automatically receives administrator privileges.
    - Assumption: Provide an explicit `ALLOW_DEV_AUTH=True` local-dev login mode so the user can test immediately before registering Discord OAuth2 credentials, disabled in production (`ALLOW_DEV_AUTH=False`).
    - La Nación Roleplay guild ID `1402496109003407360` and AOD guild ID `1572216667205804065` stored as default configuration constants.

- **S2 — Criminal Act Entorno & Live Timer**:
  - User request: `"Habrá una sección de acto delictual, dónde: - se creará el entorno de el delito (tipo de delito, cantidad de integrantes que harán el delito, color de vestimenta, modelo del vehículo y color de la camioneta, además del cp de la ubicación) Cuando se envié el primer entorno empezará a correr el tiempo en cuanto demora el delito"` and `"se mas formal y pide los apodos de los integrantes"`.
  - Acceptance criteria:
    - Form captures: crime type (`tipo de delito`), participant count (`cantidad de integrantes`), participant nicknames (`apodos de los integrantes`), clothing color (`color de vestimenta`), vehicle model (`modelo del vehículo`), vehicle/truck color (`color de la camioneta`), and postal code (`cp de la ubicación`).
    - Submitting the first entorno generates a copy-ready formal `/entorno` string, persists `started_at`, and starts a live stopwatch that survives page reloads.

- **S3 — Live Loot Articles During Operation**:
  - User request: `"Se podrá rellenar mientras la cantidad de artículos que entregará el delito"`.
  - Acceptance criteria:
    - While an operation is active, users can add, update quantities, and remove loot items (name + quantity, e.g., `Lingotes de oro`, `Coca leaf`) persisted to the active operation.

- **S4 — Parallel Optional `/133` Entorno**:
  - User request: `"También en paralelo se creará el entorno de /133 que dirá que los sujetos se bajaron del vehículo y comenzarán a abatir oficiales (puede utilizarce o no)"`.
  - Acceptance criteria:
    - Dedicated parallel panel while the operation is active to generate and optionally activate the `/133` entorno stating that the suspects exited the vehicle and will begin engaging/downing officers (auto-populated with vehicle/clothing/CP from the active act).
    - Records whether `/133` was used (`alert_133_used`) and when (`alert_133_triggered_at`), with one-click copy.

- **S5 — Finish Act Modal (Outcome, Reason, Dealer Dirty Money, Police & Images)**:
  - User request: `"Finalmente habrá un botón de, delito terminado, en dónde se abrirá un modal que dirá su el delito fue o no exitoso"`, `"Motivo de fracaso o de éxito: resultaron abatidos, ganaron la riña, escaparon de la persecución y se pediré cuánto entrega el dealer en dinero succión y se pedirá la cantidad correspondiente"`.
  - Acceptance criteria:
    - `"Delito terminado"` button opens a modal stopping/recording final duration and capturing:
      - Outcome: successful (`VICTORIA`) or failed (`DERROTA`).
      - Reason: `"Resultaron abatidos"`, `"Ganaron la riña"`, `"Escaparon de la persecución"`, plus `"Sin presencia policial"` (observed in user example 5) and optional custom notes.
      - Police presence faced (e.g., D.I.P. count, P.N. count).
      - Dealer dirty money (`dinero sucio`): unit/base dealer payout and corresponding quantity / total dirty money.
      - Evidence images (optional multiple image uploads, matching `"Imagen"` in all user examples).

- **S6 — Formal AOD Bitácora Generation**:
  - User request: `"se mas formal y pide los apodos de los integrantes"`, referencing the user's verbatim examples:
    - Example pattern A: `"📋 BITÁCORA OFICIAL | AOD"`, `"Fecha:"`, `"Hora:"`, `"Organización: Angels of Death (AOD)"`, `"Actividad:"`, `"🏆 RESULTADO DEL PROCEDIMIENTO"`, `"💰 BOTÍN OBTENIDO"`, `"Dinero sucio:"`, `"Estado: PROCEDIMIENTO GANADO ✅"`, `"ANGELS OF DEATH — AOD"`, `"Unidos por la hermandad, fuertes por la lealtad."`
    - Example pattern B: ASCII `AOD` banner, `"PROCEDIMIENTO:"`, `"RESULTADO: VICTORIA AOD"`, `"PARTICIPANTES: 2 integrantes (Azazel y penumbra)"`, `"ANGELS OF DEATH — DEATH BEFORE DISHONOR."`
  - Acceptance criteria:
    - Generates a formally worded Spanish AOD bitácora including member nicknames (`apodos`), date, time, operation duration, location CP, crime type, vehicle/clothing summary, `/133` usage status, police presence, formal outcome & reason, detailed articles + dealer dirty money total, and institutional AOD closing.
    - Supports preview, one-click copy, and historical archive view.

- **S7 — Discord Webhook & Bot Publishing (Step 2 priority)**:
  - User request: `"Crea una plataforma web conectada a discord (te enviaré el grupo)"`, `"anda en orden, primero la 1 y despues la 23"`.
  - Acceptance criteria:
    - Configurable Discord targets (Webhook URL and/or Bot Token + Channel ID) scoped to AOD internal server (`1572216667205804065`) and optionally La Nación Roleplay (`1402496109003407360`).
    - Publishes the formal bitácora message plus uploaded evidence images directly to Discord, recording delivery status/timestamp/error and supporting test-connection & retry.

## Tasks

- [x] **T1** (S1): Scaffold repo (`.gitignore`, Django project `backend/`), implement `accounts` app (Discord OAuth2, AOD guild `1572216667205804065` check, admin `563180352911310853`, fail-closed dev auth fallback, `IsAODMember`/`IsAODAdmin` permissions) + Django tests | route: inline | risk: item 2 (auth/security — independent verifier PASS on `fa47d4c`) | commits: `8c61cdb`, `fa47d4c`
- [x] **T2** (S2, S3, S4, S5, S6): Implement Django `operations` app (models, formal `/entorno`, `/133`, and AOD Bitácora formatters, REST endpoints, image upload handling) + TDD unit & API tests | route: inline | risk: none | commit: `3891113`
- [x] **T3** (S7): Implement Discord Webhook & Bot publisher with multipart evidence image attachments, SSRF guard, member webhook masking, channel config admin API, test-connection endpoint + mocked tests | route: inline | risk: none | commit: `31961f2`
- [x] **T4** (S1, S2, S3, S4, S5, S6): Scaffold React + Vite + TypeScript frontend with dark tactical AOD UI, Discord OAuth2 + dev login, and complete live Acto Delictual workflow (entorno + persistent timer + live loot + parallel `/133` + Finish Modal + formal Bitácora preview) | route: inline | risk: none | commit: `b2cb3cc`
- [x] **T5** (S6, S7): Add Bitácora History view, Admin Discord Config view, Vitest tests, complete `README.md` setup guide, and full end-to-end verification (23/23 Django tests, 5/5 Vitest tests, `tsc -b && vite build` clean) | route: inline | risk: none | commit: closing slice

## Log

- **L1 (2026-12-22)** — User original request (verbatim):
```text
Crea una plataforma web conectada a discord (te enviaré el grupo) que es una organización delictual de la nación roleplay de GtaV, dónde:

Habrá una sección de acto delictual, dónde:
- se creará el entorno de el delito (tipo de delito, cantidad de integrantes que harán el delito, color de vestimenta, modelo del vehículo y color de la camioneta, además del cp de la ubicación)
Cuando se envié el primer entorno empezará a correr el tiempo en cuanto demora el delito

Se podrá rellenar mientras la cantidad de artículos que entregará el delito

También en paralelo se creará el entorno de /133 que dirá que los sujetos se bajaron del vehículo y comenzarán a abatir oficiales (puede utilizarce o no)

Finalmente habrá un botón de, delito terminado, en dónde se abrirá un modal que dirá su el delito fue o no exitoso

Motivo de fracaso o de éxito: resultaron abatidos, ganaron la riña, escaparon de la persecución y se pediré cuánto entrega el dealer en dinero succión y se pedirá la cantidad correspondiente

tecnologias preferenciales, django, react 

ejemplo de bitacora:
📋 BITÁCORA OFICIAL | AOD

Fecha: 10 de diciembre de 2026
Hora: 21:30 horas
Organización: Angels of Death (AOD)
Actividad: Procedimiento a 24/7

🏆 RESULTADO DEL PROCEDIMIENTO

Durante la jornada de hoy, 10 de diciembre, a las 21:30 horas, Angels of Death (AOD) logró ganar el procedimiento correspondiente al 24/7, enfrentándose a un total de 3 D.I.P.

Tras finalizar el procedimiento exitosamente, la organización consiguió retirarse del lugar y trasladar el botín hasta su guarida.

💰 BOTÍN OBTENIDO

Dinero sucio: $1.994.934

Estado: PROCEDIMIENTO GANADO ✅

ANGELS OF DEATH — AOD
Unidos por la hermandad, fuertes por la lealtad.
Imagen
Imagen
!!Clona [مونك],  — 11/12/2026 21:53
📋 BITÁCORA OFICIAL | AOD

Fecha: 11 de diciembre de 2026
Hora: 21:52 horas
Organización: Angels of Death (AOD)
Actividad: Procedimiento a 24/7

🏆 RESULTADO DEL PROCEDIMIENTO

Durante la jornada de hoy, 11de diciembre, a las 21:52 horas, Angels of Death (AOD) logró ganar el procedimiento correspondiente al 24/7, enfrentándose a un total de 3 D.I.P.

Tras finalizar el procedimiento exitosamente, la organización consiguió retirarse del lugar y trasladar el botín hasta su guarida.

💰 BOTÍN OBTENIDO

Dinero sucio: $1,590,590

Estado: PROCEDIMIENTO GANADO ✅

ANGELS OF DEATH — AOD
Unidos por la hermandad, fuertes por la lealtad.
Imagen
Imagen
𝟕𝟕𝟕_𝖒𝖛𝖙𝖎𝖓𝖊𝖟𝖟𝖟 [RR],  — 13/12/2026 02:39
📋 BITÁCORA OFICIAL | AOD

Fecha: 13 de diciembre de 2026
Hora: 02:00 Madrugada
Organización: Angels of Death (AOD)
Actividad: Procedimiento a 24/7

🏆 RESULTADO DEL PROCEDIMIENTO

Durante la jornada de hoy, 13 de diciembre, a las 02:00 (madrugada) horas, Angels of Death (AOD) logró ganar el procedimiento correspondiente al Banco Flecca, enfrentándose a un total de 3 D.I.P. y 1 P.N

Tras finalizar el procedimiento exitosamente, la organización consiguió retirarse del lugar y trasladar el botín hasta su guarida.

💰 BOTÍN OBTENIDO

Dinero sucio: $ 51.000.000 
                        20 Lingotes de oro

Estado: PROCEDIMIENTO GANADO ✅

ANGELS OF DEATH — AOD
Unidos por la hermandad, fuertes por la lealtad.
Imagen
Imagen
!!Clona [مونك],  — 16/12/2026 01:02
 █████╗  ██████╗ ██████╗
██╔══██╗██╔═══██╗██╔══██╗
███████║██║   ██║██║  ██║
██╔══██║██║   ██║██║  ██║
██║  ██║╚██████╔╝██████╔╝
╚═╝  ╚═╝ ╚═════╝ ╚═════╝


PROCEDIMIENTO: Banco Central
RESULTADO: VICTORIA AOD
PARTICIPANTES: 8 integrantes del AOD.

Se deja constancia de que el día de hoy, los integrantes de ANGELS OF DEATH (AOD) llevaron a cabo el procedimiento del Banco Central, enfrentándose a las fuerzas policiales que acudieron para impedir el atraco.

Tras un enfrentamiento contra las autoridades, los integrantes del AOD lograron imponerse ante la policía, consiguiendo ganar el procedimiento y completar exitosamente el atraco.

La operación fue realizada por un total de 8 integrantes del AOD, quienes demostraron coordinación, organización y compromiso durante todo el procedimiento.

RESULTADO FINAL: BANCO CENTRAL GANADO.
ORGANIZACIÓN: ANGELS OF DEATH (AOD).
PARTICIPANTES: 8 INTEGRANTES.
POLICÍA: DERROTADA.

ANGELS OF DEATH — DEATH BEFORE DISHONOR.
Imagen
blvck_w0lf — 17/12/2026 01:17
█████╗  ██████╗ ██████╗
██╔══██╗██╔═══██╗██╔══██╗
███████║██║   ██║██║  ██║
██╔══██║██║   ██║██║  ██║
██║  ██║╚██████╔╝██████╔╝
╚═╝  ╚═╝ ╚═════╝ ╚═════╝


PROCEDIMIENTO: Banco fleeca 7050
RESULTADO: VICTORIA AOD
PARTICIPANTES: 3 integrantes del AOD.

Se deja constancia de que el día de hoy, los integrantes de ANGELS OF DEATH (AOD) llevaron a cabo el procedimiento del Banco fleeca 5070, por no llegada de fuerzas policiales ante reiterados llamados.


La operación fue realizada por un total de 3 integrantes del AOD, quienes demostraron coordinación, organización y compromiso durante todo el procedimiento.

RESULTADO FINAL: BANCO CENTRAL GANADO.
ORGANIZACIÓN: ANGELS OF DEATH (AOD).
PARTICIPANTES: 3 INTEGRANTES.
POLICÍA: SIN PRESENCIA.

ANGELS OF DEATH — DEATH BEFORE DISHONOR.
Imagen
blvck_w0lf — 18:58
█████╗  ██████╗ ██████╗
██╔══██╗██╔═══██╗██╔══██╗
███████║██║   ██║██║  ██║
██╔══██║██║   ██║██║  ██║
██║  ██║╚██████╔╝██████╔╝
╚═╝  ╚═╝ ╚═════╝ ╚═════╝


PROCEDIMIENTO: Extraccion de droga
RESULTADO: VICTORIA AOD
PARTICIPANTES: 2 integrantes (Azazel y penumbra)
se deja constancia que se retiro 65 de coca leaf en plantacion norte, altura sandy shores, se ve la presencia de oficiales, los cuales resultan abatidos y se deja en constancia el resultado, esperando a EMS para el retiro de los integrantes

se mas formal y pide los apodos de los integrantes

id servidor de nacion roleplayod:
1402496109003407360

id servidor interno de angels of death:
1572216667205804065

mi id de usuario:
563180352911310853
```

- **L2 (2026-12-22)** — User reply (verbatim):
```text
anda en orden, el repositorio sera este:
echo "# angels-of-death" >> README.md
git init
git add README.md
git commit -m "first commit"
git branch -M main
git remote add origin https://github.com/david-tkd203/angels-of-death.git
git push -u origin main
```
  - Executed: initialized repo, created `README.md`, committed `01021a8`, pushed to `origin/main`.

- **L3 (2026-12-22)** — User reply (verbatim):
```text
anda en orden, primero la 1 y despues la 23
```
  - Interpreted `"23"` as typo for `"2"`: build in order — (1) full Discord OAuth2 + AOD server validation + admin role + local dev fallback, then (2) configurable Discord Webhooks / Bot publishing for formal bitácoras.
  - Created branch `feat/aod-platform` and tracking file `odd/tasks/aod-platform.md`.
  - Engram mirror status: pending (`angels-of-death` not yet initialized in Engram store; local `odd/tasks/aod-platform.md` is authoritative).
- **Verification (2026-12-22)**:
  - T1 Auth Security Independent Verifier: **PASS** on `fa47d4c` (fail-closed `ALLOW_DEV_AUTH` bound to `DEBUG`, `is_staff` revocation sync, single-use OAuth state pop/replay guard, `IsAODMember`/`IsAODAdmin` permissions).
  - Django suite: `backend\.venv\Scripts\python.exe backend\manage.py test accounts operations -v 2` -> **23/23 OK** (0.382s).
  - Frontend tests: `npm --prefix frontend test` -> **5/5 OK** (`workflow.test.tsx`).
  - Frontend build: `npm --prefix frontend run build` (`tsc -b && vite build`) -> **OK** (0 errors).

- **L4 (2026-12-22)** — User request (verbatim):
```text
el id del canal donde enviar la bitacora:
1509715831066722544

del servidor de angels of death obten los nombres de todos los integrantes por favor
```
  - Implemented: preconfigured default AOD bitácora Bot channel `1509715831066722544` (`DISCORD_AOD_BITACORA_CHANNEL_ID`) with auto-seeding + full AOD guild member roster sync (`DiscordGuildService.fetch_aod_guild_members` via Bot API with caching, pagination, bot filtering, and graceful 403/missing-intent warning) + searchable AOD roster picker & destination channel badge in `ActForm`.
  - Verification: 26/26 Django tests OK, 5/5 Vitest tests OK, `tsc -b && vite build` OK, `docker compose config --quiet` OK.

- **L5 (2026-12-23)** — User added La Nación RP OD guild ID `1491970695306149898` and complete official robbery & illegal role rules (12 established robberies, 7 other illegal roles, gear/bag/helmet rules, caliber in `/133`, 10 min wait / 25 min police reinforcements).
  - Implemented: updated guild ID (`db56151`), added `weapon_caliber` model field & migration (`0002_criminalact_weapon_caliber.py`), caliber-aware `/entorno` & `/133` (including `"Guerra de Bandas"`), official `robberyRules.ts` catalog, live normative card + out-of-range thief warning + bolso reminder in `ActForm`, live 25m reinforcement countdown/alert in `LiveOperationPanel`, and full `Normativa` tab with 1-click launch.

- **L6 (2026-12-23)** — User bug report (verbatim): `"resuelve bugs, ya que esta enviando el mismo mensaje 3 veces"`.
  - Root causes & fixes:
    1. Added atomic DB in-flight lock (`CriminalAct.discord_publishing`, migration `0003_criminalact_discord_publishing.py`) and idempotency guard (`discord_published=False` unless `force_resend=True`) so duplicate `/finish/` or `/publish-discord/` calls never double-send.
    2. Added Discord Bot API native deduplication (`nonce` + `enforce_nonce: True`) and 10-second per-act/per-channel cooldown locks (`HTTP 429`).
    3. Switched Gunicorn default to `--workers 1 --threads 4` with SQLite `timeout: 20` to prevent SQLite multi-worker lock contention and share cooldown cache cleanly.
    4. Added synchronous `useRef` submit/click guards across `FinishActModal`, `BitacoraPreview`, `HistoryView`, `DiscordConfigView`, and `ActForm`, plus explicit confirmation before resending already-published bitácoras.

- **L7 (2026-12-23)** — User request (verbatim): `"agrega al id de este usuario y al mio acceso completo al discord, log y todo, auditoria, etc\n1095390976446578829"`.
  - Implemented: added `1095390976446578829` alongside `563180352911310853` in default `DISCORD_ADMIN_USER_IDS`, synced both `is_staff` and `is_superuser` for Discord-linked admins, created `AuditLog` model (`accounts/migrations/0002_auditlog.py`) + `record_audit` across auth, operations, and Discord actions (without logging secrets), added `GET /api/auth/audit-logs/` (`IsAODAdmin`-only) and `AuditLogView` tab + Django Admin link.

- **L8 (2026-12-23)** — User requested minimalist visual redesign with Angels of Death MC logo and loading modal (`795bb88`), followed by GAPCAM commands, La Nación RP keybinds guide, and `https://nacionroleplay.cl/normativas` link.
  - Implemented: custom `AodLogo` MC crest + favicon, glassmorphic `LoadingModal`, hairline minimalist layout across all views, `commandsGuide.ts`, `Comandos GAPCAM y Teclas` sub-tab + official normativas link in `NormativaView`, and 1-click `/gapcamsnap` + `/gapcamclip` capture shortcuts in `LiveOperationPanel`.

- **L9 (2026-12-23)** — User provided official Angels of Death MC patch (`3954ac4`) and clarified initial entorno command uses `/133` rather than `/entorno`.
  - Implemented: switched initial entorno prefix to `/133` in backend `formatters.py` and frontend `utils/formatters.ts` + `LiveOperationPanel.tsx`, cleaned clothing phrasing (`con vestimenta Negro y rojo (oficial AOD)`).
