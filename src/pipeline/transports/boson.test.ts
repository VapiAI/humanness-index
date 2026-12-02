import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';

import { boson, bosonSpeechBody, bosonTranscriptFor } from './boson';

const originalKey = process.env.BOSON_API_KEY;
afterEach(() => {
  if (originalKey === undefined) delete process.env.BOSON_API_KEY;
  else process.env.BOSON_API_KEY = originalKey;
});

const mockFetch = (handler: (url: string, init?: RequestInit) => Response) =>
  spyOn(globalThis, 'fetch').mockImplementation(
    Object.assign(async (url: RequestInfo | URL, init?: RequestInit) => handler(String(url), init), {
      preconnect: fetch.preconnect,
    }),
  );

describe('Boson Higgs TTS', () => {
  it('synthesizes WAV with the saved voice and streams raw PCM for the bench', async () => {
    process.env.BOSON_API_KEY = 'test-key';
    let request: RequestInit | undefined;
    const mock = mockFetch((url, init) => {
      expect(url).toBe('https://api.boson.ai/v1/audio/speech');
      request = init;
      return new Response(new Uint8Array([1, 2]));
    });
    try {
      const audio = await boson.synthesize!({
        vendorModelId: 'higgs-tts-3',
        providerVoiceId: 'voice_abc',
        text: 'Hello there.',
      });
      expect(audio.format).toBe('wav');
      expect(new Headers(request?.headers).get('authorization')).toBe('Bearer test-key');
      expect(JSON.parse(String(request?.body))).toEqual({
        model: 'higgs-tts-3',
        input: 'Hello there.',
        voice: 'voice_abc',
        language: 'eng',
        response_format: 'wav',
      });
    } finally {
      mock.mockRestore();
    }
    expect(bosonSpeechBody('higgs-tts-3', 'voice_abc', 'x', true)).toMatchObject({
      stream: true,
      response_format: 'pcm',
    });
  });

  it('creates a saved voice from the sample and its sidecar transcript', async () => {
    process.env.BOSON_API_KEY = 'test-key';
    const dir = mkdtempSync(resolve(tmpdir(), 'boson-test-'));
    const sample = resolve(dir, 'clara.wav');
    writeFileSync(sample, 'test wav');
    let form: FormData | undefined;
    const mock = mockFetch((url, init) => {
      expect(url).toBe('https://api.boson.ai/v1/audio/voices');
      form = init?.body as FormData;
      return Response.json({ voice_id: 'voice_123', ref_text: 'Hi.' });
    });
    try {
      expect(() => bosonTranscriptFor(sample)).toThrow('verbatim transcript');
      writeFileSync(resolve(dir, 'clara.txt'), '  Um, hi there.\n');
      expect(
        await boson.createClone!({
          voiceKey: 'voice-clara',
          displayName: 'Arena Clara',
          sampleFiles: [sample],
        }),
      ).toBe('voice_123');
      expect(form?.get('ref_text')).toBe('Um, hi there.');
      expect(form?.get('title')).toBe('Arena Clara');
      expect(form?.get('ref_audio')).toBeInstanceOf(Blob);
    } finally {
      mock.mockRestore();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
