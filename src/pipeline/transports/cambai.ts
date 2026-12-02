/**
 * Camb.ai MARS (mars-8.1-flash-beta, mars-8.1-pro-beta, mars-pro): account
 * custom voices, WAV synthesis and raw PCM HTTP streaming for TTFB. The Live
 * TTS WebSocket is pinned to mars-8.1-flash-beta and only emits containers,
 * so every model is benched on /tts-stream with pcm_s16le.
 * Written from the public docs before a key existed (2026-12-01).
 * https://docs.camb.ai/api-reference/endpoint/create-custom-voice
 * https://docs.camb.ai/api-reference/endpoint/create-tts-stream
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
  postJsonForBytes,
} from './http';
import { TransportError, type ProviderTransport, type TtfbPlan } from './types';

const API = 'https://client.camb.ai/apis';
const LANGUAGE = 'en-us';
/** 1 = male, 2 = female, 0 = not specified. */
const GENDERS: Record<string, number> = {
  'voice-clara': 2,
  'voice-emma': 2,
  'voice-godfrey': 1,
  'voice-nelliot': 1,
};

const headers = (): Record<string, string> => ({
  'x-api-key': requireEnv('CAMB_API_KEY'),
});

export const cambVoiceId = (id: string): number => {
  if (!/^\d+$/.test(id))
    throw new TransportError(`Camb.ai voice ids are integers, received ${id}`);
  return Number(id);
};

export const cambSpeechBody = (
  model: string,
  voiceId: string,
  text: string,
  format: 'wav' | 'pcm_s16le',
): object => ({
  text,
  voice_id: cambVoiceId(voiceId),
  language: LANGUAGE,
  speech_model: model,
  output_configuration: { format },
});

export const cambai: ProviderTransport = {
  providerId: 'cambai',
  apiKeyEnv: 'CAMB_API_KEY',

  synthesize: async ({ vendorModelId, providerVoiceId, text }) => ({
    bytes: await postJsonForBytes(
      `${API}/tts-stream`,
      headers(),
      cambSpeechBody(vendorModelId, providerVoiceId, text, 'wav'),
      'cambai tts-stream',
    ),
    format: 'wav' as const,
  }),

  createClone: async ({ voiceKey, displayName, sampleFiles }) => {
    if (sampleFiles.length !== 1)
      throw new TransportError('Camb.ai needs exactly one sample per voice (wav/mp3/flac/aac)');
    const form = new FormData();
    form.append(
      'file',
      new Blob([readFileSync(sampleFiles[0])], { type: 'audio/wav' }),
      basename(sampleFiles[0]),
    );
    form.append('voice_name', displayName);
    form.append('gender', String(GENDERS[voiceKey] ?? 0));
    form.append('language', LANGUAGE);
    const result = await postFormForJson<{ voice_id?: number }>(
      `${API}/create-custom-voice`,
      headers(),
      form,
      'cambai create-custom-voice',
    );
    if (!Number.isInteger(result.voice_id))
      throw new TransportError('Camb.ai clone response contains no voice_id');
    return String(result.voice_id);
  },

  ttfbPlanFor: (vendorModelId): TtfbPlan => ({
    transport: 'http-stream (raw PCM)',
    notes: `POST /apis/tts-stream output_configuration.format=pcm_s16le at the model's native rate, speech_model=${vendorModelId}, en-us, arena Clara custom voice; first body byte`,
    trial: () =>
      httpStreamTrial(
        `${API}/tts-stream`,
        {
          method: 'POST',
          headers: { ...headers(), 'content-type': 'application/json' },
          body: JSON.stringify(
            cambSpeechBody(
              vendorModelId,
              requireVoiceMap('cambai')['voice-clara'],
              BENCH_TEXT,
              'pcm_s16le',
            ),
          ),
        },
        anyBytesMarker,
      ),
  }),
};
