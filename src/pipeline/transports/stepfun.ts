/**
 * StepFun (international platform) transport for StepAudio 3 TTS. Written
 * from the docs, not yet run live.
 * https://platform.stepfun.ai/docs/en/api-reference/audio/create-audio
 * https://platform.stepfun.ai/docs/en/api-reference/audio/ws-audio
 * https://platform.stepfun.ai/docs/en/api-reference/audio/create-voice
 *
 * The create-voice reference only names stepaudio-2.5-tts, but pricing lists
 * a stepaudio-3-tts cloning SKU and voices are tracked per cloning model, so
 * clones are created against stepaudio-3-tts. Cloned voices support only en/zh.
 */
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

import { requireEnv } from '../env';
import { requireVoiceMap } from '../voices';
import { BENCH_TEXT, postFormForJson, postJsonForBytes, requestJson } from './http';
import { TransportError, type ProviderTransport, type TtfbPlan } from './types';
import { handshakeWsTrial, type HandshakeStep } from './wsHandshake';

const API = 'https://api.stepfun.ai/v1';
const CLONE_MODEL = 'stepaudio-3-tts';
const SAMPLE_RATE = 24000;

const headers = (): Record<string, string> => ({
  Authorization: `Bearer ${requireEnv('STEPFUN_API_KEY')}`,
});

export const speechBody = (vendorModelId: string, voice: string, text: string): object => ({
  model: vendorModelId,
  input: text,
  voice,
  language: 'en',
  response_format: 'wav',
  sample_rate: SAMPLE_RATE,
});

/** connection.done -> tts.create; response.created -> text + done; audio.delta is first audio. */
export const stepfunTrialReply = (voiceId: string, text: string) => {
  let sessionId = '';
  const event = (type: string, data: object = {}): string =>
    JSON.stringify({ type, data: { session_id: sessionId, ...data } });
  return (payload: Record<string, unknown>): HandshakeStep | null => {
    const data = (payload.data ?? {}) as Record<string, unknown>;
    switch (payload.type) {
      case 'tts.connection.done':
        sessionId = String(data.session_id ?? '');
        return {
          send: [
            event('tts.create', {
              voice_id: voiceId,
              language: 'en',
              response_format: 'pcm',
              sample_rate: SAMPLE_RATE,
            }),
          ],
        };
      case 'tts.response.created':
        return {
          startClock: true,
          send: [event('tts.text.delta', { text }), event('tts.text.done')],
        };
      case 'tts.response.audio.delta':
        return typeof data.audio === 'string' && data.audio.length > 0 ? { audio: true } : null;
      case 'tts.response.error':
        return { error: JSON.stringify(data) };
      default:
        return null;
    }
  };
};

export const stepfun: ProviderTransport = {
  providerId: 'stepfun',
  apiKeyEnv: 'STEPFUN_API_KEY',

  synthesize: async ({ vendorModelId, providerVoiceId, text }) => ({
    bytes: await postJsonForBytes(
      `${API}/audio/speech`,
      headers(),
      speechBody(vendorModelId, providerVoiceId, text),
      'stepfun speech',
    ),
    format: 'wav' as const,
  }),

  createClone: async ({ sampleFiles }) => {
    const form = new FormData();
    form.append('purpose', 'storage');
    form.append(
      'file',
      new Blob([readFileSync(sampleFiles[0])], {
        type: /\.mp3$/i.test(sampleFiles[0]) ? 'audio/mpeg' : 'audio/wav',
      }),
      basename(sampleFiles[0]),
    );
    const file = await postFormForJson<{ id?: string }>(
      `${API}/files`,
      headers(),
      form,
      'stepfun file upload',
    );
    if (!file.id) throw new TransportError('stepfun file upload returned no id');
    const voice = await requestJson<{ id?: string }>(
      'POST',
      `${API}/audio/voices`,
      headers(),
      { model: CLONE_MODEL, file_id: file.id },
      'stepfun create voice',
    );
    if (!voice.id) throw new TransportError('stepfun create voice returned no id');
    return voice.id;
  },

  ttfbPlanFor: (vendorModelId): TtfbPlan => ({
    transport: 'websocket (PCM 24 kHz)',
    notes: `wss://api.stepfun.ai/v1/realtime/audio?model=${vendorModelId}, arena Clara clone, en, pcm 24 kHz, default mode; connectMs covers open + connection.done + tts.create/response.created; t0 at tts.text.delta, t1 at first non-empty audio.delta`,
    trial: () =>
      handshakeWsTrial({
        url: `wss://api.stepfun.ai/v1/realtime/audio?model=${encodeURIComponent(vendorModelId)}`,
        headers: headers(),
        onOpen: () => [],
        onJson: stepfunTrialReply(requireVoiceMap('stepfun')['voice-clara'], BENCH_TEXT),
      }),
  }),
};
