/**
 * HeyGen Voice 1 and Voice 1 Turbo: instant clones from one inline sample,
 * raw PCM synthesis over the HTTP stream endpoint, and first-audio timing on
 * the stream-input WebSocket. Written from the docs on 2026-12-01, before a
 * key was available, so nothing here has been run against the live API yet.
 * https://developers.heygen.com/docs/models/heygen-voice
 * https://developers.heygen.com/docs/voices/heygen-voice-speech
 * https://developers.heygen.com/docs/reference/create-or-retrain-an-audio-voice
 */
import { readFileSync } from 'node:fs';
import { extname } from 'node:path';

import { requireEnv } from '../env';
import { sleep } from '../lib';
import { requireVoiceMap } from '../voices';
import { BENCH_TEXT, postJsonForBytes, requestJson, wsTtfbTrial } from './http';
import { TransportError, type ProviderTransport, type TtfbPlan } from './types';

const API = 'https://api.heygen.com';
const MODELS = new Set(['heygen-voice-1', 'heygen-voice-1-turbo']);
/** HeyGen's native rate; the stream endpoint returns s16le mono. */
const SAMPLE_RATE = 44_100;
const BENCH_SAMPLE_RATE = 24_000;
/** Inline base64 samples are capped at 16 MB after decoding. */
const MAX_INLINE_BYTES = 16 * 1024 * 1024;
const LANGUAGE = 'en';

const headers = (): Record<string, string> => ({
  'X-Api-Key': requireEnv('HEYGEN_API_KEY'),
});

const assertModel = (model: string): void => {
  if (!MODELS.has(model))
    throw new TransportError(
      `HeyGen transport supports ${[...MODELS].join(', ')}, received ${model}`,
    );
};

export const heygenSampleMediaType = (file: string): 'audio/wav' | 'audio/mpeg' => {
  const ext = extname(file).toLowerCase();
  if (ext === '.wav') return 'audio/wav';
  if (ext === '.mp3') return 'audio/mpeg';
  throw new TransportError(`HeyGen instant clones take WAV or MP3, received ${file}`);
};

export const heygenStreamInputUrl = (model: string, voiceId: string): string =>
  `wss://api.heygen.com/v3/models/audio/tts/stream-input?${new URLSearchParams({
    voice_id: voiceId,
    model,
    output_format: `pcm_${BENCH_SAMPLE_RATE}`,
    language: LANGUAGE,
  })}`;

type VoiceStatus = { data?: { status?: string; failure_reason?: string | null } };

export const heygen: ProviderTransport = {
  providerId: 'heygen',
  apiKeyEnv: 'HEYGEN_API_KEY',

  synthesize: async ({ vendorModelId, providerVoiceId, text }) => {
    assertModel(vendorModelId);
    return {
      bytes: await postJsonForBytes(
        `${API}/v3/models/audio/tts/stream`,
        headers(),
        {
          model: vendorModelId,
          voice_id: providerVoiceId,
          text,
          language: LANGUAGE,
          output_format: { encoding: 'pcm', sample_rate_hertz: SAMPLE_RATE },
        },
        'heygen tts stream',
      ),
      format: 'pcm',
      sampleRate: SAMPLE_RATE,
    };
  },

  createClone: async ({ voiceKey, displayName, sampleFiles }) => {
    const sample = readFileSync(sampleFiles[0]);
    if (!sample.length || sample.length > MAX_INLINE_BYTES)
      throw new TransportError('HeyGen sample is empty or exceeds 16 MB');
    const created = await requestJson<{ data?: { voice_id?: string } }>(
      'POST',
      `${API}/v3/models/audio/voices`,
      // Replays the original response for 24 h, so a retried run cannot double-create.
      { ...headers(), 'Idempotency-Key': `humanness-index-${voiceKey}` },
      {
        mode: 'instant',
        name: displayName,
        language: LANGUAGE,
        audio: [
          {
            type: 'base64',
            media_type: heygenSampleMediaType(sampleFiles[0]),
            data: sample.toString('base64'),
          },
        ],
      },
      'heygen create voice',
    );
    const voiceId = created.data?.voice_id;
    if (!voiceId) throw new TransportError('HeyGen create voice returned no voice_id');
    for (let attempt = 0; attempt < 90; attempt += 1) {
      if (attempt) await sleep(2000);
      const { data } = await requestJson<VoiceStatus>(
        'GET',
        `${API}/v3/models/audio/voices/${encodeURIComponent(voiceId)}`,
        headers(),
        undefined,
        'heygen voice status',
      );
      if (data?.status === 'ACTIVE') return voiceId;
      if (data?.status === 'FAILED')
        throw new TransportError(
          `HeyGen clone ${voiceId} failed: ${data.failure_reason ?? 'no reason'}`,
        );
      if (data?.status !== 'PENDING')
        throw new TransportError(`Unknown HeyGen voice status: ${data?.status}`);
    }
    throw new TransportError(`HeyGen clone ${voiceId} still PENDING after 3 minutes`);
  },

  ttfbPlanFor: (vendorModelId): TtfbPlan => {
    assertModel(vendorModelId);
    return {
      transport: `websocket (PCM ${BENCH_SAMPLE_RATE / 1000} kHz)`,
      notes: `stream-input WS, model=${vendorModelId}, arena Clara instant clone, en, pcm_${BENCH_SAMPLE_RATE}; t0 at the first frame after connection open, t1 at the first non-empty audio frame`,
      trial: () =>
        wsTtfbTrial({
          url: heygenStreamInputUrl(vendorModelId, requireVoiceMap('heygen')['voice-clara']),
          headers: headers(),
          framesFor: () => [
            JSON.stringify({ text: ' ' }),
            JSON.stringify({ text: BENCH_TEXT, flush: true }),
            JSON.stringify({ text: '' }),
          ],
          jsonHasAudio: (payload) =>
            typeof payload.audio === 'string' && payload.audio.length > 0,
          jsonError: (payload) => (payload.error ? JSON.stringify(payload) : null),
        }),
    };
  },
};
