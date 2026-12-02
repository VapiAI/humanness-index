/**
 * Mistral Voxtral TTS 3: saved voices from one inline sample, WAV synthesis
 * over /v1/audio/speech, and first-audio timing on the realtime speech
 * WebSocket. Written from the docs on 2026-12-01, before a key was
 * available, so nothing here has been run against the live API yet.
 * https://docs.mistral.ai/studio/audio/text-to-speech/voice-cloning
 * https://docs.mistral.ai/studio/audio/text-to-speech/speak-in-realtime
 * https://docs.mistral.ai/api/endpoint/audio/speech
 */
import { readFileSync } from 'node:fs';
import { basename, extname } from 'node:path';

import { requireEnv } from '../env';
import { BENCH_TEXT, decodeBase64Audio, requestJson, wsTtfbTrial } from './http';
import { TransportError, type ProviderTransport, type TtfbPlan } from './types';

const API = 'https://api.mistral.ai';
const MODEL = 'voxtral-mini-tts-3-0';
/** Documented default realtime voice (Margaret, US English preset). */
const BENCH_VOICE = 'voice_447';
/** Days a saved voice is retained; 365 is the documented maximum (default 30). */
const RETENTION_DAYS = 365;

const headers = (): Record<string, string> => ({
  Authorization: `Bearer ${requireEnv('MISTRAL_API_KEY')}`,
});

const assertModel = (model: string): void => {
  if (model !== MODEL)
    throw new TransportError(`Mistral transport supports only ${MODEL}, received ${model}`);
};

export const mistralRealtimeFrames = (text: string): string[] => [
  JSON.stringify({
    type: 'session.update',
    session: { voice: BENCH_VOICE, streaming_mode: 'responsive', response_format: 'pcm' },
  }),
  JSON.stringify({ type: 'input_text.append', text }),
  JSON.stringify({ type: 'input_text.flush' }),
];

export const mistral: ProviderTransport = {
  providerId: 'mistral',
  apiKeyEnv: 'MISTRAL_API_KEY',

  synthesize: async ({ vendorModelId, providerVoiceId, text }) => {
    assertModel(vendorModelId);
    const { audio_data } = await requestJson<{ audio_data?: string }>(
      'POST',
      `${API}/v1/audio/speech`,
      headers(),
      { model: vendorModelId, input: text, voice_id: providerVoiceId, response_format: 'wav' },
      'mistral speech',
    );
    const bytes = audio_data ? decodeBase64Audio(audio_data) : new Uint8Array(0);
    if (!bytes.length) throw new TransportError('mistral speech returned empty audio');
    return { bytes, format: 'wav' };
  },

  createClone: async ({ displayName, sampleFiles }) => {
    const file = sampleFiles[0];
    if (!['.wav', '.mp3'].includes(extname(file).toLowerCase()))
      throw new TransportError(`Mistral voices take WAV or MP3, received ${file}`);
    const voice = await requestJson<{ id?: string }>(
      'POST',
      `${API}/v1/audio/voices`,
      headers(),
      {
        name: displayName,
        sample_audio: readFileSync(file).toString('base64'),
        sample_filename: basename(file),
        languages: ['en'],
        retention_notice: RETENTION_DAYS,
      },
      'mistral create voice',
    );
    if (!voice.id) throw new TransportError('mistral create voice returned no id');
    return voice.id;
  },

  ttfbPlanFor: (vendorModelId): TtfbPlan => {
    assertModel(vendorModelId);
    return {
      transport: 'websocket (PCM 24 kHz)',
      notes: `realtime WS /v1/audio/speech/realtime, model=${vendorModelId}, streaming_mode=responsive, pcm, preset voice ${BENCH_VOICE}; session.update, append and flush sent after connection open, t1 at the first non-empty speech.audio.delta`,
      trial: () =>
        wsTtfbTrial({
          url: `wss://api.mistral.ai/v1/audio/speech/realtime?model=${vendorModelId}`,
          headers: headers(),
          framesFor: () => mistralRealtimeFrames(BENCH_TEXT),
          jsonHasAudio: (payload) =>
            payload.type === 'speech.audio.delta' &&
            typeof payload.audio_data === 'string' &&
            payload.audio_data.length > 0,
          jsonError: (payload) =>
            payload.type === 'error' ? JSON.stringify(payload.error ?? payload) : null,
        }),
    };
  },
};
