import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { test } from 'node:test'

const exec = promisify(execFile)

test('syncs local interactive templates and rejects unsupported scripts', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'uigly-sync-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const source = join(root, 'source')
  const script = join(root, 'scripts/sync-uigly.mjs')
  await mkdir(join(root, 'scripts'))
  await mkdir(join(source, 'templates/demo'), { recursive: true })
  await copyFile(new URL('./sync-uigly.mjs', import.meta.url), script)
  const catalog = join(source, 'templates/catalog.json')
  const demo = { id: 'demo', title: 'Demo', category: 'Interaction', description: 'Local demo', previewHeight: 560 }
  await writeFile(catalog, JSON.stringify([demo]))

  const run = () => exec(process.execPath, [script], {
    env: { ...process.env, UIGLY_SOURCE_DIR: source },
  })
  const writeTemplate = content => writeFile(join(source, 'templates/demo/index.html'),
    `<!doctype html><html><head><style>body { color: black; }</style></head><body>${content}</body></html>`)

  await t.test('preserves inline interaction code and preview height', async () => {
    await writeTemplate('<button>Run</button><script>document.querySelector("button").addEventListener("click", () => {});</script>')
    const result = await run()
    assert.match(result.stdout, /Synced 1 UIgly template/)
    const output = await readFile(join(root, 'server/api/uigly.get.ts'), 'utf8')
    const templates = JSON.parse(output.split('\n')[0].slice('const templates = '.length))
    assert.match(templates[0].scriptSources, /^'sha256-[A-Za-z0-9+/]{43}='$/)
    assert.equal((await readFile(join(root, 'public/uigly-release.txt'), 'utf8')).trim(), 'local')
    assert.equal(templates[0].previewHeight, 560)
    assert.match(templates[0].html, /addEventListener/)
    assert.equal(templates[0].sourceUrl, 'https://github.com/sywyyhykkk/uigly/blob/main/templates/demo/index.html')
  })

  for (const [name, html, expectedError] of [
    ['oversized HTML', 'a'.repeat(256 * 1024), /size limit/],
    ['oversized JS', '<script>' + ' '.repeat(65537) + '</script>', /script limit/],
    ['extra scripts', '<script></script>'.repeat(33), /script limit/],
    ['document refresh', '<meta http-equiv="refresh">', /blocked markup/],
    ['external scripts', '<script src="https://example.com/demo.js"></script>', /scripts must be inline/],
    ['module scripts', '<script type="module">export {};</script>', /scripts must be inline/],
    ['broken JavaScript', '<script>const broken = ;</script>', /SyntaxError/],
    ['unclosed scripts', '<script>const unfinished = 1;', /incomplete script/],
    ['inline event attributes', '<button onclick="alert(1)">Run</button>', /blocked markup/],
  ]) {
    await t.test(`rejects ${name}`, async () => {
      await writeTemplate(html)
      await assert.rejects(run, expectedError)
    })
  }

  for (const [name, data, message] of [
    ['duplicates', [demo, demo], /duplicate/],
    ['missing title', [{ ...demo, title: '' }], /metadata/],
    ['too many templates', Array(201).fill(demo), /1–200/],
    ['oversized catalog', ['a'.repeat(256 * 1024)], /size limit/],
  ]) {
    await t.test(`rejects ${name}`, async () => {
      await writeFile(catalog, JSON.stringify(data))
      await assert.rejects(run, message)
    })
  }
})

test('resolves main once and bounds downloads across the pinned catalog', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'uigly-remote-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, 'scripts'))
  const script = join(root, 'scripts/sync-uigly.mjs')
  await copyFile(new URL('./sync-uigly.mjs', import.meta.url), script)
  const mock = join(root, 'fetch.mjs')
  await writeFile(mock, `
    import assert from 'node:assert/strict'
    const sha = 'a'.repeat(40)
    let resolved = false
    let active = 0
    globalThis.fetch = async url => {
      if (process.env.UIGLY_REVISION) {
        assert.ok(!url.endsWith('/commits/main'))
        resolved = true
      }
      if (url.endsWith('/commits/main')) {
        assert.equal(resolved, false)
        resolved = true
        return new Response(sha)
      }
      assert.ok(resolved && url.includes('/' + sha + '/templates/'))
      if (url.endsWith('/catalog.json')) return Response.json(Array.from({length: 22}, (_, i) => ({
        id: 'item-' + i, title: 'Test', category: 'Demo', description: 'Example'
      })))
      assert.ok(++active <= 5)
      await new Promise(resolve => setTimeout(resolve, 5))
      active--
      return new Response('<!doctype html><style></style>' + ' '.repeat(Number(process.argv[2])))
    }
  `)
  const run = (bytes, revision) => exec(process.execPath, ['--import', mock, script, String(bytes)], {
    env: { ...process.env, UIGLY_SOURCE_DIR: '', UIGLY_REVISION: revision },
  })
  await run(1)
  await run(1, 'a'.repeat(40))
  await assert.rejects(run(1, 'main'), /Invalid UIgly commit/)
  assert.equal((await readFile(join(root, 'public/uigly-release.txt'), 'utf8')).trim(), 'a'.repeat(40))
  await assert.rejects(run(250000), /size limit exceeded/)
})
