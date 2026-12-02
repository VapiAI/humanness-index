import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';

import { heygen, heygenSampleMediaType, heygenStreamInputUrl } from './heygen';

const originalKey = process.env.HEYGEN_API_KEY;
afterEach(() => {
  if (originalKey === undefined) delete process.env.HEYGEN_API_KEY;
  else process.env.HEYGEN_API_KEY = originalKey;
});

describe('HeyGen Voice 1', () => {
  it('maps sample extensions to the accepted media types', () => {
    expect(heygenSampleMediaType('clara.WAV')).toBe('audio/wav');
    expect(heygenSampleMediaType('clara.mp3')).toBe('audio/mpeg');
    expect(() => heygenSampleMediaType('clara.ogg')).toThrow('WAV or MP3');
  });

  it('builds the stream-input URL with raw PCM and the requested model', () => {
    const query = new URL(heygenStreamInputUrl('heygen-voice-1-turbo', 'v_1')).searchParams;
    expect(Object.fromEntries(query)).toEqual({
      voice_id: 'v_1',
      model: 'heygen-voice-1-turbo',
      output_format: 'pcm_24000',
      language: 'en',
    });
  });

  it('requests raw PCM from the stream endpoint and rejects other models', async () => {
    process.env.HEYGEN_API_KEY = 'test-key';
    let endpoint: unknown;
    let request: RequestInit | undefined;
    const mock = spyOn(globalThis, 'fetch').mockImplementation(
      Object.assign(
        async (url: RequestInfo | URL, init?: RequestInit) => {
          endpoint = url;
          request = init;
          return new Response(new Uint8Array([1, 2, 3, 4]));
        },
        { preconnect: fetch.preconnect },
      ),
    );
    try {
      const result = await heygen.synthesize!({
        vendorModelId: 'heygen-voice-1',
        providerVoiceId: 'v_1',
        text: 'Hello.',
      });
      expect(endpoint).toBe('https://api.heygen.com/v3/models/audio/tts/stream');
      expect(new Headers(request?.headers).get('x-api-key')).toBe('test-key');
      expect(JSON.parse(String(request?.body))).toEqual({
        model: 'heygen-voice-1',
        voice_id: 'v_1',
        text: 'Hello.',
        language: 'en',
        output_format: { encoding: 'pcm', sample_rate_hertz: 44100 },
      });
      expect(result).toMatchObject({ format: 'pcm', sampleRate: 44100 });
      await expect(
        heygen.synthesize!({
          vendorModelId: 'heygen-voice-1-turbo-free',
          providerVoiceId: 'v_1',
          text: 'Hello.',
        }),
      ).rejects.toThrow('supports');
    } finally {
      mock.mockRestore();
    }
  });

  it('creates an instant clone from inline base64 and waits for ACTIVE', async () => {
    process.env.HEYGEN_API_KEY = 'test-key';
    const dir = mkdtempSync(resolve(tmpdir(), 'heygen-test-'));
    const sample = resolve(dir, 'clara.wav');
    writeFileSync(sample, 'test wav');
    let created: RequestInit | undefined;
    const mock = spyOn(globalThis, 'fetch').mockImplementation(
      Object.assign(
        async (url: RequestInfo | URL, init?: RequestInit) => {
          if (init?.method === 'POST') {
            created = init;
            return Response.json({ data: { voice_id: 'v_new' } }, { status: 202 });
          }
          expect(String(url)).toEndWith('/v3/models/audio/voices/v_new');
          return Response.json({ data: { voice_id: 'v_new', status: 'ACTIVE' } });
        },
        { preconnect: fetch.preconnect },
      ),
    );
    try {
      expect(
        await heygen.createClone!({
          voiceKey: 'voice-clara',
          displayName: 'Arena Clara',
          sampleFiles: [sample],
        }),
      ).toBe('v_new');
      expect(new Headers(created?.headers).get('idempotency-key')).toBe(
        'humanness-index-voice-clara',
      );
      expect(JSON.parse(String(created?.body))).toEqual({
        mode: 'instant',
        name: 'Arena Clara',
        language: 'en',
        audio: [
          {
            type: 'base64',
            media_type: 'audio/wav',
            data: Buffer.from('test wav').toString('base64'),
          },
        ],
      });
    } finally {
      mock.mockRestore();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
