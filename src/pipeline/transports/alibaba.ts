/**
 * Alibaba Cloud Model Studio (international, Singapore) transport for
 * Qwen-Audio 3.1 TTS Plus and Flash. Written from the docs, not yet run live.
 * https://www.alibabacloud.com/help/en/model-studio/qwen-audio-tts-http-api
 * https://www.alibabacloud.com/help/en/model-studio/qwen-audio-tts-websocket-api
 * https://www.alibabacloud.com/help/en/model-studio/voice-clone-design-http-api
 *
 * Each cloned voice is bound to the target model it was created for, so
 * Plus and Flash need separate clones of every source voice.
 */
import { readFileSync } from 'node:fs';

import { requireEnv } from '../env';
import { sleep } from '../lib';
import { requireVoiceMap } from '../voices';
import { BENCH_TEXT, requestJson, throwForStatus } from './http';
import {
  TransportError,
  type ProviderTransport,
  type TtfbPlan,
} from './types';
import { handshakeWsTrial, type HandshakeStep } from './wsHandshake';

const SAMPLE_RATE = 24000;
const LANGUAGE_HINTS = ['en'];
const MAX_SAMPLE_BYTES = 10 * 1024 * 1024;

/** Workspace host when DASHSCOPE_WORKSPACE_ID is set, else the shared intl host. */
export const alibabaHost = (): string => {
  const workspace = process.env.DASHSCOPE_WORKSPACE_ID?.trim();
  return workspace
    ? `${workspace}.ap-southeast-1.maas.aliyuncs.com`
    : 'dashscope-intl.aliyuncs.com';
};

const api = (): string => `https://${alibabaHost()}/api/v1`;
const headers = (): Record<string, string> => ({
  Authorization: `Bearer ${requireEnv('DASHSCOPE_API_KEY')}`,
});

export const clonePrefix = (voiceKey: string): string =>
  voiceKey.replace(/^voice-/, '').replace(/[^a-z0-9]/gi, '').slice(0, 10);

export const audioDataUri = (file: string, bytes: Uint8Array): string => {
  const mime = /\.mp3$/i.test(file)
    ? 'audio/mpeg'
    : /\.m4a$/i.test(file)
      ? 'audio/mp4'
      : 'audio/wav';
  return `data:${mime};base64,${Buffer.from(bytes).toString('base64')}`;
};

const enroll = async <T>(input: Record<string, unknown>, label: string): Promise<T> => {
  const result = await requestJson<{ output?: T }>(
    'POST',
    `${api()}/services/audio/tts/customization`,
    headers(),
    { model: 'voice-enrollment', input },
    label,
  );
  if (!result.output) throw new TransportError(`${label} returned no output`);
  return result.output;
};

const taskFrame = (action: string, taskId: string, payload: object): string =>
  JSON.stringify({ header: { action, task_id: taskId, streaming: 'duplex' }, payload });

export const runTaskFrame = (taskId: string, vendorModelId: string, voice: string): string =>
  taskFrame('run-task', taskId, {
    task_group: 'audio',
    task: 'tts',
    function: 'SpeechSynthesizer',
    model: vendorModelId,
    parameters: {
      text_type: 'PlainText',
      voice,
      format: 'pcm',
      sample_rate: SAMPLE_RATE,
      language_hints: LANGUAGE_HINTS,
    },
    input: {},
  });

/** After task-started, send the line and finish-task; audio arrives as binary frames. */
export const alibabaTrialReply =
  (taskId: string, text: string) =>
  (payload: Record<string, unknown>): HandshakeStep | null => {
    const header = (payload.header ?? {}) as Record<string, unknown>;
    if (header.event === 'task-started')
      return {
        startClock: true,
        send: [
          taskFrame('continue-task', taskId, { input: { text } }),
          taskFrame('finish-task', taskId, { input: {} }),
        ],
      };
    if (header.event === 'task-failed')
      return { error: `${String(header.error_code)}: ${String(header.error_message)}` };
    return null;
  };

export const alibaba: ProviderTransport = {
  providerId: 'alibaba',
  apiKeyEnv: 'DASHSCOPE_API_KEY',

  synthesize: async ({ vendorModelId, providerVoiceId, text }) => {
    const result = await requestJson<{ output?: { audio?: { url?: string } } }>(
      'POST',
      `${api()}/services/audio/tts/SpeechSynthesizer`,
      headers(),
      {
        model: vendorModelId,
        input: {
          text,
          voice: providerVoiceId,
          format: 'wav',
          sample_rate: SAMPLE_RATE,
          language_hints: LANGUAGE_HINTS,
        },
      },
      'alibaba tts',
    );
    const url = result.output?.audio?.url;
    if (!url) throw new TransportError('alibaba tts returned no audio url');
    const audio = await fetch(url, { signal: AbortSignal.timeout(60_000) });
    await throwForStatus(audio, 'alibaba audio download');
    const bytes = new Uint8Array(await audio.arrayBuffer());
    if (bytes.length === 0) throw new TransportError('alibaba returned empty audio');
    return { bytes, format: 'wav' as const };
  },

  createClone: async ({ voiceKey, sampleFiles, vendorModelId }) => {
    if (!vendorModelId)
      throw new TransportError(
        'Alibaba clones are bound to one target model; createClone needs vendorModelId',
      );
    const sample = readFileSync(sampleFiles[0]);
    if (sample.length > MAX_SAMPLE_BYTES)
      throw new TransportError('Alibaba clone sample exceeds 10 MB');
    const { voice_id: voiceId } = await enroll<{ voice_id?: string }>(
      {
        action: 'create_voice',
        target_model: vendorModelId,
        prefix: clonePrefix(voiceKey),
        audio: audioDataUri(sampleFiles[0], sample),
        language_hints: LANGUAGE_HINTS,
      },
      'alibaba create_voice',
    );
    if (!voiceId) throw new TransportError('alibaba create_voice returned no voice_id');
    for (let attempt = 0; attempt < 90; attempt += 1) {
      if (attempt) await sleep(2000);
      const { status } = await enroll<{ status?: string }>(
        { action: 'query_voice', voice_id: voiceId },
        'alibaba query_voice',
      );
      if (status === 'OK') return voiceId;
      if (status !== 'DEPLOYING')
        throw new TransportError(`Alibaba voice ${voiceId} failed review (${status})`);
    }
    throw new TransportError(
      `Alibaba voice ${voiceId} is still deploying; record it with --record once OK`,
    );
  },

  ttfbPlanFor: (vendorModelId): TtfbPlan => ({
    transport: 'websocket (PCM 24 kHz)',
    notes: `duplex WS wss://${alibabaHost()}/api-ws/v1/inference, ${vendorModelId}, arena Clara clone, pcm 24 kHz, language_hints en; connectMs covers open + run-task/task-started; t0 at continue-task, t1 at first binary audio frame`,
    trial: () => {
      const taskId = crypto.randomUUID();
      const voice = requireVoiceMap('alibaba', vendorModelId)['voice-clara'];
      return handshakeWsTrial({
        url: `wss://${alibabaHost()}/api-ws/v1/inference`,
        headers: headers(),
        onOpen: () => [runTaskFrame(taskId, vendorModelId, voice)],
        onJson: alibabaTrialReply(taskId, BENCH_TEXT),
      });
    },
  }),
};
