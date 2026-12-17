import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { Script } from 'node:vm'

const repo = 'sywyyhykkk/uigly'
const localSource = process.env.UIGLY_SOURCE_DIR
const output = new URL('../server/api/uigly.get.ts', import.meta.url)
const marker = new URL('../public/uigly-release.txt', import.meta.url)
const KiB = 1024
let remaining = 5 * 1024 * KiB

async function download(url, headers = {}) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(15000), redirect: 'error' })
  if (!response.ok || !response.body) throw new Error(`Could not read UIgly ${url}: HTTP ${response.status}`)
  return response.body
}

async function boundedText(stream, path, limit) {
  const chunks = []
  for await (const chunk of stream) {
    limit -= chunk.length
    remaining -= chunk.length
    if (limit < 0 || remaining < 0) throw new Error(`UIgly size limit exceeded at ${path}`)
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

async function resolveRevision() {
  if (localSource) return 'local'
  if (process.env.UIGLY_REVISION !== undefined) {
    if (!/^[a-f0-9]{40}$/.test(process.env.UIGLY_REVISION)) throw new Error('Invalid UIgly commit')
    return process.env.UIGLY_REVISION
  }
  const stream = await download(`https://api.github.com/repos/${repo}/commits/main`, {
    Accept: 'application/vnd.github.sha',
  })
  const sha = (await boundedText(stream, 'revision', 128)).trim()
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('Invalid UIgly commit')
  return sha
}

const revision = await resolveRevision()
async function readSource(path) {
  const stream = localSource
    ? createReadStream(resolve(localSource, path))
    : await download(`https://raw.githubusercontent.com/${repo}/${revision}/${path}`)
  return boundedText(stream, path, 256 * KiB)
}

const catalog = JSON.parse(await readSource('templates/catalog.json'))
if (!Array.isArray(catalog) || !catalog.length || catalog.length > 200) {
  throw new Error('UIgly catalog must contain 1–200 templates')
}
const ids = new Set()
for (const template of catalog) {
  const id = template?.id
  if (typeof id !== 'string' || id.length > 100 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || ids.has(id)) {
    throw new Error('Invalid or duplicate UIgly template id')
  }
  ids.add(id)
  if (![template.title, template.category, template.description].every(v => typeof v === 'string' && v.trim() && v.length <= 1000)) {
    throw new Error(`Invalid UIgly metadata: ${id}`)
  }
  if (template.previewHeight !== undefined && (!Number.isInteger(template.previewHeight) || template.previewHeight < 420 || template.previewHeight > 760)) {
    throw new Error(`Invalid UIgly preview height: ${id}`)
  }
}

async function readTemplate({ id, title, category, description, previewHeight }) {
  const path = `templates/${id}/index.html`
  const html = (await readSource(path)).replace(/\r\n?/g, '\n')
  if (!/^<!doctype html>/i.test(html.trimStart()) || !/<style\b/i.test(html)) {
    throw new Error(`UIgly ${id} is not a standalone HTML template with inline CSS`)
  }
  if (/<link\b|<iframe\b|\son[a-z]+\s*=|javascript:|@import\b|url\s*\(|<base\b|<meta\b[^>]*http-equiv/i.test(html)) {
    throw new Error(`UIgly ${id} contains blocked markup or URLs`)
  }
  const hashes = []
  let scriptBytes = 0
  for (const [, attributes, script] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (attributes.trim()) throw new Error(`UIgly ${id} scripts must be inline and have no attributes`)
    scriptBytes += Buffer.byteLength(script)
    if (scriptBytes > 64 * KiB || hashes.length >= 32) throw new Error(`UIgly script limit exceeded: ${id}`)
    new Script(script, { filename: path })
    hashes.push(`'sha256-${createHash('sha256').update(script).digest('base64')}'`)
  }
  if (hashes.length !== (html.match(/<script\b/gi) ?? []).length) {
    throw new Error(`UIgly ${id} contains an incomplete script element`)
  }
  return {
    id, title, category, description, previewHeight, html,
    scriptSources: hashes.join(' ') || "'none'",
    sourceUrl: `https://github.com/${repo}/blob/${localSource ? 'main' : revision}/${path}`,
  }
}

const templates = []
for (let i = 0; i < catalog.length; i += 5) {
  templates.push(...await Promise.all(catalog.slice(i, i + 5).map(readTemplate)))
}
const code = `const templates = ${JSON.stringify(templates)}\n\nexport default defineEventHandler(() => templates)\n`
if (Buffer.byteLength(code) > 6 * 1024 * KiB) throw new Error('UIgly generated module too large')
await mkdir(new URL('.', output), { recursive: true })
await mkdir(new URL('.', marker), { recursive: true })
await writeFile(output, code)
await writeFile(marker, revision + '\n')
console.log(`Synced ${templates.length} UIgly template(s) from ${revision}`)
