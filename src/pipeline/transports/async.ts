/**
 * Async (async.com) Flash v1.5 and Pro v1.0: instant clones, streamed PCM
 * synthesis and first-audio timing over an established WebSocket. Written from
 * the docs 2026-12-01, not yet run against the API.
 * https://docs.async.com/clone-voice-16699697e0
 * https://docs.async.com/text-to-speech-stream-16699696e0
 * https://docs.async.com/text-to-speech-websocket-3477526w0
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

const API = 'https://api.async.com';
const VERSION = 'v1';
const SYNTH_SAMPLE_RATE = 44100;
const BENCH_SAMPLE_RATE = 24000;
const MAX_SAMPLE_BYTES = 10 * 1024 * 1024;

const apiKey = (): string => requireEnv('ASYNC_API_KEY');
const headers = (): Record<string, string> => ({ 'x-api-key': apiKey(), version: VERSION });

/** Async error frames carry string codes; tag rate limits so the bench backs off. */
export const asyncWsError = (payload: Record<string, unknown>): string | null => {
  if (!payload.error_code) return null;
  const code = String(payload.error_code);
  const rateLimited = code.includes('RATE_LIMIT') || code.includes('TOO_MANY');
  return `${rateLimited ? '429 ' : ''}${JSON.stringify(payload)}`;
};

const findOwnVoice = async (name: string): Promise<string | undefined> => {
  const { voices } = await requestJson<{ voices: { voice_id: string; name: string }[] }>(
    'POST',
    `${API}/voices`,
    headers(),
    { my_voice: true, limit: 100 },
    'async list voices',
  );
  return voices.find((voice) => voice.name === name)?.voice_id;
};

export const asyncTts: ProviderTransport = {
  providerId: 'async',
  apiKeyEnv: 'ASYNC_API_KEY',

  synthesize: async ({ vendorModelId, providerVoiceId, text }) => ({
    bytes: await postJsonForBytes(
      `${API}/text_to_speech/streaming`,
      headers(),
      {
        model_id: vendorModelId,
        transcript: text,
        voice: { mode: 'id', id: providerVoiceId },
        output_format: {
          container: 'raw',
          encoding: 'pcm_s16le',
          sample_rate: SYNTH_SAMPLE_RATE,
        },
        language: 'en',
      },
      'async tts stream',
    ),
    format: 'pcm',
    sampleRate: SYNTH_SAMPLE_RATE,
  }),

  createClone: async ({ displayName, sampleFiles }) => {
    // The default account quota is three clones, so never duplicate one.
    const existing = await findOwnVoice(displayName);
    if (existing) return existing;
    const sample = readFileSync(sampleFiles[0]);
    if (!sample.length || sample.length > MAX_SAMPLE_BYTES)
      throw new TransportError('Async sample is empty or exceeds 10 MB (min 3 s speech)');
    const form = new FormData();
    form.append('name', displayName);
    form.append(
      'audio',
      new Blob([sample], { type: 'audio/wav' }),
      basename(sampleFiles[0]),
    );
    const result = await postFormForJson<{ id?: string }>(
      `${API}/voices/clone`,
      headers(),
      form,
      'async clone voice',
    );
    if (!result.id) throw new TransportError('Async clone response contains no id');
    return result.id;
  },

  ttfbPlanFor: (vendorModelId): TtfbPlan => ({
    transport: 'websocket (PCM 24 kHz)',
    notes:
      'wss://api.async.com/text_to_speech/websocket/ws; arena Clara clone; en; raw pcm_s16le 24 kHz; initializeConnection + full text with force; init send after connection open to first nonempty audio; includes network RTT.',
    trial: () => {
      const query = new URLSearchParams({ api_key: apiKey(), version: VERSION });
      return wsTtfbTrial({
        url: `wss://api.async.com/text_to_speech/websocket/ws?${query}`,
        framesFor: () => [
          JSON.stringify({
            model_id: vendorModelId,
            voice: { mode: 'id', id: requireVoiceMap('async')['voice-clara'] },
            output_format: {
              container: 'raw',
              encoding: 'pcm_s16le',
              sample_rate: BENCH_SAMPLE_RATE,
            },
            language: 'en',
          }),
          JSON.stringify({ transcript: `${BENCH_TEXT} `, force: true }),
        ],
        jsonHasAudio: (payload) =>
          typeof payload.audio === 'string' && payload.audio.length > 0,
        jsonError: asyncWsError,
      });
    },
  }),
};
