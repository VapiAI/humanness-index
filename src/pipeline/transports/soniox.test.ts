import { afterEach, describe, expect, it, spyOn } from 'bun:test';

import { soniox, sonioxVoiceStatus } from './soniox';

const originalKey = process.env.SONIOX_API_KEY;
afterEach(() => {
  if (originalKey === undefined) delete process.env.SONIOX_API_KEY;
  else process.env.SONIOX_API_KEY = originalKey;
});

const mockFetch = (handler: (url: string, init?: RequestInit) => Response) =>
  spyOn(globalThis, 'fetch').mockImplementation(
    Object.assign(
      async (url: RequestInfo | URL, init?: RequestInit) => handler(String(url), init),
      { preconnect: fetch.preconnect },
    ),
  );

describe('Soniox TTS v2', () => {
  it('reads per-model clone readiness and surfaces failures', () => {
    const voice = {
      id: 'v1',
      name: 'Arena Clara',
      models: [
        { model: 'tts-rt-v2', status: 'ready' },
        { model: 'tts-rt-v3', status: 'failed', error_message: 'audio too long' },
      ],
    };
    expect(sonioxVoiceStatus(voice, 'tts-rt-v2')).toBe('ready');
    expect(sonioxVoiceStatus(voice, 'tts-rt-x')).toBe('missing');
    expect(() => sonioxVoiceStatus(voice, 'tts-rt-v3')).toThrow('audio too long');
  });

  it('requests raw 44.1 kHz PCM with bearer auth', async () => {
    process.env.SONIOX_API_KEY = 'test-key';
    let request: RequestInit | undefined;
    const mock = mockFetch((url, init) => {
      expect(url).toBe('https://tts-rt.soniox.com/tts');
      request = init;
      return new Response(new Uint8Array([1, 2]));
    });
    try {
      const result = await soniox.synthesize!({
        vendorModelId: 'tts-rt-v2',
        providerVoiceId: 'uuid-1',
        text: 'Hi there.',
      });
      expect(new Headers(request?.headers).get('authorization')).toBe('Bearer test-key');
      expect(JSON.parse(String(request?.body))).toEqual({
        model: 'tts-rt-v2',
        language: 'en',
        voice: 'uuid-1',
        audio_format: 'pcm_s16le',
        sample_rate: 44100,
        text: 'Hi there.',
      });
      expect(result).toMatchObject({ format: 'pcm', sampleRate: 44100 });
    } finally {
      mock.mockRestore();
    }
  });

  it('resumes a same-named voice instead of uploading again', async () => {
    process.env.SONIOX_API_KEY = 'test-key';
    const mock = mockFetch(() =>
      Response.json({
        voices: [
          { id: 'uuid-9', name: 'Arena Clara', models: [{ model: 'tts-rt-v2', status: 'ready' }] },
        ],
      }),
    );
    try {
      expect(
        await soniox.createClone!({
          voiceKey: 'voice-clara',
          displayName: 'Arena Clara',
          sampleFiles: ['not-read.wav'],
        }),
      ).toBe('uuid-9');
      expect(mock).toHaveBeenCalledTimes(1);
    } finally {
      mock.mockRestore();
    }
  });
});
