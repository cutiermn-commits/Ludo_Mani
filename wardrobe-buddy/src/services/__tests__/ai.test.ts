import * as fs from 'fs';
import * as path from 'path';

import { GARMENT_PROMPT, GUESSABLE, parseGarmentGuess } from '@/domain/ai/garmentGuess';

import { AI_HOSTS, ALLOWED_HOSTS, BlockedHostError, HttpError, isAiUrl, safePostJson, type FetchLike } from '../net/safeFetch';

const SRC = path.join(__dirname, '..', '..');

describe('AI helper network rules (D-069)', () => {
  it('the AI host is separate from the weather hosts, and only Groq', () => {
    expect(AI_HOSTS).toEqual(['api.groq.com']);
    expect(ALLOWED_HOSTS).not.toContain('api.groq.com');
    expect(isAiUrl('https://api.groq.com/openai/v1/chat/completions')).toBe(true);
    expect(isAiUrl('http://api.groq.com/x')).toBe(false);
    expect(isAiUrl('https://api.groq.com.evil.example/x')).toBe(false);
    expect(isAiUrl('https://api.open-meteo.com/v1/forecast')).toBe(false);
  });

  it('refuses any other host before a request is made', async () => {
    const spy = jest.fn<ReturnType<FetchLike>, Parameters<FetchLike>>();
    await expect(safePostJson('https://example.com/x', {}, 'k', { fetchImpl: spy })).rejects.toBeInstanceOf(BlockedHostError);
    expect(spy).not.toHaveBeenCalled();
  });

  it('sends only the key and JSON: no cookies, no referrer', async () => {
    const spy = jest.fn<ReturnType<FetchLike>, Parameters<FetchLike>>(async () => ({ ok: true, status: 200, json: async () => ({}) }) as Response);
    await safePostJson('https://api.groq.com/openai/v1/chat/completions', { a: 1 }, 'secret', { fetchImpl: spy });
    const init = spy.mock.calls[0][1];
    expect(init).toMatchObject({ method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', body: '{"a":1}' });
    expect(init.headers).toEqual({ Authorization: 'Bearer secret', 'Content-Type': 'application/json' });
  });

  it('reports the HTTP status (busy, bad key)', async () => {
    const busy: FetchLike = async () => ({ ok: false, status: 429 }) as Response;
    await expect(safePostJson('https://api.groq.com/x', {}, 'k', { fetchImpl: busy })).rejects.toEqual(new HttpError(429));
  });

  it("her photo is never sent: only the item editor (clothes photos) calls the AI", () => {
    const callers: string[] = [];
    const walk = (dir: string) =>
      fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) return e.name === '__tests__' ? undefined : walk(p);
        if (/\.(ts|tsx)$/.test(e.name) && /guessGarment\(/.test(fs.readFileSync(p, 'utf8')) && !p.endsWith(path.join('ai', 'groq.ts'))) callers.push(path.relative(SRC, p));
      });
    walk(SRC);
    expect(callers).toEqual([path.join('app', 'item', '[id].tsx')]);
  });

  it('the key never goes into the app data or the export', () => {
    const store = fs.readFileSync(path.join(SRC, 'services', 'ai', 'keyStore.ts'), 'utf8');
    expect(store).toContain("'wb:secret:groq'");
    expect(fs.readFileSync(path.join(SRC, 'services', 'export', 'buildExport.ts'), 'utf8')).not.toMatch(/secret|aiKey/);
    expect(fs.readFileSync(path.join(SRC, 'features', 'app', 'AppState.tsx'), 'utf8')).toContain('await aiKey.clear()');
  });
});

describe('reading the AI answer', () => {
  it('accepts a known type, in any case, with or without a code fence', () => {
    expect(parseGarmentGuess('{"type":"Hoodie","person":false}')).toEqual({ sub: 'hoodie', category: 'top', person: false });
    expect(parseGarmentGuess('```json\n{"type":"jeans"}\n```')).toEqual({ sub: 'jeans', category: 'bottom', person: false });
  });
  it('anything else is "no guess", and a person in the photo is flagged', () => {
    expect(parseGarmentGuess('{"type":"spaceship"}')).toEqual({ person: false });
    expect(parseGarmentGuess('not json')).toEqual({ person: false });
    expect(parseGarmentGuess('{"type":"unknown","person":true}')).toEqual({ person: true });
  });
  it('the question lists exactly the wearable types', () => {
    for (const g of GUESSABLE) expect(GARMENT_PROMPT).toContain(g.sub);
    expect(GARMENT_PROMPT).not.toMatch(/\bbag\b|\bscarf\b/);
  });
});
