# µServices.dev — Local Daemon

Proceso Node.js que corre en background en la máquina del estudiante y expone operaciones de sistema de archivos y terminal real mediante WebSocket en `ws://127.0.0.1:7821`.

---

## Requisitos previos

### Node.js
Node.js 18 o superior.

### node-pty (compilación nativa)

`node-pty` requiere herramientas de compilación nativas del sistema operativo para construir sus módulos binarios.

**Windows**
```
npm install --global --production windows-build-tools
```
O instala manualmente Visual Studio Build Tools 2019+ y Python 3.

**macOS**
```
xcode-select --install
```

**Ubuntu / Debian**
```
sudo apt-get install -y build-essential python3
```

---

## Instalación

```bash
# Desde el directorio raíz del proyecto
cd daemon
npm install
```

---

## Uso

### Modo desarrollo (con recarga automática)
```bash
npm run dev
```

### Modo producción
```bash
npm run build
npm start
```

---

## Verificar que está corriendo

```bash
curl http://127.0.0.1:7821/health
# {"status":"ok","version":"1.0.0"}
```

---

## Configuración

Copia `.env.example` a `.env` y ajusta los valores:

```bash
cp .env.example .env
```

| Variable          | Por defecto                        | Descripción                              |
|-------------------|------------------------------------|------------------------------------------|
| `DAEMON_PORT`     | `7821`                             | Puerto en el que escucha el daemon       |
| `DAEMON_HOST`     | `127.0.0.1`                        | Interfaz de red (no cambiar a 0.0.0.0)  |
| `TOKEN_FILE_PATH` | `~/.mservices/daemon.token`        | Ruta donde se guarda el token de sesión  |
| `LOG_LEVEL`       | `info`                             | Verbosidad del log                       |

---

## Protocolo WebSocket

Conecta con `ws://127.0.0.1:7821?token=<TOKEN>`.

El token se obtiene del archivo `~/.mservices/daemon.token` o via HTTP:

```bash
curl http://127.0.0.1:7821/daemon-token
# {"token":"...","port":7821}
```

Todos los mensajes son JSON con campo `id` (correlación request/response) y `type`.

### Operaciones disponibles

| type           | Descripción                          |
|----------------|--------------------------------------|
| `ping`         | Comprobación de latencia             |
| `fs:list`      | Lista un directorio (hasta 3 niveles)|
| `fs:read`      | Lee un archivo (máx 5 MB)           |
| `fs:write`     | Escribe/crea un archivo              |
| `fs:mkdir`     | Crea un directorio                   |
| `fs:delete`    | Elimina archivo o directorio         |
| `fs:rename`    | Renombra o mueve                     |
| `fs:watch`     | Observa cambios en un directorio     |
| `fs:unwatch`   | Deja de observar                     |
| `term:create`  | Abre una sesión de terminal PTY      |
| `term:input`   | Envía texto a la terminal            |
| `term:resize`  | Redimensiona la terminal             |
| `term:kill`    | Cierra una sesión de terminal        |
| `editor:open`  | Abre un archivo en un editor externo |

---

## Seguridad

- El daemon **solo escucha en `127.0.0.1`** — nunca en `0.0.0.0`.
- Toda conexión WebSocket requiere el token de sesión generado al iniciar.
- Las rutas de sistema (`/etc`, `/sys`, `/proc`, `C:\Windows`, etc.) están bloqueadas.
- El token rota en cada arranque del daemon.
- El archivo del token se crea con permisos `600` (solo el propietario puede leerlo).
- El daemon no tiene acceso a internet — opera exclusivamente de forma local.
