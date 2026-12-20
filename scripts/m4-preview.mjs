// Local smoke test for the built frontend and the separate M4 readiness endpoint.
// No business routes or credentials are proxied.
import assert from 'node:assert/strict'
import { preview } from 'vite'

const target = 'http://127.0.0.1:15876'
const server = await preview({
  configFile: false,
  preview: {
    host: '127.0.0.1',
    port: 15879,
    strictPort: true,
    proxy: {
      '^/api/v1/health/(live|ready)$': {
        target,
        configure(proxy) {
          proxy.on('proxyReq', (req) => {
            req.removeHeader('authorization')
            req.removeHeader('cookie')
          })
        },
      },
    },
  },
})
const base = 'http://127.0.0.1:15879'
try {
  const page = await fetch(base + '/v1/login')
  assert.equal(page.status, 200)
  const html = await page.text()
  assert.match(html, /<script [^>]*src="\/assets\//)
  for (const [path, expected] of [
    ['/api/v1/health/live', { live: true }],
    ['/api/v1/health/ready', { database: true, worker: true }],
  ]) {
    const result = await fetch(base + path, { signal: AbortSignal.timeout(6000) })
    assert.equal(result.status, 200)
    assert.deepEqual(await result.json(), expected)
    console.log(path, result.status, expected)
  }
  console.log('Built shell and same-origin health probes passed')
} finally {
  await server.close()
}
