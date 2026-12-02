import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';

import { mistral, mistralRealtimeFrames } from './mistral';

const originalKey = process.env.MISTRAL_API_KEY;
afterEach(() => {
  if (originalKey === undefined) delete process.env.MISTRAL_API_KEY;
  else process.env.MISTRAL_API_KEY = originalKey;
});

const mockFetch = (respond: (url: string, init?: RequestInit) => Response) =>
  spyOn(globalThis, 'fetch').mockImplementation(
    Object.assign(
      async (url: RequestInfo | URL, init?: RequestInit) => respond(String(url), init),
      { preconnect: fetch.preconnect },
    ),
  );

describe('Mistral Voxtral TTS 3', () => {
  it('configures a responsive PCM session before appending and flushing the text', () => {
    expect(mistralRealtimeFrames('Hi.').map((frame) => JSON.parse(frame))).toEqual([
      {
        type: 'session.update',
        session: { voice: 'voice_447', streaming_mode: 'responsive', response_format: 'pcm' },
      },
      { type: 'input_text.append', text: 'Hi.' },
      { type: 'input_text.flush' },
    ]);
  });

  it('requests WAV for a saved voice and decodes the base64 body', async () => {
    process.env.MISTRAL_API_KEY = 'test-key';
    let request: RequestInit | undefined;
    const mock = mockFetch((url, init) => {
      expect(url).toBe('https://api.mistral.ai/v1/audio/speech');
      request = init;
      return Response.json({ audio_data: Buffer.from([1, 2, 3]).toString('base64') });
    });
    try {
      const result = await mistral.synthesize!({
        vendorModelId: 'voxtral-mini-tts-3-0',
        providerVoiceId: 'voice-uuid',
        text: 'Hello.',
      });
      expect(new Headers(request?.headers).get('authorization')).toBe('Bearer test-key');
      expect(JSON.parse(String(request?.body))).toEqual({
        model: 'voxtral-mini-tts-3-0',
        input: 'Hello.',
        voice_id: 'voice-uuid',
        response_format: 'wav',
      });
      expect(result.format).toBe('wav');
      expect([...result.bytes]).toEqual([1, 2, 3]);
      await expect(
        mistral.synthesize!({
          vendorModelId: 'voxtral-mini-tts-2603',
          providerVoiceId: 'v',
          text: 'x',
        }),
      ).rejects.toThrow('supports only');
    } finally {
      mock.mockRestore();
    }
  });

  it('saves a voice from an inline base64 sample with maximum retention', async () => {
    process.env.MISTRAL_API_KEY = 'test-key';
    const dir = mkdtempSync(resolve(tmpdir(), 'mistral-test-'));
    const sample = resolve(dir, 'clara.wav');
    writeFileSync(sample, 'test wav');
    let body: Record<string, unknown> = {};
    const mock = mockFetch((url, init) => {
      expect(url).toBe('https://api.mistral.ai/v1/audio/voices');
      body = JSON.parse(String(init?.body));
      return Response.json({ id: 'voice-new' });
    });
    try {
      expect(
        await mistral.createClone!({
          voiceKey: 'voice-clara',
          displayName: 'Arena Clara',
          sampleFiles: [sample],
        }),
      ).toBe('voice-new');
      expect(body).toEqual({
        name: 'Arena Clara',
        sample_audio: Buffer.from('test wav').toString('base64'),
        sample_filename: 'clara.wav',
        languages: ['en'],
        retention_notice: 365,
      });
    } finally {
      mock.mockRestore();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
