import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';

import { kugelaudio, kugelVoiceId } from './kugelaudio';

const originalKey = process.env.KUGELAUDIO_API_KEY;
afterEach(() => {
  if (originalKey === undefined) delete process.env.KUGELAUDIO_API_KEY;
  else process.env.KUGELAUDIO_API_KEY = originalKey;
});

const mockFetch = (handler: (url: string, init?: RequestInit) => Response) =>
  spyOn(globalThis, 'fetch').mockImplementation(
    Object.assign(
      async (url: RequestInfo | URL, init?: RequestInit) => handler(String(url), init),
      { preconnect: fetch.preconnect },
    ),
  );

describe('KugelAudio Kugel 3.5', () => {
  it('sends numeric clone ids as numbers and handles as strings', () => {
    expect(kugelVoiceId('456')).toBe(456);
    expect(kugelVoiceId('samantha-ferris')).toBe('samantha-ferris');
  });

  it('creates a consented clone and checks that its reference was accepted', async () => {
    process.env.KUGELAUDIO_API_KEY = 'test-key';
    const dir = mkdtempSync(resolve(tmpdir(), 'kugel-test-'));
    const sample = resolve(dir, 'clara.wav');
    writeFileSync(sample, 'test wav');
    let form: FormData | undefined;
    let references: unknown[] = [{ id: 1, is_generated: false }];
    const mock = mockFetch((url, init) => {
      if (url.endsWith('/references')) return Response.json(references);
      expect(url).toBe('https://api.elbic.com/v1/voices');
      form = init?.body as FormData;
      return Response.json({ id: 456 }, { status: 201 });
    });
    try {
      const args = { voiceKey: 'voice-clara', displayName: 'Arena Clara', sampleFiles: [sample] };
      expect(await kugelaudio.createClone!(args)).toBe('456');
      expect(form?.get('files')).toBeInstanceOf(Blob);
      expect(JSON.parse(await (form?.get('metadata') as Blob).text())).toMatchObject({
        name: 'Arena Clara',
        speaker_consent: true,
      });
      references = [];
      await expect(kugelaudio.createClone!(args)).rejects.toThrow('without a reference');
    } finally {
      mock.mockRestore();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
