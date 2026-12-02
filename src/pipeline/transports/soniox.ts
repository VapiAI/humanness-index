/**
 * Soniox TTS Real-Time v2: asynchronous project clones, REST PCM synthesis and
 * first-audio timing over an established WebSocket. Written from the docs
 * 2026-12-01, not yet run against the API.
 * https://docs.soniox.com/tts/concepts/voice-cloning
 * https://docs.soniox.com/api-reference/tts/websocket-api
 * https://docs.soniox.com/openapi.yaml
 */
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

import { requireEnv } from '../env';
import { sleep } from '../lib';
import { requireVoiceMap } from '../voices';
import {
  BENCH_TEXT,
  postFormForJson,
  postJsonForBytes,
  requestJson,
  wsTtfbTrial,
} from './http';
import { TransportError, type ProviderTransport, type TtfbPlan } from './types';

const API = 'https://api.soniox.com';
const TTS_API = 'https://tts-rt.soniox.com';
const CLONE_MODEL = 'tts-rt-v2';
const SYNTH_SAMPLE_RATE = 44100;
const BENCH_SAMPLE_RATE = 24000;
const MAX_SAMPLE_BYTES = 35 * 1024 * 1024;

type VoiceModel = { model: string; status: string; error_message?: string | null };
export type SonioxVoice = { id: string; name: string; models: VoiceModel[] };

const headers = (): Record<string, string> => ({
  Authorization: `Bearer ${requireEnv('SONIOX_API_KEY')}`,
});

/** 'ready' once usable with `model`; throws on a failed voice. */
export const sonioxVoiceStatus = (voice: SonioxVoice, model: string): string => {
  const entry = voice.models.find((m) => m.model === model);
  if (!entry) return 'missing';
  if (entry.status === 'failed')
    throw new TransportError(
      `Soniox voice ${voice.id} failed for ${model}: ${entry.error_message ?? 'no detail'}`,
    );
  return entry.status;
};

const findVoiceByName = async (name: string): Promise<SonioxVoice | undefined> => {
  const { voices } = await requestJson<{ voices: SonioxVoice[] }>(
    'GET',
    `${API}/v1/voices?limit=1000`,
    headers(),
    undefined,
    'soniox list voices',
  );
  return voices.find((voice) => voice.name === name);
};

const waitUntilReady = async (voice: SonioxVoice): Promise<string> => {
  let current = voice;
  for (let attempt = 0; attempt < 90; attempt += 1) {
    const status = sonioxVoiceStatus(current, CLONE_MODEL);
    if (status === 'ready') return current.id;
    if (status === 'not_computed' || status === 'missing')
      await requestJson(
        'POST',
        `${API}/v1/voices/${current.id}/recompute`,
        headers(),
        { model: CLONE_MODEL },
        'soniox recompute voice',
      );
    await sleep(2000);
    current = await requestJson<SonioxVoice>(
      'GET',
      `${API}/v1/voices/${current.id}`,
      headers(),
      undefined,
      'soniox get voice',
    );
  }
  throw new TransportError(
    `Soniox voice ${voice.id} not ready for ${CLONE_MODEL}; rerun to resume`,
  );
};

export const soniox: ProviderTransport = {
  providerId: 'soniox',
  apiKeyEnv: 'SONIOX_API_KEY',

  synthesize: async ({ vendorModelId, providerVoiceId, text }) => ({
    bytes: await postJsonForBytes(
      `${TTS_API}/tts`,
      headers(),
      {
        model: vendorModelId,
        language: 'en',
        voice: providerVoiceId,
        audio_format: 'pcm_s16le',
        sample_rate: SYNTH_SAMPLE_RATE,
        text,
      },
      'soniox tts',
    ),
    format: 'pcm',
    sampleRate: SYNTH_SAMPLE_RATE,
  }),

  createClone: async ({ displayName, sampleFiles }) => {
    // Names are unique per project, so a rerun resumes the earlier upload.
    const existing = await findVoiceByName(displayName);
    if (existing) return waitUntilReady(existing);
    const sample = readFileSync(sampleFiles[0]);
    if (!sample.length || sample.length > MAX_SAMPLE_BYTES)
      throw new TransportError('Soniox sample is empty or exceeds 35 MB (max 2 min)');
    const form = new FormData();
    form.append('name', displayName);
    form.append(
      'file',
      new Blob([sample], { type: 'audio/wav' }),
      basename(sampleFiles[0]),
    );
    const created = await postFormForJson<SonioxVoice>(
      `${API}/v1/voices`,
      headers(),
      form,
      'soniox create voice',
    );
    return waitUntilReady(created);
  },

  ttfbPlanFor: (vendorModelId): TtfbPlan => ({
    transport: 'websocket (PCM 24 kHz)',
    notes:
      'wss://tts-rt.soniox.com/tts-websocket; arena Clara clone; en; pcm_s16le 24 kHz; config + full text with text_end; config send after connection open to first nonempty audio; includes network RTT.',
    trial: () => {
      const streamId = `bench-${crypto.randomUUID()}`;
      return wsTtfbTrial({
        url: `${TTS_API.replace('https', 'wss')}/tts-websocket`,
        headers: headers(),
        framesFor: () => [
          JSON.stringify({
            stream_id: streamId,
            model: vendorModelId,
            language: 'en',
            voice: requireVoiceMap('soniox')['voice-clara'],
            audio_format: 'pcm_s16le',
            sample_rate: BENCH_SAMPLE_RATE,
          }),
          JSON.stringify({ stream_id: streamId, text: BENCH_TEXT, text_end: true }),
        ],
        jsonHasAudio: (payload) =>
          typeof payload.audio === 'string' && payload.audio.length > 0,
        jsonError: (payload) => (payload.error_code ? JSON.stringify(payload) : null),
      });
    },
  }),
};
