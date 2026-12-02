import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';

import { cambai, cambSpeechBody } from './cambai';

const originalKey = process.env.CAMB_API_KEY;
afterEach(() => {
  if (originalKey === undefined) delete process.env.CAMB_API_KEY;
  else process.env.CAMB_API_KEY = originalKey;
});

const mockFetch = (handler: (url: string, init?: RequestInit) => Response) =>
  spyOn(globalThis, 'fetch').mockImplementation(
    Object.assign(async (url: RequestInfo | URL, init?: RequestInit) => handler(String(url), init), {
      preconnect: fetch.preconnect,
    }),
  );

describe('Camb.ai MARS', () => {
  it('sends integer voice ids with the chosen model and rejects non-numeric ids', async () => {
    process.env.CAMB_API_KEY = 'test-key';
    let request: RequestInit | undefined;
    const mock = mockFetch((url, init) => {
      expect(url).toBe('https://client.camb.ai/apis/tts-stream');
      request = init;
      return new Response(new Uint8Array([1, 2]));
    });
    try {
      const audio = await cambai.synthesize!({
        vendorModelId: 'mars-8.1-flash-beta',
        providerVoiceId: '12345',
        text: 'Hello there.',
      });
      expect(audio.format).toBe('wav');
      expect(new Headers(request?.headers).get('x-api-key')).toBe('test-key');
      expect(JSON.parse(String(request?.body))).toEqual({
        text: 'Hello there.',
        voice_id: 12345,
        language: 'en-us',
        speech_model: 'mars-8.1-flash-beta',
        output_configuration: { format: 'wav' },
      });
    } finally {
      mock.mockRestore();
    }
    expect(() => cambSpeechBody('mars-pro', 'abc', 'x', 'pcm_s16le')).toThrow('integers');
  });

  it('creates a custom voice with the source voice gender', async () => {
    process.env.CAMB_API_KEY = 'test-key';
    const dir = mkdtempSync(resolve(tmpdir(), 'camb-test-'));
    const sample = resolve(dir, 'godfrey.wav');
    writeFileSync(sample, 'test wav');
    let form: FormData | undefined;
    const mock = mockFetch((url, init) => {
      expect(url).toBe('https://client.camb.ai/apis/create-custom-voice');
      form = init?.body as FormData;
      return Response.json({ voice_id: 987 });
    });
    try {
      expect(
        await cambai.createClone!({
          voiceKey: 'voice-godfrey',
          displayName: 'Arena Godfrey',
          sampleFiles: [sample],
        }),
      ).toBe('987');
      expect(form?.get('gender')).toBe('1');
      expect(form?.get('voice_name')).toBe('Arena Godfrey');
      expect(form?.get('language')).toBe('en-us');
    } finally {
      mock.mockRestore();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
