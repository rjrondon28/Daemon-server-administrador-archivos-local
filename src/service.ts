#!/usr/bin/env node
/**
 * Cross-platform startup-service installer for the µServices.dev daemon.
 *
 * Windows : HKCU\Software\Microsoft\Windows\CurrentVersion\Run  (no admin needed)
 * macOS   : ~/Library/LaunchAgents/dev.mservices.daemon.plist
 * Linux   : ~/.config/systemd/user/mservices-daemon.service
 *
 * Usage (run from daemon/ directory after `npm run build`):
 *   tsx src/service.ts install
 *   tsx src/service.ts uninstall
 *   tsx src/service.ts status
 */

import { execSync } from 'child_process'
import * as fs from 'fs'
import * as path from 'path'
import * as os from 'os'
import chalk from 'chalk'

const ACTION   = (process.argv[2] ?? 'status') as 'install' | 'uninstall' | 'status'
const SVC_NAME = 'mservices-daemon'
const SVC_DISP = 'µServices.dev Daemon'

// Paths — __dirname = daemon/src when running via tsx; daemon/dist when compiled
const daemonRoot = path.resolve(__dirname, '..')
const entryPoint = path.join(daemonRoot, 'dist', 'index.js')
const nodeExec   = process.execPath               // absolute path to current node binary
const logDir     = path.join(os.homedir(), '.mservices')

// ── Windows ───────────────────────────────────────────────────────────────────

function winInstall(): void {
  // Escape backslashes for the registry value
  const cmd = `"${nodeExec}" "${entryPoint}"`
  execSync(
    `reg add "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run" /v "${SVC_NAME}" /t REG_SZ /d "${cmd.replace(/\\/g, '\\\\')}" /f`,
    { stdio: 'inherit' }
  )
  console.log(chalk.green(`✓ Daemon registrado en HKCU\\Run`))
  console.log(chalk.gray(`  Se iniciará automáticamente al iniciar sesión en Windows.`))
  console.log(chalk.gray(`  Para iniciarlo ahora mismo sin reiniciar, ejecuta: npm run dev --prefix ./daemon`))
}

function winUninstall(): void {
  try {
    execSync(
      `reg delete "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run" /v "${SVC_NAME}" /f`,
      { stdio: 'inherit' }
    )
    console.log(chalk.green(`✓ Daemon eliminado del inicio de Windows`))
  } catch {
    console.log(chalk.yellow(`  El daemon no estaba registrado.`))
  }
}

function winStatus(): boolean {
  try {
    execSync(
      `reg query "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run" /v "${SVC_NAME}"`,
      { stdio: 'pipe' }
    )
    return true
  } catch {
    return false
  }
}

// ── macOS ─────────────────────────────────────────────────────────────────────

const PLIST_DIR  = path.join(os.homedir(), 'Library', 'LaunchAgents')
const PLIST_PATH = path.join(PLIST_DIR, 'dev.mservices.daemon.plist')

function macInstall(): void {
  fs.mkdirSync(PLIST_DIR,  { recursive: true })
  fs.mkdirSync(logDir,     { recursive: true })
  fs.writeFileSync(PLIST_PATH, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>dev.mservices.daemon</string>
  <key>ProgramArguments</key>
  <array>
    <string>${nodeExec}</string>
    <string>${entryPoint}</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <false/>
  <key>StandardOutPath</key>
  <string>${logDir}/daemon.log</string>
  <key>StandardErrorPath</key>
  <string>${logDir}/daemon-error.log</string>
</dict>
</plist>`)
  try {
    execSync(`launchctl load "${PLIST_PATH}"`, { stdio: 'inherit' })
  } catch {
    // launchctl load may warn if already loaded — not fatal
  }
  console.log(chalk.green(`✓ Daemon registrado como LaunchAgent`))
  console.log(chalk.gray(`  Plist: ${PLIST_PATH}`))
  console.log(chalk.gray(`  Logs:  ${logDir}/daemon.log`))
}

function macUninstall(): void {
  if (fs.existsSync(PLIST_PATH)) {
    try { execSync(`launchctl unload "${PLIST_PATH}"`, { stdio: 'pipe' }) } catch {}
    fs.unlinkSync(PLIST_PATH)
    console.log(chalk.green(`✓ Daemon eliminado del inicio de macOS`))
  } else {
    console.log(chalk.yellow(`  El daemon no estaba registrado.`))
  }
}

function macStatus(): boolean {
  return fs.existsSync(PLIST_PATH)
}

// ── Linux (systemd user) ──────────────────────────────────────────────────────

const SYSTEMD_DIR     = path.join(os.homedir(), '.config', 'systemd', 'user')
const SYSTEMD_SERVICE = path.join(SYSTEMD_DIR, `${SVC_NAME}.service`)

function linuxInstall(): void {
  fs.mkdirSync(SYSTEMD_DIR, { recursive: true })
  fs.writeFileSync(SYSTEMD_SERVICE, `[Unit]
Description=${SVC_DISP}
After=network.target

[Service]
ExecStart=${nodeExec} ${entryPoint}
Restart=on-failure
RestartSec=5

[Install]
WantedBy=default.target
`)
  execSync(`systemctl --user daemon-reload`,          { stdio: 'inherit' })
  execSync(`systemctl --user enable ${SVC_NAME}`,     { stdio: 'inherit' })
  execSync(`systemctl --user start  ${SVC_NAME}`,     { stdio: 'inherit' })
  console.log(chalk.green(`✓ Daemon registrado como servicio systemd (usuario)`))
  console.log(chalk.gray(`  Logs: journalctl --user -u ${SVC_NAME} -f`))
}

function linuxUninstall(): void {
  try { execSync(`systemctl --user stop    ${SVC_NAME}`, { stdio: 'pipe' }) } catch {}
  try { execSync(`systemctl --user disable ${SVC_NAME}`, { stdio: 'pipe' }) } catch {}
  if (fs.existsSync(SYSTEMD_SERVICE)) {
    fs.unlinkSync(SYSTEMD_SERVICE)
    try { execSync(`systemctl --user daemon-reload`, { stdio: 'pipe' }) } catch {}
  }
  console.log(chalk.green(`✓ Daemon eliminado del inicio de Linux`))
}

function linuxStatus(): boolean {
  return fs.existsSync(SYSTEMD_SERVICE)
}

// ── Dispatcher ────────────────────────────────────────────────────────────────

const plat = process.platform

function banner(msg: string) {
  console.log(chalk.cyan(`\n${SVC_DISP} — Servicio de inicio automático`))
  console.log(chalk.gray('──────────────────────────────────────────'))
  if (msg) console.log(msg)
}

if (ACTION === 'install') {
  if (!fs.existsSync(entryPoint)) {
    console.error(chalk.red(`\n✗ No se encontró el build compilado: ${entryPoint}`))
    console.error(chalk.gray(`  Ejecuta primero: npm run build --prefix ./daemon`))
    process.exit(1)
  }
  banner(chalk.cyan('Registrando daemon como servicio de inicio...'))
  if (plat === 'win32')       winInstall()
  else if (plat === 'darwin') macInstall()
  else                        linuxInstall()

} else if (ACTION === 'uninstall') {
  banner(chalk.yellow('Eliminando daemon del inicio automático...'))
  if (plat === 'win32')       winUninstall()
  else if (plat === 'darwin') macUninstall()
  else                        linuxUninstall()

} else {
  // status
  const registered =
    plat === 'win32'   ? winStatus() :
    plat === 'darwin'  ? macStatus() :
    linuxStatus()
  banner('')
  if (registered) {
    console.log(chalk.green(`  ✓ Daemon configurado — se inicia automáticamente al encender la PC`))
    console.log(chalk.gray(`  Para desactivarlo: npm run daemon:uninstall`))
  } else {
    console.log(chalk.yellow(`  ○ Daemon NO configurado — debes iniciarlo manualmente`))
    console.log(chalk.gray(`  Para activar el inicio automático: npm run daemon:install`))
  }
}
