import dns from 'node:dns'
import http from 'node:http'
import https from 'node:https'
import { BlockList, isIP } from 'node:net'
import { z } from 'zod'

import { AMOUNT } from '../shared/library'
import { DESCRIPTION } from '../shared/model'

import type { LookupFunction } from 'node:net'

const MAX_BYTES = 2 * 1024 * 1024
const NON_PUBLIC = new BlockList()
for (const subnet of [
  '0.0.0.0/8',
  '10.0.0.0/8',
  '100.64.0.0/10',
  '127.0.0.0/8',
  '169.254.0.0/16',
  '172.16.0.0/12',
  '192.0.0.0/24',
  '192.0.2.0/24',
  '192.88.99.0/24',
  '192.168.0.0/16',
  '198.18.0.0/15',
  '198.51.100.0/24',
  '203.0.113.0/24',
  '224.0.0.0/3',
  '2001::/23',
  '2001:db8::/32',
  '2002::/16',
  '3fff::/20',
]) {
  const [address, bits] = subnet.split('/')
  NON_PUBLIC.addSubnet(address, Number(bits), isIP(address) === 6 ? 'ipv6' : 'ipv4')
}
NON_PUBLIC.addAddress('168.63.129.16') // Azure platform services

const isPublic = (address: string) => {
  if (isIP(address) === 4) return !NON_PUBLIC.check(address)
  return (
    isIP(address) === 6 && /^[23][\da-f]{3}:/i.test(address) && !NON_PUBLIC.check(address, 'ipv6')
  )
}

// Return only the addresses checked here to the connecting socket, including after redirects.
const lookup: LookupFunction = (hostname, options, done) => {
  dns.lookup(hostname.replace(/\.$/, '') + '.', { all: true }, (error, addresses) => {
    if (error || !addresses.length || addresses.some(entry => !isPublic(entry.address))) {
      return done(new Error('importFailed'), [])
    }
    if (options.all) return done(null, addresses)
    done(null, addresses[0].address, addresses[0].family)
  })
}

const download = async (link: string) => {
  let url = new URL(link)
  const signal = AbortSignal.timeout(8000)
  for (let redirects = 0; redirects <= 3; redirects++) {
    const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '')
    const isAllowed = isIP(host)
      ? isPublic(host)
      : host.includes('.') &&
        !/\.(localhost|local|internal|lan|home|home\.arpa|localdomain|corp)$/.test(host)
    if (
      !isAllowed ||
      !['https:', 'http:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.port
    ) {
      throw new Error('importFailed')
    }
    const client = url.protocol === 'https:' ? https : http
    const response = await new Promise<http.IncomingMessage>((resolve, reject) => {
      client.get(url, { agent: false, signal, lookup }, resolve).on('error', reject)
    })
    const { statusCode, headers } = response
    if (statusCode && [301, 302, 303, 307, 308].includes(statusCode) && headers.location) {
      response.destroy()
      url = new URL(headers.location, url)
      continue
    }
    if (
      statusCode !== 200 ||
      !/^text\/html\b/i.test(headers['content-type'] ?? '') ||
      Number(headers['content-length']) > MAX_BYTES
    ) {
      response.destroy()
      throw new Error('importFailed')
    }
    const chunks: Buffer[] = []
    let size = 0
    for await (const chunk of response) {
      size += chunk.length
      if (size > MAX_BYTES) throw new Error('importFailed')
      chunks.push(chunk)
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))
  }
  throw new Error('importFailed')
}

const servingCount = (yieldValue: unknown) => {
  for (const value of Array.isArray(yieldValue) ? yieldValue : [yieldValue]) {
    if (typeof value !== 'string' && typeof value !== 'number') continue
    const match =
      /^(?:serves?|portioner:?)?\s*(\d+(?:[.,]\d+)?)\s*(?:servings?|portions?|people|persons?|portioner|port|personer)?\.?$/i.exec(
        String(value).trim(),
      )
    if (match) return AMOUNT.safeParse(Number(match[1].replace(',', '.'))).data
  }
}

const isRecipeType = (value: unknown) =>
  typeof value === 'string' && /^(?:https?:\/\/schema\.org\/)?Recipe$/i.test(value)

const extract = (html: string) => {
  const scripts = /<script\b([^<>]*)>/gi
  const end = /<\/script\s*>/gi
  let tag
  while ((tag = scripts.exec(html))) {
    end.lastIndex = scripts.lastIndex
    const close = end.exec(html)
    if (!close) break
    const contents = html.slice(scripts.lastIndex, close.index)
    scripts.lastIndex = end.lastIndex
    if (!/\stype\s*=\s*["']?application\/ld\+json\b/i.test(tag[1])) continue
    const nodes: unknown[] = []
    try {
      nodes.push(JSON.parse(contents))
    } catch {
      continue
    }
    for (const node of nodes) {
      if (Array.isArray(node)) {
        for (const child of node) {
          nodes.push(child)
        }
        continue
      }
      if (!node || typeof node !== 'object') continue
      if ('@graph' in node) {
        nodes.push(node['@graph'])
      }
      if (!('@type' in node)) continue
      const types = [node['@type']].flat()
      if (!types.some(isRecipeType)) continue
      if (!('recipeIngredient' in node) || !('name' in node)) throw new Error('importFailed')
      if (Array.isArray(node.recipeIngredient) && node.recipeIngredient.length > 30) {
        throw new Error('tooMany')
      }
      const ingredients = z.array(DESCRIPTION).min(1).parse(node.recipeIngredient)
      const name = DESCRIPTION.parse(node.name)
      const servings = servingCount('recipeYield' in node ? node.recipeYield : undefined)
      return { name, ingredients, servings }
    }
  }
  throw new Error('importFailed')
}

export const readRecipePage = async (url: string) => {
  try {
    return extract(await download(url))
  } catch (error) {
    if (error instanceof Error && error.message === 'tooMany') throw error
    throw new Error('importFailed')
  }
}
