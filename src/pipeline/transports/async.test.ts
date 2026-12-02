import { afterEach, describe, expect, it, spyOn } from 'bun:test';

import { asyncTts, asyncWsError } from './async';

const originalKey = process.env.ASYNC_API_KEY;
afterEach(() => {
  if (originalKey === undefined) delete process.env.ASYNC_API_KEY;
  else process.env.ASYNC_API_KEY = originalKey;
});

const mockFetch = (handler: (url: string, init?: RequestInit) => Response) =>
  spyOn(globalThis, 'fetch').mockImplementation(
    Object.assign(
      async (url: RequestInfo | URL, init?: RequestInit) => handler(String(url), init),
      { preconnect: fetch.preconnect },
    ),
  );

describe('Async Flash v1.5 / Pro v1.0', () => {
  it('flags rate-limit error frames so the bench backs off', () => {
    expect(asyncWsError({ audio: 'AQI=' })).toBeNull();
    expect(asyncWsError({ error_code: 'RATE_LIMIT_EXCEEDED' })).toStartWith('429 ');
    expect(asyncWsError({ error_code: 'TOO_MANY_CONCURRENT_REQUESTS' })).toStartWith('429 ');
    expect(asyncWsError({ error_code: 'VOICE_NOT_FOUND' })).not.toContain('429');
  });

  it('streams raw 44.1 kHz PCM with the key and version headers', async () => {
    process.env.ASYNC_API_KEY = 'sk_test';
    let request: RequestInit | undefined;
    const mock = mockFetch((url, init) => {
      expect(url).toBe('https://api.async.com/text_to_speech/streaming');
      request = init;
      return new Response(new Uint8Array([1, 2]));
    });
    try {
      const result = await asyncTts.synthesize!({
        vendorModelId: 'async_flash_v1.5',
        providerVoiceId: 'voice-uuid',
        text: 'Hi there.',
      });
      const sent = new Headers(request?.headers);
      expect(sent.get('x-api-key')).toBe('sk_test');
      expect(sent.get('version')).toBe('v1');
      expect(JSON.parse(String(request?.body))).toMatchObject({
        model_id: 'async_flash_v1.5',
        transcript: 'Hi there.',
        voice: { mode: 'id', id: 'voice-uuid' },
        output_format: { container: 'raw', encoding: 'pcm_s16le', sample_rate: 44100 },
      });
      expect(result).toMatchObject({ format: 'pcm', sampleRate: 44100 });
    } finally {
      mock.mockRestore();
    }
  });

  it('reuses an owned clone with the same name instead of spending quota', async () => {
    process.env.ASYNC_API_KEY = 'sk_test';
    const mock = mockFetch((url, init) => {
      expect(url).toBe('https://api.async.com/voices');
      expect(JSON.parse(String(init?.body))).toMatchObject({ my_voice: true });
      return Response.json({ voices: [{ voice_id: 'existing', name: 'Arena Emma' }] });
    });
    try {
      expect(
        await asyncTts.createClone!({
          voiceKey: 'voice-emma',
          displayName: 'Arena Emma',
          sampleFiles: ['not-read.wav'],
        }),
      ).toBe('existing');
      expect(mock).toHaveBeenCalledTimes(1);
    } finally {
      mock.mockRestore();
    }
  });
});
