# Angels of Death (AOD) — Plataforma Operativa

Plataforma web en **Django + React (TypeScript)** conectada a **Discord** para la gestión operativa de actos delictuales y emisión de bitácoras formales de **Angels of Death (AOD)** en **La Nación Roleplay (GTA V)**.

## Funcionalidades principales

1. **Autenticación con Discord OAuth2 (Paso 1):**
   - Valida pertenencia al servidor interno de **Angels of Death** (`1572216667205804065`).
   - Asigna permisos de administrador al usuario propietario (`563180352911310853`).
   - Guarda referencia del servidor **La Nación Roleplay OD** (`1491970695306149898`).
   - Incluye modo de desarrollo local (`ALLOW_DEV_AUTH=True`, únicamente activo cuando `DJANGO_DEBUG=True`) para pruebas inmediatas antes de cargar credenciales OAuth2.
2. **Sección de Acto Delictual en vivo:**
   - Creación del entorno del delito (tipo de delito, cantidad de integrantes, **apodos de los integrantes**, color de vestimenta, modelo del vehículo, color de la camioneta/vehículo y CP de la ubicación) con generación lista para copiar de `/entorno`.
   - **Cronómetro automático persistente** al enviar el entorno inicial.
   - Carga en tiempo real de **artículos entregados por el delito** (con edición de cantidades).
   - **Panel paralelo opcional de `/133`** indicando que los sujetos descendieron del vehículo y comenzarán a abatir oficiales (puede utilizarse o no, registrando hora de activación).
   - Botón **«Delito terminado»** con modal de cierre: resultado (exitoso/fallido), motivo (*Ganaron la riña*, *Escaparon de la persecución*, *Resultaron abatidos*, *Sin presencia policial*, *Otro*), presencia policial (`D.I.P.` / `P.N.`), cálculo de **dinero sucio del dealer y cantidad correspondiente**, carga de imágenes de evidencia y generación de **Bitácora Oficial Formal** (formato Oficial o Banner ASCII AOD).
3. **Publicación automática a Discord (Paso 2 — Webhooks y Bot):**
   - Panel de administración para configurar uno o múltiples destinos en Discord (**Webhook** o **Bot + Channel ID**) para AOD interno (`1572216667205804065`) y/o La Nación RP OD (`1491970695306149898`).
   - Envío directo de la bitácora formal con **imágenes adjuntas**, verificación de conexión y reenvío desde el historial.

---

## Puesta en marcha local

### 1. Backend (Django)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
python manage.py migrate
python manage.py runserver 8000
```

### 2. Frontend (React + Vite)

En otra terminal:

```powershell
cd frontend
npm install
npm run dev
```

Abre `http://localhost:5173`. Mientras no cargues credenciales de Discord OAuth2, podrás ingresar con el **Modo desarrollo local** usando tu apodo e ID `563180352911310853` (con rol de Administrador AOD).

---

## Configuración de Discord

### Paso 1: Activar Login con Discord OAuth2

1. Entra al [Discord Developer Portal](https://discord.com/developers/applications) y crea una aplicación (ej. `Angels of Death Operativo`).
2. Ve a **OAuth2 → General → Redirects** y agrega:
   ```text
   http://localhost:8000/api/auth/discord/callback/
   ```
3. Copia el **Client ID** y **Client Secret** en `backend/.env`:
   ```env
   DISCORD_CLIENT_ID=tu_client_id
   DISCORD_CLIENT_SECRET=tu_client_secret
   DISCORD_REDIRECT_URI=http://localhost:8000/api/auth/discord/callback/
   DISCORD_AOD_GUILD_ID=1572216667205804065
   DISCORD_NACION_RP_GUILD_ID=1491970695306149898
   DISCORD_ADMIN_USER_IDS=563180352911310853,1095390976446578829
   ```
4. Reinicia Django y presiona **«Iniciar sesión con Discord»**.
5. En producción, configura `DJANGO_DEBUG=False` y `ALLOW_DEV_AUTH=False`.

### Paso 2: Conectar canal de Bitácoras y sincronizar integrantes de AOD

- **Opción recomendada para sincronizar todos los integrantes + enviar al canal `1509715831066722544` (Bot de Discord):**
  1. En el [Discord Developer Portal](https://discord.com/developers/applications) abre tu app → menú **Bot** → copia el **Token** (`Reset Token`) y pégalo en `DISCORD_BOT_TOKEN`.
  2. En esa misma página de **Bot**, activa el switch **Server Members Intent** (*Privileged Gateway Intents*) y guarda cambios.
  3. En **OAuth2 → URL Generator**, marca `bot` y permisos `View Channels`, `Send Messages` y `Attach Files`, abre la URL generada e invita el bot al servidor interno de **Angels of Death** (`1572216667205804065`).
  4. El canal `1509715831066722544` (`Bitácoras AOD (Oficial)`) queda preconfigurado automáticamente y todos los integrantes del servidor aparecerán disponibles al crear un acto delictual.
- **Opción alternativa adicional (Webhook):**
  1. En Discord ve al canal de bitácoras → **Editar canal → Integraciones → Webhooks → Nuevo Webhook → Copiar URL del Webhook**.
  2. Dentro de la plataforma web, abre la pestaña **Discord**, agrega el Webhook y pulsa **«Probar conexión»**.

---

## Despliegue en servidor con Docker Compose

1. Copia la plantilla de producción y completa tus variables reales (dominio, `DJANGO_SECRET_KEY`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`):
   ```bash
   cp backend/.env.production.example backend/.env
   ```
2. Levanta los contenedores (Django + Gunicorn en `backend`, React + Nginx en `frontend` con volúmenes persistentes para SQLite, `/media` y `/static`):
   ```bash
   docker compose up -d --build
   ```
3. Si necesitas exponer otro puerto (por ejemplo `8080` detrás de Nginx/Caddy/Traefik en el host):
   ```bash
   APP_PORT=8080 docker compose up -d --build
   ```

---

## Pruebas automatizadas

```powershell
# Backend (Django)
backend\.venv\Scripts\python.exe backend\manage.py test accounts operations -v 2

# Frontend (Vitest + TypeScript build)
npm --prefix frontend test
npm --prefix frontend run build
```
