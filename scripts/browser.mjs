import { spawn } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'

function browserPath() {
  const { CHROME_PATH, ProgramFiles, LOCALAPPDATA } = process.env
  const roots = [ProgramFiles, process.env['ProgramFiles(x86)'], LOCALAPPDATA].filter(Boolean)
  const file = [
    CHROME_PATH,
    ...roots.map(root => join(root, 'Google/Chrome/Application/chrome.exe')),
    ...roots.map(root => join(root, 'Microsoft/Edge/Application/msedge.exe')),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/microsoft-edge',
  ].find(path => path && existsSync(path))
  if (!file) throw new Error('Set CHROME_PATH to an installed Chrome or Edge executable.')
  return file
}

/**
 * Open an isolated headless tab. send() returns the CDP result for that tab.
 * on() receives event params and returns an unsubscribe function.
 *
 * const browser = await launch()
 * try {
 *   browser.on('Page.loadEventFired', () => console.log('Loaded'))
 *   await browser.send('Page.enable')
 *   await browser.send('Page.navigate', { url: 'http://localhost:5173/' })
 * } finally { await browser.close() }
 */
export async function launch({ disableWebGL = false } = {}) {
  const executable = browserPath()
  const temp = resolve(tmpdir())
  const prefix = 'portfolio-browser-'
  const profile = await mkdtemp(join(temp, prefix))
  const events = new EventEmitter()
  const pending = new Map()
  let child, stopped, closing, sessionId, failure
  let serial = 0, buffer = '', diagnostics = ''

  function fail(error) {
    failure ??= error
    for (const request of pending.values()) request.reject(failure)
    pending.clear()
  }

  function send(method, params = {}, frameSession = sessionId) {
    if (failure) return Promise.reject(failure)
    const id = ++serial
    const target = /^(Browser|Target)\./.test(method) ? undefined : frameSession
    return new Promise((resolve, reject) => {
      const message = JSON.stringify({ id, method, params, sessionId: target })
      const timer = setTimeout(() => {
        pending.delete(id)
        reject(new Error(`Timed out waiting for ${method}. ${diagnostics}`))
      }, 30_000)
      pending.set(id, {
        resolve(result) { clearTimeout(timer); resolve(result) },
        reject(error) { clearTimeout(timer); reject(error) },
        method,
      })
      child.stdio[3].write(message + '\0')
    })
  }

  // Chrome's debugging pipe sends NUL-delimited JSON, sometimes split across reads.
  function receive(chunk) {
    buffer += chunk
    let end
    while ((end = buffer.indexOf('\0')) !== -1) {
      const msg = JSON.parse(buffer.slice(0, end))
      buffer = buffer.slice(end + 1)
      const request = pending.get(msg.id)
      if (request) {
        pending.delete(msg.id)
        if (msg.error) request.reject(new Error(`${request.method} failed with ${msg.error.message}`))
        else request.resolve(msg.result)
      } else if (msg.method) {
        events.emit(msg.method, msg.params)
      }
    }
  }

  async function teardown() {
    if (child && stopped) {
      const timer = setTimeout(() => child.kill(), 3000)
      if (!failure) void send('Browser.close').catch(() => {})
      await stopped
      clearTimeout(timer)
    }
    if (dirname(resolve(profile)) !== temp || !basename(profile).startsWith(prefix)) {
      throw new Error('Unexpected temporary browser profile path.')
    }
    await rm(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 })
  }
  const close = () => closing ??= teardown()

  try {
    child = spawn(executable, [
      ...(disableWebGL ? ['--disable-webgl'] : []),
      '--headless=new', '--remote-debugging-pipe', `--user-data-dir=${profile}`,
      '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
      '--disable-component-update', '--disable-extensions', '--disable-sync', 'about:blank',
    ], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] })
    stopped = new Promise(done => child.once('close', (code, signal) => {
      fail(new Error(`Browser exited (${signal ?? code}). ${diagnostics}`))
      done()
    }))
    child.on('error', fail)
    child.stderr.setEncoding('utf8').on('data', text => { diagnostics = (diagnostics + text).slice(-1500) })
    child.stdio[3].on('error', fail)
    child.stdio[4].on('error', fail).setEncoding('utf8').on('data', receive)

    const { targetInfos } = await send('Target.getTargets')
    const page = targetInfos.find(t => t.type === 'page' && t.url === 'about:blank')
      ?? await send('Target.createTarget', { url: 'about:blank' })
    const attached = await send('Target.attachToTarget', { targetId: page.targetId, flatten: true })
    sessionId = attached.sessionId
    return {
      send, close,
      on(method, handler) {
        events.on(method, handler)
        return () => events.off(method, handler)
      },
    }
  } catch (error) {
    await close()
    throw error
  }
}
