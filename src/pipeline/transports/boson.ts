/**
 * Boson AI Higgs TTS 3 / 3.1: saved custom voices (reference clip plus its
 * verbatim transcript), WAV synthesis, and raw PCM HTTP streaming for TTFB.
 * Written from the public docs before a key existed (2026-12-01).
 * https://docs.boson.ai/models/higgs-tts/voices
 * https://docs.boson.ai/api-reference/audio/create-a-voice
 * https://docs.boson.ai/models/higgs-tts/streaming
 */
import { existsSync, readFileSync } from 'node:fs';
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

const API = 'https://api.boson.ai/v1';
const MAX_SAMPLE_BYTES = 10 * 1024 * 1024;

const headers = (): Record<string, string> => ({
  authorization: `Bearer ${requireEnv('BOSON_API_KEY')}`,
});

/** Boson requires a verbatim transcript of the sample, kept beside it as `<name>.txt`. */
export const bosonTranscriptFor = (samplePath: string): string => {
  const path = `${samplePath.replace(/\.[^./]+$/, '')}.txt`;
  const text = existsSync(path) ? readFileSync(path, 'utf8').trim() : '';
  if (!text)
    throw new TransportError(
      `Boson cloning needs a verbatim transcript of the sample in ${path}`,
    );
  return text;
};

export const bosonSpeechBody = (
  model: string,
  voice: string,
  text: string,
  stream: boolean,
): object => ({
  model,
  input: text,
  voice,
  language: 'eng',
  ...(stream ? { stream: true, response_format: 'pcm' } : { response_format: 'wav' }),
});

export const boson: ProviderTransport = {
  providerId: 'boson',
  apiKeyEnv: 'BOSON_API_KEY',

  synthesize: async ({ vendorModelId, providerVoiceId, text }) => ({
    bytes: await postJsonForBytes(
      `${API}/audio/speech`,
      headers(),
      bosonSpeechBody(vendorModelId, providerVoiceId, text, false),
      'boson audio/speech',
    ),
    format: 'wav' as const,
  }),

  createClone: async ({ displayName, sampleFiles }) => {
    if (sampleFiles.length !== 1)
      throw new TransportError(
        'Boson needs exactly one sample per voice (5-30 s clean speech, <=10 MB)',
      );
    const transcript = bosonTranscriptFor(sampleFiles[0]);
    const sample = readFileSync(sampleFiles[0]);
    if (!sample.length || sample.length > MAX_SAMPLE_BYTES)
      throw new TransportError('Boson sample is empty or exceeds 10 MB');
    const form = new FormData();
    form.append(
      'ref_audio',
      new Blob([sample], { type: 'audio/wav' }),
      basename(sampleFiles[0]),
    );
    form.append('ref_text', transcript);
    form.append('title', displayName);
    // Idempotent server-side: the same audio returns the same voice_<sha256>.
    const voice = await postFormForJson<{ voice_id?: string }>(
      `${API}/audio/voices`,
      headers(),
      form,
      'boson audio/voices',
    );
    if (!voice.voice_id?.startsWith('voice_'))
      throw new TransportError('Boson clone response contains no voice_id');
    return voice.voice_id;
  },

  ttfbPlanFor: (vendorModelId): TtfbPlan => ({
    transport: 'http-stream (raw PCM 24 kHz)',
    notes: `POST /v1/audio/speech stream=true response_format=pcm (s16le mono 24 kHz), model=${vendorModelId}, arena Clara saved voice; first body byte`,
    trial: () =>
      httpStreamTrial(
        `${API}/audio/speech`,
        {
          method: 'POST',
          headers: { ...headers(), 'content-type': 'application/json' },
          body: JSON.stringify(
            bosonSpeechBody(
              vendorModelId,
              requireVoiceMap('boson')['voice-clara'],
              BENCH_TEXT,
              true,
            ),
          ),
        },
        anyBytesMarker,
      ),
  }),
};
