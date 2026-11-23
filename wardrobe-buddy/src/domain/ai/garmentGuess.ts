import { SUBCATEGORIES, type Category, type Subcategory } from '@/domain/types';

/**
 * The AI helper's question about a clothing photo, and how its answer is read (D-069).
 * Pure code: the request goes through services/ai/groq.ts. The model only names the type;
 * measuring and fitting stay on the device (a test on 2026-11-23 showed the model's point
 * positions were far less accurate than the app's own measuring).
 */
const WEARABLE: Category[] = ['top', 'outerwear', 'dress', 'bottom', 'shoes'];
export const GUESSABLE: { sub: Subcategory; category: Category }[] = WEARABLE.flatMap((category) => SUBCATEGORIES[category].map((sub) => ({ sub: sub as Subcategory, category })));

export const GARMENT_PROMPT =
  'This photo should show one piece of clothing (or a pair of shoes) on its own. ' +
  `Reply with JSON only: {"type": one of ${GUESSABLE.map((g) => g.sub).join(', ')} or "unknown", "person": true if a person or a face is visible}.`;

export interface GarmentGuess {
  sub?: Subcategory;
  category?: Category;
  /** A person or face is in the photo: she should photograph the clothes on their own. */
  person: boolean;
}

/** Reads the model's reply; anything unexpected becomes "no guess". */
export function parseGarmentGuess(text: string): GarmentGuess {
  let raw: unknown;
  try {
    raw = JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g, ''));
  } catch {
    return { person: false };
  }
  const o = (raw ?? {}) as { type?: unknown; person?: unknown };
  const person = o.person === true;
  const type = typeof o.type === 'string' ? o.type.toLowerCase().trim() : '';
  const hit = GUESSABLE.find((g) => g.sub === type);
  return hit ? { sub: hit.sub, category: hit.category, person } : { person };
}
