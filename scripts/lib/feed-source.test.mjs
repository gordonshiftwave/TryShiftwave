import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import { createServer } from 'vite'

let server
let feed

before(async () => {
  server = await createServer({
    server: { middlewareMode: true, hmr: { port: 24691 } },
    appType: 'custom',
    logLevel: 'error',
    optimizeDeps: { noDiscovery: true },
  })
  feed = await server.ssrLoadModule('/src/data/feedSource.ts')
})

after(async () => {
  await server?.close()
})

describe('finder feed source', () => {
  it('keeps the sheet snapshot until an editor URL is set', () => {
    const bundled = '/TryShiftwave/locations.json'
    assert.equal(feed.chooseFeedUrl({ bundled }), bundled)
    assert.equal(feed.chooseFeedUrl({ feedSourceUrl: '', bundled }), bundled)
    assert.equal(feed.chooseFeedUrl({ feedSourceUrl: 'not a url', bundled }), bundled)
    assert.equal(
      feed.chooseFeedUrl({ feedSourceUrl: 'https://editor.example/locations.json', bundled }),
      'https://editor.example/locations.json',
    )
    assert.equal(
      feed.chooseFeedUrl({
        envUrl: 'https://cdn.example/locations.json',
        feedSourceUrl: 'https://editor.example/locations.json',
        bundled,
      }),
      'https://cdn.example/locations.json',
    )
    assert.equal(feed.chooseFeedUrl({ envUrl: 'locations.json', bundled }), 'locations.json')
  })
})
