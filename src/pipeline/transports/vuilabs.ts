/**
 * VUI Labs Luna-TTS 1.5: caller-named clones (upload, then save), WAV
 * synthesis and raw PCM HTTP streaming for TTFB.
 * Written from the public docs before a key existed (2026-12-01).
 * https://doc.vuilabs.ai/api-reference/voice-cloning/
 * https://doc.vuilabs.ai/api-reference/text-to-speech/
 */
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

import { requireEnv } from '../env';
import { requireVoiceMap } from '../voices';
import {
  anyBytesMarker,
  BENCH_TEXT,
  httpStreamTrial,
  postFormForJson,
  requestJson,
  throwForStatus,
} from './http';
import { TransportError, type ProviderTransport, type TtfbPlan } from './types';

const API = 'https://api.vuilabs.ai';
const MAX_SAMPLE_BYTES = 20 * 1024 * 1024;

type Envelope<T> = {
  error_code: number;
  error_message?: string;
  succeed: boolean;
  data: T | null;
};

const headers = (): Record<string, string> => ({
  'X-API-Key': requireEnv('VUILABS_API_KEY'),
});

/** Failures can arrive as HTTP 200 with `succeed: false`. */
export const vuilabsUnwrap = <T>(payload: Envelope<T>, label: string): T | null => {
  if (!payload.succeed || payload.error_code !== 0)
    throw new TransportError(
      `${label} error ${payload.error_code}: ${payload.error_message || 'no detail'}`,
    );
  return payload.data;
};

/** Clone ids are caller-chosen: lowercase a-z, 0-9, _ or -, at most 30 characters. */
export const vuilabsCloneId = (voiceKey: string): string => {
  const id = `humanness-${voiceKey.replace(/^voice-/, '')}`;
  if (!/^[a-z0-9_-]{1,30}$/.test(id))
    throw new TransportError(`Invalid VUI Labs clone id ${id}`);
  return id;
};

export const vuilabsSpeechBody = (
  model: string,
  voiceId: string,
  text: string,
  format: 'wav' | 'pcm',
): object => ({
  model_id: model,
  text,
  voice_id: voiceId,
  language: 'en',
  speed: 1,
  audio_format: format,
});

export const vuilabsListClones = async (): Promise<string[]> => {
  const ids: string[] = [];
  let cursor: string | undefined;
  do {
    const query = new URLSearchParams({ page_size: '20' });
    if (cursor) query.set('voice_id', cursor);
    const page = vuilabsUnwrap(
      await requestJson<
        Envelope<{ list?: { voice_id: string }[]; next_voice_id?: string; has_more?: boolean }>
      >('GET', `${API}/v1/voice/list?${query}`, headers(), undefined, 'vuilabs voice list'),
      'vuilabs voice list',
    );
    ids.push(...(page?.list ?? []).map((voice) => voice.voice_id));
    cursor = page?.has_more ? page.next_voice_id : undefined;
  } while (cursor);
  return ids;
};

export const vuilabs: ProviderTransport = {
  providerId: 'vuilabs',
  apiKeyEnv: 'VUILABS_API_KEY',

  synthesize: async ({ vendorModelId, providerVoiceId, text }) => {
    const response = await fetch(`${API}/v1/text-to-speech`, {
      method: 'POST',
      headers: { ...headers(), 'content-type': 'application/json' },
      body: JSON.stringify(vuilabsSpeechBody(vendorModelId, providerVoiceId, text, 'wav')),
      signal: AbortSignal.timeout(60_000),
    });
    await throwForStatus(response, 'vuilabs text-to-speech');
    const type = response.headers.get('content-type') ?? '';
    if (!type.startsWith('audio/'))
      throw new TransportError(
        `vuilabs text-to-speech returned ${type || 'no content type'}: ${(await response.text()).slice(0, 300)}`,
      );
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (!bytes.length) throw new TransportError('vuilabs text-to-speech returned empty audio');
    return { bytes, format: 'wav' as const };
  },

  createClone: async ({ voiceKey, sampleFiles }) => {
    if (sampleFiles.length !== 1)
      throw new TransportError(
        'VUI Labs needs exactly one sample per voice (3-60 s, <=20 MiB, wav/mp3/m4a/webm/ogg)',
      );
    const voiceId = vuilabsCloneId(voiceKey);
    // Saving an existing id is rejected, so recover clones from earlier runs first.
    if ((await vuilabsListClones()).includes(voiceId)) return voiceId;
    const sample = readFileSync(sampleFiles[0]);
    if (!sample.length || sample.length > MAX_SAMPLE_BYTES)
      throw new TransportError('VUI Labs sample is empty or exceeds 20 MiB');
    const form = new FormData();
    form.append('scene', 'audio');
    form.append(
      'file',
      new Blob([sample], { type: 'audio/wav' }),
      basename(sampleFiles[0]),
    );
    const uploaded = vuilabsUnwrap(
      await postFormForJson<Envelope<{ object_key?: string }>>(
        `${API}/v1/files/upload`,
        headers(),
        form,
        'vuilabs files/upload',
      ),
      'vuilabs files/upload',
    );
    if (!uploaded?.object_key)
      throw new TransportError('VUI Labs upload response contains no object_key');
    vuilabsUnwrap(
      await requestJson<Envelope<unknown>>(
        'POST',
        `${API}/v1/voice/save`,
        headers(),
        { voice_id: voiceId, ref_audio: uploaded.object_key },
        'vuilabs voice save',
      ),
      'vuilabs voice save',
    );
    return voiceId;
  },

  ttfbPlanFor: (vendorModelId): TtfbPlan => ({
    transport: 'http-stream (raw PCM)',
    notes: `POST /v1/text-to-speech/stream audio_format=pcm (PCM16LE, rate per X-Audio-Sample-Rate), model_id=${vendorModelId}, en, arena Clara clone; first body byte`,
    trial: () =>
      httpStreamTrial(
        `${API}/v1/text-to-speech/stream`,
        {
          method: 'POST',
          headers: { ...headers(), 'content-type': 'application/json' },
          body: JSON.stringify(
            vuilabsSpeechBody(
              vendorModelId,
              requireVoiceMap('vuilabs')['voice-clara'],
              BENCH_TEXT,
              'pcm',
            ),
          ),
        },
        anyBytesMarker,
      ),
  }),
};
