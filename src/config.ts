import path from 'path'
import os from 'os'
import 'dotenv/config'

export const config = {
  // Puerto en el que escucha el daemon
  port: Number(process.env.DAEMON_PORT) || 7821,

  // NUNCA 0.0.0.0 — solo loopback
  host: process.env.DAEMON_HOST || '127.0.0.1',

  // Ruta donde se almacena el token de autenticación
  tokenFilePath: process.env.TOKEN_FILE_PATH
    ? process.env.TOKEN_FILE_PATH.replace(/^~/, os.homedir())
    : path.join(os.homedir(), '.mservices', 'daemon.token'),

  logLevel: process.env.LOG_LEVEL || 'info',
}
