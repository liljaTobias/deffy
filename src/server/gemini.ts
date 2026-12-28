import { z } from 'zod'

import { USAGE } from './db'

import type { Store } from './db'

const GEMINI_RESPONSE = z.object({
  candidates: z
    .array(
      z.object({
        finishReason: z.literal('STOP'),
        content: z.object({ parts: z.array(z.object({ text: z.string() })).min(1) }),
      }),
    )
    .min(1),
})

const TOKENS = z.int().nonnegative().optional()
const METADATA = z.object({
  usageMetadata: z.object({ promptTokenCount: TOKENS, candidatesTokenCount: TOKENS }),
})

export const aiError = (error: unknown) => {
  if (error instanceof Error) {
    if (error.name === 'TimeoutError') return 'timeout'
    if (['limited', 'unavailable', 'tooMany', 'tooLong', 'importFailed'].includes(error.message)) {
      return error.message
    }
  }
  return 'estimateFailed'
}

export type Generate = (
  kind: 'interpret' | 'meal' | 'nutrition',
  system: string,
  text: string,
  format: z.ZodType,
) => Promise<unknown>

export const gemini = (db: Store, key?: string) => {
  const model = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite'
  const generate: Generate = async (kind, system, text, format) => {
    if (!key) throw Error('unavailable')
    const body = JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ parts: [{ text }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseJsonSchema: z.toJSONSchema(format, { target: 'openapi-3.0' }),
      },
    })
    let result: unknown
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          signal: AbortSignal.timeout(30000),
          body,
        },
      )
      if (response.status === 429) throw Error('limited')
      if (!response.ok) throw Error('unavailable')
      result = await response.json()
      const { candidates } = GEMINI_RESPONSE.parse(result)
      return JSON.parse(candidates[0].content.parts.map(part => part.text).join(''))
    } finally {
      const usage = METADATA.safeParse(result).data?.usageMetadata
      db.insert(USAGE)
        .values({
          kind,
          inputTokens: usage?.promptTokenCount,
          outputTokens: usage?.candidatesTokenCount,
        })
        .run()
    }
  }
  return generate
}
