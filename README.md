# App de Capacitaciones SST

App web para gestionar capacitaciones de Seguridad y Salud en el Trabajo: el administrador crea
una sesión con contenido y un quiz de 5 preguntas; los asistentes acceden desde su celular por
QR/link, ven el contenido, aprueban el quiz, llenan sus datos y firman en pantalla. Todo se
consolida en un registro exportable a Excel con el formato `FT-SST-02` de la empresa (el mismo
archivo `G-TH-SST 9.00 Registro de Asistencia a Capacitación.xlsx` que está en esta carpeta).

## Stack

- **Backend**: Node.js + Express + `node:sqlite` (el módulo SQLite nativo incluido en Node desde
  la versión 22, sin dependencias que compilar). ExcelJS para exportación, Multer para subida de
  PDF/imágenes, JWT + bcrypt para el login de administrador.
- **Frontend**: React + Vite + TailwindCSS, `react-router-dom`, `react-signature-canvas` para la
  firma táctil.
- Corre en esta computadora, expuesta a internet con un link público fijo vía **Cloudflare
  Tunnel** (gratis) — así cualquier trabajador entra desde su celular sin estar en la misma WiFi.

## Link público (para los trabajadores)

**https://successfully-librarian-handed-projection.trycloudflare.com**

Ese es el link/dominio que deben usar los QR y el botón de WhatsApp. Es gratis y no expira, pero
**depende de que esta computadora esté encendida, conectada a internet, y con estos dos programas
corriendo**. Si reinicias la PC o se cierra alguna ventana, sigue estos pasos para levantarlo todo
de nuevo (puedes pegar cada bloque en una terminal PowerShell distinta):

**Terminal 1 — Backend (sirve la app completa en el puerto 3001):**
```powershell
cd C:\Users\ADMIN\Documents\app-capacitacion-sst\backend
npm start
```

**Terminal 2 — Túnel público (deja esta ventana abierta):**
```powershell
& "C:\Program Files (x86)\cloudflared\cloudflared.exe" tunnel --url http://localhost:3001
```

⚠️ **Importante:** si reinicias el túnel (cierras y vuelves a abrir la Terminal 2), Cloudflare te
dará una **URL nueva y distinta** cada vez (algo como `https://otras-palabras-random.trycloudflare.com`),
y tendrás que actualizar `PUBLIC_BASE_URL` en `backend/.env` con esa nueva URL y volver a generar
los QR desde el panel. Mientras no cierres la Terminal 2, la URL actual (`successfully-librarian-handed-projection.trycloudflare.com`)
se mantiene igual. Si esto se vuelve una molestia frecuente, existe la opción de conseguir un
dominio propio (~$10–15/año) para tener una URL que nunca cambie — avísame si lo quieres y te
ayudo a configurarlo.

## Usuarios y roles

Los usuarios del panel se guardan en la tabla `users` de la base de datos (contraseñas solo como
hash bcrypt). Se gestionan desde **Usuarios** en el menú lateral (solo administradores).

| Rol | Puede |
|---|---|
| **Administrador** | Todo: todas las capacitaciones, gestionar usuarios y descargar el respaldo de datos. |
| **Facilitador** | Crear, editar, abrir/cerrar y exportar **solo sus propias** capacitaciones. |
| **Consulta** | Ver todas las capacitaciones y asistentes y exportar Excel, sin modificar nada. |

- Los permisos los aplica el backend en cada petición (`backend/src/middleware/requireAdmin.js` y
  `backend/src/routes/sessions.routes.js`); el frontend solo oculta lo que no corresponde.
- Desactivar a alguien o cambiarle el rol tiene efecto inmediato, sin esperar a que expire su sesión.
- Nadie puede quitarse su propio rol ni desactivarse, y siempre queda al menos un administrador activo.
- Los usuarios no se borran, se desactivan: así se conserva quién creó cada capacitación.
- Las capacitaciones creadas antes de existir los usuarios aparecen como "Antes de los usuarios" y
  solo las ven el administrador y el rol de consulta.

**Primer administrador:** al arrancar por primera vez con la tabla vacía, el backend crea el usuario
administrador a partir de `ADMIN_USER` y `ADMIN_PASSWORD_HASH` del `.env` (el mismo acceso de
siempre). Después de eso, esas dos variables ya no se usan para entrar: las contraseñas se cambian
desde el panel ("Cambiar mi contraseña" o "Restablecer contraseña" en Usuarios).

## Requisitos

- Node.js 22 o superior (se usó Node 26 al construir esta app). Verifica con `node -v`.
- El celular de cada asistente debe estar conectado **a la misma red WiFi** que la computadora
  donde corres la app.
- **Herramientas de conversión de material** (en Railway/Docker se instalan solas):
  - **LibreOffice** — PowerPoint y Word a PDF.
  - **poppler** (`pdftoppm`) — cada página del PDF a imagen, para verse bien en celular.
    `winget install oschwartz10612.Poppler`
  - **ffmpeg** — comprime los videos a MP4 720p. `winget install Gyan.FFmpeg`

  El backend las busca en el PATH y en las carpetas de winget; si están en otra ruta, defínelas
  en `backend/.env` como `PDFTOPPM_PATH`, `FFMPEG_PATH` y `FFPROBE_PATH`. Para LibreOffice, si migras la app a otra
  computadora, instálalo desde https://www.libreoffice.org/download/download/ (instalador
  estándar, ~300 MB, requiere permisos de administrador) o vía `winget install
  TheDocumentFoundation.LibreOffice`. El backend busca `soffice.exe` en la ruta por defecto de
  Windows (`C:\Program Files\LibreOffice\program\soffice.exe`); si quedó en otra ruta, defínela en
  `backend/.env` como `LIBREOFFICE_PATH`.

## Instalación y ejecución (para seguir editando la app)

Esta sección es solo si tú o alguien más va a **modificar el código**. Para el uso diario con los
trabajadores no hace falta nada de esto — basta con que el backend y el túnel de la sección
anterior sigan corriendo.

Abre **dos terminales**.

**Terminal 1 — Backend**

```bash
cd backend
copy .env.example .env        # en PowerShell: Copy-Item .env.example .env
```

Edita `.env` y define un usuario/clave de administrador. Para generar el hash de la contraseña:

```bash
node -e "console.log(require('bcryptjs').hashSync('TU_CLAVE_AQUI', 10))"
```

Pega ese valor en `ADMIN_PASSWORD_HASH` dentro de `.env`, y ajusta `ADMIN_USER` y `JWT_SECRET`.

```bash
npm install
npm run dev
```

El backend queda en `http://localhost:3001` y en la consola imprime también la IP de tu red WiFi
(por ejemplo `http://192.168.1.55:3001`) — esa IP es la que usarán los celulares.

**Terminal 2 — Frontend**

```bash
cd frontend
npm install
npm run dev
```

El frontend queda en `http://localhost:5173` (y accesible en red vía la misma IP LAN, ya que el
script `dev` usa `--host`). Abre `http://localhost:5173/admin` en tu computadora para entrar al
panel de administrador.

> Los QR generados por la app ya usan automáticamente la IP LAN detectada del backend — no hace
> falta configurar nada más para que los celulares escaneen y entren.

## Material de la capacitación

En el paso 2 ("Material") hay una sola zona para cargarlo; el tipo se detecta solo:

| Lo que subes | Lo que ve el trabajador |
|---|---|
| PowerPoint (.pptx, .ppt, .ppsx, .odp), Word (.docx, .doc, .odt, .rtf) o PDF | Una imagen por página, avanzando con *Siguiente* (mínimo de segundos por página), y un enlace al PDF completo |
| Varias imágenes (JPG, PNG, WEBP) | Diapositivas en ese orden |
| Video (MP4, MOV, AVI, WMV, MKV, WEBM…) | Video MP4 comprimido a 720p, que se reproduce en cualquier celular |
| Enlace de YouTube | Video; se detecta cuándo termina |
| Enlace de Canva, Prezi, Google Slides/Docs/Drive, Genially, Vimeo | La versión "incrustable" del enlace, convertida automáticamente |

- Los documentos y videos se procesan **en segundo plano** (con barra de avance): se puede seguir
  llenando el formulario mientras tanto. Los trabajos se procesan de a uno; si el servidor se
  reinicia a mitad de una conversión, hay que volver a subir el archivo.
- Límites: documentos 100 MB, imágenes 15 MB cada una, videos 500 MB. Se verifica el contenido real
  del archivo, no solo su extensión.
- *Más opciones* conserva el editor anterior: escribir el contenido como texto o elegir el tipo a
  mano. Las capacitaciones creadas antes siguen mostrándose igual.

## Preguntas generadas con IA

En el paso 3 ("Evaluación") y en el detalle de cada capacitación, el botón **Generar preguntas**
envía el material a Claude (modelo `claude-opus-5-5`, de Anthropic) y coloca 5 o 10 preguntas en el
editor, con una breve explicación de por qué cada respuesta es correcta. **Nada se guarda solo:**
el facilitador revisa, corrige y guarda como siempre.

- Qué lee Claude: el PDF del material (incluye PowerPoint y Word ya convertidos), las imágenes de
  las diapositivas o el texto escrito. Los videos y enlaces externos no los puede ver: para esos se
  escribe un resumen en *Notas para la IA*.
- La clave `ANTHROPIC_API_KEY` vive solo en el servidor. Sin ella el botón aparece desactivado.
- Límite: 20 generaciones por usuario y por hora. Cada generación queda en la bitácora.
- La posición de la respuesta correcta se reparte al azar entre A, B, C y D.
- Privacidad: el material de la capacitación sale hacia la API de Anthropic para generar las
  preguntas; no incluye datos de los asistentes.

## Informe de resultados por capacitación

Botón **Informe** en el detalle de cada capacitación (todos los roles; el facilitador solo ve las suyas):

- **Indicadores:** porcentaje de aprobación, nota promedio final y del primer intento, aprobados al
  primer intento e intentos promedio.
- **Participación:** cuántos ingresaron al material, lo terminaron, rindieron, aprobaron y firmaron;
  aprobados, reprobados (3 intentos) y con intentos pendientes.
- **Distribución de notas** y **preguntas más falladas** (porcentaje de error sobre todos los intentos y
  la respuesta incorrecta más elegida). En naranja, las de 40% de error o más.
- **Conclusiones y recomendaciones** automáticas por reglas, editables antes de imprimir. Con
  `ANTHROPIC_API_KEY` configurada, el botón **Redactar con IA** las reescribe con Claude a partir de
  las cifras (sin nombres, cédulas ni firmas; máximo 30 por usuario y hora; queda en la bitácora).
- **Lista de aprobados** con nombre, cargo, nota e intentos, sin cédula ni firma. Quien reprueba no
  llega a registrarse, por eso solo se cuenta.
- **PDF:** botón *Descargar PDF* → *Guardar como PDF*. La hoja de impresión está diseñada para A4.

Si se cambian las preguntas después de que alguien rindió, los intentos con otra cantidad de
preguntas se excluyen del análisis por pregunta y el informe lo advierte. Si se cambia el texto de
una pregunta sin cambiar la cantidad, las cifras mezclan ambas versiones.

## Formato del registro por empresa

En **Empresas → Formato del registro** (solo administrador) se configura el logo (PNG/JPG, 2 MB), el
código, la versión, la fecha del formato, el título, el sistema de gestión y hasta 8 campos adicionales:
los que llena el facilitador en cada capacitación (salen antes de la lista de asistentes, pueden ser
obligatorios) y los de valor fijo (salen al pie, p. ej. Aprobado por). Cada capacitación guarda una copia
del formato al crearse: si la empresa cambia de versión, los registros anteriores conservan la suya; el
detalle ofrece "Usar el formato vigente". Sin empresa o sin formato, el Excel es el genérico de siempre.

## Flujo de uso

1. En `/admin`, inicia sesión con el usuario/clave que configuraste en `.env`.
2. Crea una nueva sesión: encabezado (ciudad, lugar, fecha, actividad realizada, temas), el
   material de la capacitación (video/enlace/texto/imágenes) y las 5 preguntas del quiz.
3. Entra al detalle de la sesión para ver el QR/link — compártelo o proyéctalo para que los
   asistentes lo escaneen desde su celular.
4. Los asistentes completan el flujo (contenido → quiz → datos → firma) desde su navegador móvil.
5. En el panel verás la lista de asistentes en vivo (se actualiza cada 5s) y puedes exportar el
   Excel en cualquier momento con el botón "Exportar Excel".

## Limitaciones conocidas (decisiones de diseño, no bugs)

- **"100% del contenido visto" no se puede verificar de forma perfecta** para enlaces externos
  (Drive, OneDrive, Vimeo, Canva, Prezi, Slides) por restricciones de seguridad de los navegadores
  entre sitios (cross-origin). Para YouTube sí se detecta la reproducción real (API oficial de
  YouTube). Para el resto de enlaces, y para texto/imágenes, se usa un temporizador mínimo
  validado también en el backend (no solo visual) como mecanismo razonable de control. Está
  documentado con detalle en `backend/src/routes/content.routes.js`.
- **El asistente no tiene cuenta/login** — se identifica con un token aleatorio guardado en el
  navegador (`sessionStorage`) mientras dura su sesión de capacitación, usado para contar sus 3
  intentos de quiz. Borrar el storage del navegador técnicamente reinicia ese conteo. Para una
  herramienta interna de asistencia esto es razonable; una defensa 100% a prueba de trampas
  requeriría cuentas de usuario.
- La subida de video como archivo (`.mp4`) no está incluida en esta iteración — el material tipo
  "video" funciona únicamente con enlaces (YouTube, Vimeo, Drive, OneDrive, etc.), según lo
  acordado.
- El botón "Generar preguntas con IA" no está incluido en esta iteración (requiere tu propia API
  key de Anthropic); las 5 preguntas se crean y editan manualmente en el panel.
- **Presentaciones de PowerPoint (`.pptx`)**: en el material tipo "Texto / documento" puedes subir
  un `.pptx` además de un PDF — el backend lo convierte automáticamente a PDF con LibreOffice y se
  visualiza igual que un PDF subido (con el mismo bloqueo por tiempo mínimo antes de continuar).
  La conversión puede tardar varios segundos según el tamaño del archivo; el panel muestra
  "Convirtiendo PowerPoint a PDF…" mientras tanto.

## Seguridad

Medidas activas (backend en `backend/src/middleware/security.js` y `backend/src/services/validation.js`):

- **Inyección SQL:** todas las consultas usan parámetros (`?` / `@campo`), nunca texto concatenado.
- **Fuerza bruta en el login:** máximo 5 intentos fallidos por IP cada 15 minutos (los exitosos
  no cuentan). Las rutas públicas de los asistentes tienen un límite amplio (300 solicitudes por
  minuto por IP) para frenar abusos automatizados sin afectar a un grupo grande en la misma WiFi.
- **Cabeceras de seguridad (helmet):** Content-Security-Policy, protección anti-clickjacking
  (`frame-ancestors 'self'`), HSTS, `nosniff` y Referrer-Policy. La CSP permite YouTube, Google
  Fonts y enlaces `https` incrustados (Drive, OneDrive, Canva, Prezi…) para el material.
- **CORS restringido:** solo el propio dominio (`PUBLIC_BASE_URL`) y, si se necesitan, los de
  `CORS_ORIGINS`.
- **CSRF:** no aplica: la sesión del administrador viaja en la cabecera `Authorization` (no en
  cookies), así que otro sitio no puede hacer peticiones en su nombre.
- **XSS:** React escapa todo el texto; no se usa `dangerouslySetInnerHTML`. Los enlaces de material
  solo aceptan `http(s)://` (se rechazan `javascript:` y `data:`) y los archivos solo rutas
  `/uploads/<nombre-generado>`.
- **Validación en backend:** largos máximos de nombre/cargo (120), textos de sesión y preguntas,
  firma (≤ 1,5 MB), formato del token del participante y cuerpo JSON ≤ 2 MB.
- **Errores:** los errores internos responden "Error interno del servidor" sin revelar detalles;
  el detalle queda solo en el log.
- **Usuarios y roles:** contraseñas con hash bcrypt (costo 12, mínimo 10 caracteres), permisos
  verificados en el backend en cada petición, token de sesión de 12 horas. Ver "Usuarios y roles".
- **`.env` nunca se sube a GitHub** (está en `backend/.gitignore`).

Pendiente: actualizar `exceljs`, `uuid`, `react-router-dom` y `vite` a sus versiones mayores para
cerrar las alertas de `npm audit` restantes.

## Protección de datos personales (LOPDP)

Medidas técnicas para cumplir lo básico de la Ley Orgánica de Protección de Datos Personales.
**No sustituyen la revisión de un abogado** (política de privacidad formal, registro de
actividades de tratamiento, contratos de encargo con las empresas cliente, etc.).

- **Cifrado de cédulas y firmas** (AES-256-GCM, `backend/src/services/crypto.service.js`). Se
  activa definiendo `DATA_ENCRYPTION_KEY` en el servidor; al arrancar con la clave, los registros
  existentes se cifran automáticamente. Un respaldo o una copia de `app.db` no muestra esos datos
  sin la clave. **Si la clave se pierde, esos datos no se pueden recuperar.**
- **Minimización:** el celular del asistente nunca recibe de vuelta la cédula ni la firma; el panel
  muestra la cédula enmascarada (`17******65`) y no descarga firmas. Los datos completos solo
  salen en el Excel oficial.
- **Consentimiento:** antes de firmar, el asistente lee un aviso de privacidad (responsable,
  datos, finalidad, derechos y contacto) y debe aceptarlo; se guarda fecha y versión del aviso
  (`AVISO_PRIVACIDAD_VERSION` en `attendees.routes.js`; súbela si cambias el texto del aviso).
- **Derechos del titular:** en el detalle de la capacitación, el lápiz de cada asistente permite
  **corregir** nombre, cédula o cargo, o **eliminar** su registro (con sus intentos y progreso).
- **Bitácora:** exportaciones de Excel, descargas de respaldo, correcciones y eliminaciones de
  asistentes, y cambios de usuarios y empresas quedan registrados (menú *Protección de datos*,
  solo administrador).
- **Respaldo automático diario** en `<STORAGE_DIR>/data/respaldos` (14 días por defecto). Está en el
  mismo volumen que la base: descarga además una copia manual y guárdala fuera del servidor.
- **Empresas:** cada capacitación puede asignarse a una empresa cliente (menú *Empresas*). Su
  nombre y contacto de privacidad aparecen en el aviso del asistente, y el panel filtra por empresa.
  Solo el equipo propio ingresa al panel; el facilitador sigue viendo solo sus capacitaciones.

## Estructura del proyecto

```
backend/    API REST (Express) + SQLite + exportación Excel
frontend/   Panel de administrador + flujo del asistente (React + Vite)
```

Cada carpeta tiene su propio `package.json`; instala y corre cada una por separado como se indicó
arriba.
