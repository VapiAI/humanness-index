/**
 * KugelAudio Kugel 3.5 (and Kugel 3): consented zero-shot clones, streamed
 * PCM synthesis and first-audio timing over an established WebSocket. Written
 * from the docs 2026-12-01, not yet run against the API.
 * https://docs.elbic.com/api-reference/endpoints/voices
 * https://docs.elbic.com/api-reference/tts/generate
 * https://docs.elbic.com/api-reference/tts/stream
 */
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

import { requireEnv } from '../env';
import { requireVoiceMap } from '../voices';
import {
  BENCH_TEXT,
  postFormForJson,
  postJsonForBytes,
  requestJson,
  wsTtfbTrial,
} from './http';
import { TransportError, type ProviderTransport, type TtfbPlan } from './types';

const API = 'https://api.elbic.com';
/** Native rate; other rates are resampled server-side. */
const SAMPLE_RATE = 24000;
const MAX_SAMPLE_BYTES = 50 * 1024 * 1024;

const headers = (): Record<string, string> => ({
  Authorization: `Bearer ${requireEnv('KUGELAUDIO_API_KEY')}`,
});

/** Clone ids are numeric; handles are strings. */
export const kugelVoiceId = (id: string): number | string =>
  /^\d+$/.test(id) ? Number(id) : id;

const requestFor = (vendorModelId: string, voiceId: string, text: string) => ({
  text,
  model_id: vendorModelId,
  voice_id: kugelVoiceId(voiceId),
  language: 'en',
  sample_rate: SAMPLE_RATE,
});

export const kugelaudio: ProviderTransport = {
  providerId: 'kugelaudio',
  apiKeyEnv: 'KUGELAUDIO_API_KEY',

  synthesize: async ({ vendorModelId, providerVoiceId, text }) => ({
    bytes: await postJsonForBytes(
      `${API}/v1/tts/generate`,
      headers(),
      requestFor(vendorModelId, providerVoiceId, text),
      'kugelaudio generate',
    ),
    format: 'pcm',
    sampleRate: SAMPLE_RATE,
  }),

  createClone: async ({ displayName, sampleFiles }) => {
    const form = new FormData();
    form.append(
      'metadata',
      new Blob(
        [
          JSON.stringify({
            name: displayName,
            sex: 'neutral',
            // Required: the four source voices are licensed for cloning.
            speaker_consent: true,
            supported_languages: ['en'],
            description: 'Humanness Index arena clone',
          }),
        ],
        { type: 'application/json' },
      ),
    );
    for (const file of sampleFiles) {
      const sample = readFileSync(file);
      if (!sample.length || sample.length > MAX_SAMPLE_BYTES)
        throw new TransportError(`KugelAudio sample ${file} is empty or exceeds 50 MiB`);
      form.append('files', new Blob([sample], { type: 'audio/wav' }), basename(file));
    }
    const voice = await postFormForJson<{ id?: number }>(
      `${API}/v1/voices`,
      headers(),
      form,
      'kugelaudio create voice',
    );
    if (voice.id === undefined)
      throw new TransportError('KugelAudio voice response contains no id');
    // Creation silently skips rejected files, so confirm a reference landed.
    const refs = await requestJson<{ is_generated?: boolean }[]>(
      'GET',
      `${API}/v1/voices/${voice.id}/references`,
      headers(),
      undefined,
      'kugelaudio list references',
    );
    if (!refs.some((ref) => !ref.is_generated))
      throw new TransportError(
        `KugelAudio voice ${voice.id} was created without a reference; delete it and check the sample`,
      );
    return String(voice.id);
  },

  ttfbPlanFor: (vendorModelId): TtfbPlan => ({
    transport: 'websocket (PCM 24 kHz)',
    notes:
      'wss://api.elbic.com/ws/tts (one request per turn); arena Clara clone; en; native pcm_s16le 24 kHz; request send after connection open to first nonempty audio; includes network RTT.',
    trial: () =>
      wsTtfbTrial({
        url: 'wss://api.elbic.com/ws/tts',
        headers: headers(),
        framesFor: () => [
          JSON.stringify(
            requestFor(vendorModelId, requireVoiceMap('kugelaudio')['voice-clara'], BENCH_TEXT),
          ),
        ],
        jsonHasAudio: (payload) =>
          typeof payload.audio === 'string' && payload.audio.length > 0,
        jsonError: (payload) => (payload.error ? JSON.stringify(payload) : null),
      }),
  }),
};
