import { GARMENT_PROMPT, parseGarmentGuess, type GarmentGuess } from '@/domain/ai/garmentGuess';
import { HttpError, safePostJson } from '@/services/net/safeFetch';
import { cleanUp, resizeAndSave } from '@/services/photos/pipeline';
import type { PhotoStore } from '@/services/photos/types';

/**
 * The AI helper (D-069): Groq runs Qwen, which looks at a CLOTHING photo and names its type.
 * Model id VERIFIED from Groq's model list on 2026-11-23. Only the clothing photo is sent (a small
 * JPEG without metadata); her own photo is never sent. Switched on by a parent, with their key.
 */
export const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
export const GROQ_MODEL = 'qwen/qwen3.8-27b';
const SEND_WIDTH = 512;

export type GuessResult = { ok: true; guess: GarmentGuess } | { ok: false; reason: 'busy' | 'key' | 'failed' };

export async function guessGarment(photoUri: string, key: string, store: PhotoStore): Promise<GuessResult> {
  const temps: (string | undefined)[] = [];
  try {
    const small = await resizeAndSave({ uri: photoUri, width: 0, height: 0 }, SEND_WIDTH, { format: 'jpeg', compress: 0.8 });
    temps.push(small.uri);
    if (!small.base64) return { ok: false, reason: 'failed' };
    const res = await safePostJson<{ choices?: { message?: { content?: string } }[] }>(
      GROQ_URL,
      {
        model: GROQ_MODEL,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [{ role: 'user', content: [{ type: 'text', text: GARMENT_PROMPT }, { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${small.base64}` } }] }],
      },
      key,
    );
    return { ok: true, guess: parseGarmentGuess(res.choices?.[0]?.message?.content ?? '') };
  } catch (e) {
    if (e instanceof HttpError && e.status === 429) return { ok: false, reason: 'busy' };
    if (e instanceof HttpError && (e.status === 401 || e.status === 403)) return { ok: false, reason: 'key' };
    return { ok: false, reason: 'failed' };
  } finally {
    await cleanUp(store, temps);
  }
}
