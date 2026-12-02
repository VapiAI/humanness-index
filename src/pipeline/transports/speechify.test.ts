import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { existsSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { consentNameEnv, speechify, splitCloneFiles } from './speechify';

const originalKey = process.env.SPEECHIFY_API_KEY;
const receipt = resolve(
  import.meta.dir,
  '../results/speechify/consent-challenges/voice-test.json',
);
afterEach(() => {
  if (originalKey === undefined) delete process.env.SPEECHIFY_API_KEY;
  else process.env.SPEECHIFY_API_KEY = originalKey;
  delete process.env.SPEECHIFY_CONSENT_NAME_TEST;
  rmSync(receipt, { force: true });
});

const mockFetch = (handler: (url: string, init?: RequestInit) => Response) =>
  spyOn(globalThis, 'fetch').mockImplementation(
    Object.assign(
      async (url: RequestInfo | URL, init?: RequestInit) => handler(String(url), init),
      { preconnect: fetch.preconnect },
    ),
  );

describe('Speechify', () => {
  it('splits the consent recording from the sample', () => {
    expect(splitCloneFiles(['a/clara.wav', 'a/consent.m4a'])).toEqual({
      sample: 'a/clara.wav',
      consent: 'a/consent.m4a',
    });
    expect(splitCloneFiles(['a/clara.wav'])).toEqual({ sample: 'a/clara.wav' });
    expect(() => splitCloneFiles(['a/one.wav', 'a/two.wav'])).toThrow('exactly one');
    expect(consentNameEnv('voice-clara')).toBe('SPEECHIFY_CONSENT_NAME_CLARA');
  });

  it('requests lossless 24 kHz WAV and decodes the base64 audio', async () => {
    process.env.SPEECHIFY_API_KEY = 'test-key';
    let request: RequestInit | undefined;
    const mock = mockFetch((url, init) => {
      expect(url).toBe('https://api.speechify.ai/v1/audio/speech');
      request = init;
      return Response.json({ audio_data: 'UklGRg==', output_format: 'wav_24000' });
    });
    try {
      const result = await speechify.synthesize!({
        vendorModelId: 'simba-3.5',
        providerVoiceId: 'clone-id',
        text: 'Hi there.',
      });
      expect(new Headers(request?.headers).get('authorization')).toBe('Bearer test-key');
      expect(JSON.parse(String(request?.body))).toEqual({
        input: 'Hi there.',
        voice_id: 'clone-id',
        model: 'simba-3.5',
        language: 'en-US',
        output_format: 'wav_24000',
      });
      expect(result.format).toBe('wav');
      expect(Array.from(result.bytes)).toEqual([82, 73, 70, 70]);
    } finally {
      mock.mockRestore();
    }
  });

  it('mints a consent challenge, then creates the voice with the new recording', async () => {
    process.env.SPEECHIFY_API_KEY = 'test-key';
    const dir = mkdtempSync(resolve(tmpdir(), 'speechify-test-'));
    const sample = resolve(dir, 'test.wav');
    const consent = resolve(dir, 'consent.wav');
    writeFileSync(sample, 'sample');
    const args = { voiceKey: 'voice-test', displayName: 'Arena Test', sampleFiles: [sample] };
    let form: FormData | undefined;
    let idempotencyKey: string | null | undefined;
    const mock = mockFetch((url, init) => {
      if (url.endsWith('/consent-challenges')) {
        expect(JSON.parse(String(init?.body))).toEqual({ full_name: 'Test Speaker' });
        return Response.json({
          id: 'chal-1',
          phrase: 'I agree. My code is one two.',
          expires_at: new Date(Date.now() + 60_000).toISOString(),
        });
      }
      expect(url).toBe('https://api.speechify.ai/v1/voices');
      form = init?.body as FormData;
      idempotencyKey = new Headers(init?.headers).get('idempotency-key');
      return Response.json({ id: 'voice-123' }, { status: 201 });
    });
    try {
      await expect(speechify.createClone!(args)).rejects.toThrow('SPEECHIFY_CONSENT_NAME_TEST');
      process.env.SPEECHIFY_CONSENT_NAME_TEST = 'Test Speaker';
      await expect(speechify.createClone!(args)).rejects.toThrow('I agree. My code is one two.');
      expect(existsSync(receipt)).toBe(true);

      writeFileSync(consent, 'stale');
      utimesSync(consent, new Date(0), new Date(0));
      args.sampleFiles = [sample, consent];
      await expect(speechify.createClone!(args)).rejects.toThrow('Waiting for a consent');

      writeFileSync(consent, 'consent');
      expect(await speechify.createClone!(args)).toBe('voice-123');
      expect(form?.get('consent_challenge_id')).toBe('chal-1');
      expect(form?.get('gender')).toBe('not_specified');
      expect(form?.get('sample')).toBeInstanceOf(Blob);
      expect(form?.get('consent_recording')).toBeInstanceOf(Blob);
      expect(idempotencyKey).toBe('humanness-chal-1');
      expect(existsSync(receipt)).toBe(false);
      expect(mock).toHaveBeenCalledTimes(2);
    } finally {
      mock.mockRestore();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
