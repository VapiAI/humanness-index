import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';

import { vuilabs, vuilabsCloneId } from './vuilabs';

const originalKey = process.env.VUILABS_API_KEY;
afterEach(() => {
  if (originalKey === undefined) delete process.env.VUILABS_API_KEY;
  else process.env.VUILABS_API_KEY = originalKey;
});

const mockFetch = (handler: (url: string, init?: RequestInit) => Response) =>
  spyOn(globalThis, 'fetch').mockImplementation(
    Object.assign(async (url: RequestInfo | URL, init?: RequestInit) => handler(String(url), init), {
      preconnect: fetch.preconnect,
    }),
  );

const envelope = (data: unknown, error_code = 0) =>
  Response.json({ error_code, error_message: error_code ? 'bad' : '', succeed: !error_code, data });

describe('VUI Labs Luna-TTS', () => {
  it('synthesizes WAV and rejects a 200 JSON error body', async () => {
    process.env.VUILABS_API_KEY = 'test-key';
    let request: RequestInit | undefined;
    let json = false;
    const mock = mockFetch((url, init) => {
      expect(url).toBe('https://api.vuilabs.ai/v1/text-to-speech');
      request = init;
      return json
        ? envelope(null, 10023)
        : new Response(new Uint8Array([1, 2]), { headers: { 'content-type': 'audio/wav' } });
    });
    const args = {
      vendorModelId: 'luna-tts-1.5',
      providerVoiceId: 'humanness-clara',
      text: 'Hello there.',
    };
    try {
      expect((await vuilabs.synthesize!(args)).format).toBe('wav');
      expect(new Headers(request?.headers).get('x-api-key')).toBe('test-key');
      expect(JSON.parse(String(request?.body))).toEqual({
        model_id: 'luna-tts-1.5',
        text: 'Hello there.',
        voice_id: 'humanness-clara',
        language: 'en',
        speed: 1,
        audio_format: 'wav',
      });
      json = true;
      await expect(vuilabs.synthesize!(args)).rejects.toThrow('10023');
    } finally {
      mock.mockRestore();
    }
  });

  it('recovers an existing clone, otherwise uploads then saves the caller-chosen id', async () => {
    process.env.VUILABS_API_KEY = 'test-key';
    expect(vuilabsCloneId('voice-nelliot')).toBe('humanness-nelliot');
    const dir = mkdtempSync(resolve(tmpdir(), 'vui-test-'));
    const sample = resolve(dir, 'emma.wav');
    writeFileSync(sample, 'test wav');
    let existing = ['humanness-emma'];
    const calls: string[] = [];
    let saved: unknown;
    const mock = mockFetch((url, init) => {
      calls.push(new URL(url).pathname);
      if (url.includes('/v1/voice/list'))
        return envelope({ list: existing.map((voice_id) => ({ voice_id })), has_more: false });
      if (url.endsWith('/v1/files/upload')) {
        expect((init?.body as FormData).get('scene')).toBe('audio');
        return envelope({ object_key: 'obj-1' });
      }
      saved = JSON.parse(String(init?.body));
      return envelope({});
    });
    const args = { voiceKey: 'voice-emma', displayName: 'Arena Emma', sampleFiles: [sample] };
    try {
      expect(await vuilabs.createClone!(args)).toBe('humanness-emma');
      expect(calls).toEqual(['/v1/voice/list']);
      existing = [];
      expect(await vuilabs.createClone!(args)).toBe('humanness-emma');
      expect(calls.slice(1)).toEqual(['/v1/voice/list', '/v1/files/upload', '/v1/voice/save']);
      expect(saved).toEqual({ voice_id: 'humanness-emma', ref_audio: 'obj-1' });
    } finally {
      mock.mockRestore();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
