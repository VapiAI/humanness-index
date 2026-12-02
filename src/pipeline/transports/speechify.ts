/**
 * Speechify (SpeechifyAI Build) transport.
 *
 * Synthesis: POST /v1/audio/speech with `output_format: wav_24000`. 24 kHz is
 * Simba's native rate (`wav_48000` is the same audio upsampled, band-limited
 * at 12 kHz), so lossless 24 kHz WAV is the best it serves.
 *
 * Cloning needs verified consent (https://docs.speechify.ai/build/guides/
 * voice-cloning/consent): the speaker must read a freshly issued, single-use,
 * expiring phrase, so createClone runs in two passes per voice:
 *  1. With SPEECHIFY_CONSENT_NAME_<VOICE> set to the speaker's full name, it
 *     mints a challenge, saves a receipt and fails with the phrase to read.
 *  2. With that reading saved as `consent.<ext>` next to the sample (10-30 s,
 *     under 5 MB), a rerun before expiry creates the voice.
 *
 * TTFB: first-chunk timing on POST /v1/audio/stream, `Accept: audio/pcm`
 * (16-bit LE 24 kHz), the field's lowest-latency streaming convention; see the
 * Speechify notes in RUNBOOK.md.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, resolve } from 'node:path';

import { requireEnv } from '../env';
import {
  anyBytesMarker,
  BENCH_TEXT,
  decodeBase64Audio,
  httpStreamTrial,
  requestJson,
  throwForStatus,
} from './http';
import { TransportError, type ProviderTransport, type TtfbPlan } from './types';

const API = 'https://api.speechify.ai';
const API_VERSION = '2026-09-30';
const OUTPUT_FORMAT = 'wav_24000';
const LOCALE = 'en-US';
const MAX_SAMPLE_BYTES = 5 * 1024 * 1024;
const RECEIPT_DIR = resolve(import.meta.dir, '../results/speechify/consent-challenges');

/**
 * simba-3.2 serves a curated voice allow list (beatrice_32, dominic_32,
 * edmund_32, geffen_32, harper_32, hugh_32, imogen_32, wyatt_32); the arena's
 * cloned voices are not on it. geffen_32 is the docs' own streaming example.
 */
const BENCH_VOICE = 'geffen_32';

const apiKey = (): string => requireEnv('SPEECHIFY_API_KEY');

const headers = (): Record<string, string> => ({
  authorization: `Bearer ${apiKey()}`,
  'speechify-version': API_VERSION,
});

type ConsentReceipt = { id: string; phrase: string; expires_at: string; minted_at: string };

const MIME: Record<string, string> = {
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
};

const audioBlob = (path: string): Blob =>
  new Blob([readFileSync(path)], { type: MIME[extname(path).toLowerCase()] ?? 'audio/wav' });

/** The consent recording is any file named `consent.*`; the rest is the sample. */
export const splitCloneFiles = (files: string[]): { sample: string; consent?: string } => {
  const isConsent = (file: string) => basename(file).toLowerCase().startsWith('consent');
  const samples = files.filter((file) => !isConsent(file));
  if (samples.length !== 1)
    throw new TransportError(
      'Speechify needs exactly one voice sample (10-30 s, under 5 MB) plus an optional consent.<ext>',
    );
  return { sample: samples[0], consent: files.find(isConsent) };
};

export const consentNameEnv = (voiceKey: string): string =>
  `SPEECHIFY_CONSENT_NAME_${voiceKey.replace(/^voice-/, '').toUpperCase()}`;

const mintChallenge = async (voiceKey: string, receiptPath: string): Promise<never> => {
  const envName = consentNameEnv(voiceKey);
  const fullName = process.env[envName]?.trim();
  if (!fullName)
    throw new TransportError(
      `Speechify cloning needs the speaker's verified consent. When the speaker is ready to record, set ${envName} to their full name and rerun to get the phrase they must read.`,
    );
  const challenge = await requestJson<Omit<ConsentReceipt, 'minted_at'>>(
    'POST',
    `${API}/v1/voices/consent-challenges`,
    headers(),
    { full_name: fullName },
    'speechify consent challenge',
  );
  mkdirSync(RECEIPT_DIR, { recursive: true });
  const receipt: ConsentReceipt = {
    id: challenge.id,
    phrase: challenge.phrase,
    expires_at: challenge.expires_at,
    minted_at: new Date().toISOString(),
  };
  writeFileSync(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`);
  throw new TransportError(
    `Have ${fullName} read exactly "${receipt.phrase}" (5-30 s), save it as consent.<wav|mp3|m4a> next to the sample and rerun before ${receipt.expires_at}.`,
  );
};

export const speechify: ProviderTransport = {
  providerId: 'speechify',
  apiKeyEnv: 'SPEECHIFY_API_KEY',

  synthesize: async ({ vendorModelId, providerVoiceId, text }) => {
    const result = await requestJson<{ audio_data?: string; output_format?: string }>(
      'POST',
      `${API}/v1/audio/speech`,
      headers(),
      {
        input: text,
        voice_id: providerVoiceId,
        model: vendorModelId,
        language: LOCALE,
        output_format: OUTPUT_FORMAT,
      },
      'speechify speech',
    );
    if (result.output_format !== OUTPUT_FORMAT || !result.audio_data)
      throw new TransportError(
        `speechify speech returned ${result.output_format ?? 'no'} audio, expected ${OUTPUT_FORMAT}`,
      );
    return { bytes: decodeBase64Audio(result.audio_data), format: 'wav' };
  },

  createClone: async ({ voiceKey, displayName, sampleFiles }) => {
    if (!/^voice-[a-z0-9-]+$/.test(voiceKey))
      throw new TransportError('Invalid Speechify source voice key');
    const { sample, consent } = splitCloneFiles(sampleFiles);
    if (statSync(sample).size > MAX_SAMPLE_BYTES)
      throw new TransportError('Speechify sample must be under 5 MB');
    const receiptPath = resolve(RECEIPT_DIR, `${voiceKey}.json`);
    const receipt = existsSync(receiptPath)
      ? (JSON.parse(readFileSync(receiptPath, 'utf8')) as ConsentReceipt)
      : null;
    if (!receipt || Date.parse(receipt.expires_at) <= Date.now())
      return mintChallenge(voiceKey, receiptPath);
    if (!consent || statSync(consent).mtimeMs < Date.parse(receipt.minted_at))
      throw new TransportError(
        `Waiting for a consent.<ext> recorded after ${receipt.minted_at} reading "${receipt.phrase}" (expires ${receipt.expires_at}).`,
      );

    const form = new FormData();
    form.append('name', displayName);
    form.append('gender', 'not_specified');
    form.append('locale', LOCALE);
    form.append('sample', audioBlob(sample), basename(sample));
    form.append('consent_challenge_id', receipt.id);
    form.append('consent_recording', audioBlob(consent), basename(consent));
    const response = await fetch(`${API}/v1/voices`, {
      method: 'POST',
      headers: { ...headers(), 'idempotency-key': `humanness-${receipt.id}` },
      body: form,
      signal: AbortSignal.timeout(180_000),
    });
    // A refused create spends the challenge (403 region and 429 do not).
    if (response.status >= 400 && response.status < 500 && ![403, 429].includes(response.status))
      rmSync(receiptPath, { force: true });
    await throwForStatus(response, 'speechify create voice');
    const voice = (await response.json()) as { id?: string };
    if (!voice.id) throw new TransportError('Speechify create voice returned no id');
    rmSync(receiptPath, { force: true });
    return voice.id;
  },

  ttfbPlanFor: (vendorModelId): TtfbPlan => ({
    transport: 'http-stream (chunked)',
    notes: `first-chunk timing on /v1/audio/stream (raw PCM 16-bit LE 24 kHz, voice ${BENCH_VOICE})`,
    trial: () =>
      httpStreamTrial(
        `${API}/v1/audio/stream`,
        {
          method: 'POST',
          headers: {
            authorization: `Bearer ${apiKey()}`,
            'content-type': 'application/json',
            accept: 'audio/pcm',
          },
          body: JSON.stringify({
            input: BENCH_TEXT,
            voice_id: BENCH_VOICE,
            model: vendorModelId,
          }),
        },
        anyBytesMarker,
      ),
  }),
};
