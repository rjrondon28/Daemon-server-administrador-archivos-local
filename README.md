# µServices.dev — Daemon local

> Servicio en segundo plano que conecta el IDE web de µServices.dev con tu sistema de archivos y terminal local.

---

## ¿Qué es?

El **daemon** es un servidor Node.js ligero que corre en tu máquina y expone una API WebSocket en `ws://127.0.0.1:7821`. Permite que el IDE web acceda a tus archivos locales y ejecute comandos en una terminal real — todo de forma local y privada.

**Sin el daemon**, el IDE funciona con IA, skills y agentes. **Con el daemon**, además puedes:

- Leer y escribir archivos de tu disco
- Ejecutar comandos en terminal real (bash, PowerShell, cmd)
- Sincronizar proyectos en tiempo real
- Ver cambios de archivos en vivo (file watcher)

---

## Instalación rápida (usuarios de µServices.dev)

### Windows

Descarga y ejecuta el instalador desde el IDE:

```
µServices.dev → Configuración → Daemon → Instalar daemon
```

O directamente desde el IDE web cuando aparezca el banner de instalación.

El instalador:
1. Verifica que Node.js esté instalado
2. Clona este repositorio y extrae el daemon
3. Compila el proyecto (`npm install && npm run build`)
4. Registra el daemon para que inicie automáticamente con Windows (sin ventana)

### macOS / Linux

Ejecuta en una terminal:

```bash
bash <(curl -sL https://raw.githubusercontent.com/rjrondon28/code-Generator-students/main/public/installers/install-daemon.sh)
```

---

## Instalación manual (desarrolladores)

### Requisitos

- **Node.js** 18 LTS o superior
- **npm** 9+

### Pasos

```bash
git clone https://github.com/rjrondon28/Daemon-server-administrador-archivos-local.git
cd Daemon-server-administrador-archivos-local
npm install
npm run build
npm start
```

### Verificar que está activo

```bash
curl http://127.0.0.1:7821/health
# Respuesta esperada: {"status":"ok","version":"1.0.0"}
```

---

## Configuración

Copia `.env.example` a `.env` y ajusta los valores si necesitas personalizar el puerto o la ruta del token:

| Variable          | Por defecto                  | Descripción                             |
|-------------------|------------------------------|-----------------------------------------|
| `DAEMON_PORT`     | `7821`                       | Puerto en el que escucha el daemon      |
| `DAEMON_HOST`     | `127.0.0.1`                  | Interfaz de red (no cambiar a `0.0.0.0`) |
| `TOKEN_FILE_PATH` | `~/.mservices/daemon.token`  | Ruta del archivo de token de sesión     |
| `LOG_LEVEL`       | `info`                       | Verbosidad del log                      |

---

## Comandos disponibles

| Comando         | Descripción                              |
|-----------------|------------------------------------------|
| `npm run dev`   | Modo desarrollo con recarga automática   |
| `npm run build` | Compila TypeScript a `dist/`             |
| `npm start`     | Inicia el daemon compilado               |

---

## Protocolo WebSocket

Conecta a `ws://127.0.0.1:7821?token=<TOKEN>`.

El token se genera al iniciar el daemon y se guarda en `~/.mservices/daemon.token`. También se puede obtener via HTTP:

```bash
curl http://127.0.0.1:7821/daemon-token
# {"token":"...","port":7821}
```

Todos los mensajes son JSON con campo `id` (correlación request/response) y `type`.

### Operaciones soportadas

| type           | Descripción                           |
|----------------|---------------------------------------|
| `ping`         | Comprobación de latencia              |
| `fs:list`      | Lista un directorio (hasta 3 niveles) |
| `fs:read`      | Lee un archivo (máx. 5 MB)            |
| `fs:write`     | Escribe o crea un archivo             |
| `fs:mkdir`     | Crea un directorio                    |
| `fs:delete`    | Elimina archivo o directorio          |
| `fs:rename`    | Renombra o mueve                      |
| `fs:watch`     | Observa cambios en un directorio      |
| `fs:unwatch`   | Deja de observar                      |
| `term:create`  | Abre una sesión de terminal PTY       |
| `term:input`   | Envía texto a la terminal             |
| `term:resize`  | Redimensiona la terminal              |
| `term:kill`    | Cierra una sesión de terminal         |
| `editor:open`  | Abre un archivo en un editor externo  |

---

## Seguridad

- El daemon **solo escucha en `127.0.0.1`** — nunca accesible desde internet ni desde otras máquinas en la red.
- Toda conexión WebSocket requiere el token de sesión, que **rota en cada arranque**.
- Las rutas del sistema (`/etc`, `/sys`, `/proc`, `C:\Windows`, etc.) están bloqueadas por el servidor.
- El archivo de token se crea con permisos `600` — solo el usuario propietario puede leerlo.
- El daemon no realiza ninguna conexión saliente a internet.

---

## Proyecto principal

Este daemon forma parte de **µServices.dev**, una plataforma educativa de IDE web con IA para estudiantes de programación.

El repositorio del proyecto principal es privado. Puedes solicitar acceso directamente en GitHub:

👉 [Solicitar acceso al proyecto — github.com/rjrondon28/code-Generator-students](https://github.com/rjrondon28/code-Generator-students)

Haz clic en **"Request access"** en esa página y el administrador revisará tu solicitud.

---

## Compatibilidad

| Sistema operativo | Versión mínima                              |
|-------------------|---------------------------------------------|
| Windows           | 10 / 11                                     |
| macOS             | 12 Monterey o superior                      |
| Linux             | Ubuntu 18+, Fedora 29+, Debian 10+ (systemd) |

---

## Licencia

Uso educativo — µServices.dev © 2024-2026
