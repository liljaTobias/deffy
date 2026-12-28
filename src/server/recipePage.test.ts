import assert from 'node:assert/strict'
import dns from 'node:dns'
import { EventEmitter } from 'node:events'
import http from 'node:http'
import https from 'node:https'
import { Readable } from 'node:stream'
import test from 'node:test'

import { readRecipePage } from './recipePage'

import type { LookupAddress } from 'node:dns'
import type { TestContext } from 'node:test'

const PAGE_URL = 'https://recipes.example/dinner'
const RECIPE = {
  '@type': 'Recipe',
  name: 'Äggröra',
  recipeYield: '4 portioner',
  recipeIngredient: ['6 ägg', '1,5 dl mjölk'],
  recipeInstructions: 'Rör om.',
  nutrition: { calories: '123 kcal' },
}
const page = (data: unknown) =>
  `<script type="application/ld+json">broken</script><script id="menu" type='application/ld+json'>${JSON.stringify(data)}</script>`

const mockSite = (t: TestContext) => {
  const site = {
    body: page(RECIPE),
    redirect: '',
    addresses: [{ address: '93.184.216.34', family: 4 }],
    connections: 0,
  }
  t.mock.method(
    dns,
    'lookup',
    (
      _host: string,
      _options: unknown,
      callback: (error: null, addresses: LookupAddress[]) => void,
    ) => {
      callback(null, site.addresses)
    },
  )
  const get = (url: URL, options: http.RequestOptions, respond: (response: Readable) => void) => {
    assert.equal(options.agent, false)
    assert.equal(options.headers, undefined)
    assert.equal(options.auth, undefined)
    const request = new EventEmitter()
    queueMicrotask(() =>
      options.lookup!(url.hostname, { all: true }, (error, addresses) => {
        if (error || options.signal!.aborted) {
          return request.emit('error', error || options.signal!.reason)
        }
        assert.deepEqual(addresses, site.addresses)
        site.connections++
        const response = Readable.from([Buffer.from(site.body)])
        respond(
          Object.assign(response, {
            statusCode: site.redirect ? 302 : 200,
            headers: { 'content-type': 'text/html; charset=UTF-8', location: site.redirect },
          }),
        )
      }),
    )
    return request
  }
  t.mock.method(http, 'get', get)
  t.mock.method(https, 'get', get)
  return site
}

test('reads only the recipe fields from Swedish and English metadata, arrays and graphs', async t => {
  const site = mockSite(t)
  assert.deepEqual(await readRecipePage(PAGE_URL), {
    name: 'Äggröra',
    servings: 4,
    ingredients: RECIPE.recipeIngredient,
  })
  site.body = page([
    {
      '@graph': [
        { '@type': 'Article' },
        {
          '@type': ['Thing', 'https://schema.org/Recipe'],
          name: 'Pasta',
          recipeIngredient: ['1/2 cup cream', '300 g pasta'],
          recipeYield: ['1 batch', '2 servings'],
        },
      ],
    },
  ])
  assert.deepEqual(await readRecipePage('http://recipes.example/pasta'), {
    name: 'Pasta',
    servings: 2,
    ingredients: ['1/2 cup cream', '300 g pasta'],
  })
})

test('rejects unsafe URLs, DNS answers and redirects before connecting to private addresses', async t => {
  const site = mockSite(t)
  for (const url of [
    'file:///etc/hosts',
    'https://a:b@recipes.example',
    'https://localhost',
    'https://printer.local.',
    'http://0x7f000001',
    'https://169.254.169.254',
    'http://192.168.10.1',
    'https://[::1]',
    'https://[::ffff:7f00:1]',
    'https://[fc00::1]',
    'https://[fe80::2]',
    'http://[2002:7f00:1::]',
  ]) {
    await assert.rejects(readRecipePage(url), /importFailed/)
  }
  site.addresses.push({ address: '10.0.0.1', family: 4 })
  await assert.rejects(readRecipePage(PAGE_URL), /importFailed/)
  assert.equal(site.connections, 0)
  site.addresses.pop()
  site.redirect = '//172.16.0.1/settings'
  await assert.rejects(readRecipePage(PAGE_URL), /importFailed/)
  assert.equal(site.connections, 1)
  site.redirect = '/loop'
  await assert.rejects(readRecipePage(PAGE_URL), /importFailed/)
  assert.equal(site.connections, 5)
})

test('fails closed for missing, incomplete, oversized and timed-out recipes', async t => {
  const site = mockSite(t)
  for (const html of [
    '<h1>Soup</h1>',
    page({ ...RECIPE, recipeIngredient: ['salt', null] }),
    page(RECIPE) + ' '.repeat(2 * 1024 * 1024),
  ]) {
    site.body = html
    await assert.rejects(readRecipePage(PAGE_URL), /importFailed/)
  }
  site.body = page({ ...RECIPE, recipeIngredient: Array(31).fill('salt') })
  await assert.rejects(readRecipePage(PAGE_URL), /tooMany/)
  site.body = page(RECIPE)
  t.mock.method(AbortSignal, 'timeout', () => AbortSignal.abort())
  await assert.rejects(readRecipePage(PAGE_URL), /importFailed/)
})
