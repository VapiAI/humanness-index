import { afterEach, describe, expect, it, spyOn } from 'bun:test';

import {
  alibaba,
  alibabaHost,
  alibabaTrialReply,
  audioDataUri,
  clonePrefix,
  runTaskFrame,
} from './alibaba';
import { RateLimitedError } from './types';
import { handshakeWsTrial } from './wsHandshake';

const originalKey = process.env.DASHSCOPE_API_KEY;
const originalWorkspace = process.env.DASHSCOPE_WORKSPACE_ID;
const realWebSocket = globalThis.WebSocket;
afterEach(() => {
  if (originalKey === undefined) delete process.env.DASHSCOPE_API_KEY;
  else process.env.DASHSCOPE_API_KEY = originalKey;
  if (originalWorkspace === undefined) delete process.env.DASHSCOPE_WORKSPACE_ID;
  else process.env.DASHSCOPE_WORKSPACE_ID = originalWorkspace;
  globalThis.WebSocket = realWebSocket;
});

const mockFetch = (handler: (url: string, init?: RequestInit) => Response) =>
  spyOn(globalThis, 'fetch').mockImplementation(
    Object.assign(async (url: RequestInfo | URL, init?: RequestInit) => handler(String(url), init), {
      preconnect: fetch.preconnect,
    }),
  );

describe('Alibaba Qwen-Audio 3.1', () => {
  it('builds hosts, clone prefixes and sample data URIs', () => {
    delete process.env.DASHSCOPE_WORKSPACE_ID;
    expect(alibabaHost()).toBe('dashscope-intl.aliyuncs.com');
    process.env.DASHSCOPE_WORKSPACE_ID = 'llm-abc';
    expect(alibabaHost()).toBe('llm-abc.ap-southeast-1.maas.aliyuncs.com');
    expect(clonePrefix('voice-nelliot')).toBe('nelliot');
    expect(audioDataUri('a/clara.wav', new Uint8Array([1, 2]))).toBe('data:audio/wav;base64,AQI=');
    expect(audioDataUri('clara.MP3', new Uint8Array([1]))).toStartWith('data:audio/mpeg;base64,');
  });

  it('synthesizes English WAV and downloads the returned URL', async () => {
    process.env.DASHSCOPE_API_KEY = 'test-key';
    delete process.env.DASHSCOPE_WORKSPACE_ID;
    const calls: { url: string; init?: RequestInit }[] = [];
    const mock = mockFetch((url, init) => {
      calls.push({ url, init });
      return url.endsWith('/SpeechSynthesizer')
        ? Response.json({ output: { audio: { url: 'https://oss.example/a.wav' } } })
        : new Response(new Uint8Array([82, 73, 70, 70]));
    });
    try {
      const result = await alibaba.synthesize!({
        vendorModelId: 'qwen-audio-3.1-tts-flash',
        providerVoiceId: 'qwen-audio-3.1-tts-flash-clara-x',
        text: 'Hello.',
      });
      expect(calls[0].url).toBe(
        'https://dashscope-intl.aliyuncs.com/api/v1/services/audio/tts/SpeechSynthesizer',
      );
      expect(new Headers(calls[0].init?.headers).get('Authorization')).toBe('Bearer test-key');
      expect(JSON.parse(String(calls[0].init?.body))).toEqual({
        model: 'qwen-audio-3.1-tts-flash',
        input: {
          text: 'Hello.',
          voice: 'qwen-audio-3.1-tts-flash-clara-x',
          format: 'wav',
          sample_rate: 24000,
          language_hints: ['en'],
        },
      });
      expect(calls[1].url).toBe('https://oss.example/a.wav');
      expect(result).toEqual({ bytes: new Uint8Array([82, 73, 70, 70]), format: 'wav' });
    } finally {
      mock.mockRestore();
    }
  });

  it('binds a clone to the target model and waits for review', async () => {
    process.env.DASHSCOPE_API_KEY = 'test-key';
    const bodies: Record<string, unknown>[] = [];
    const mock = mockFetch((_url, init) => {
      const body = JSON.parse(String(init?.body)) as { input: Record<string, unknown> };
      bodies.push(body);
      return Response.json({
        output:
          body.input.action === 'create_voice' ? { voice_id: 'v-clara' } : { status: 'OK' },
      });
    });
    try {
      await expect(
        alibaba.createClone!({ voiceKey: 'voice-clara', displayName: 'Arena Clara', sampleFiles: [] }),
      ).rejects.toThrow('vendorModelId');
      const id = await alibaba.createClone!({
        voiceKey: 'voice-clara',
        displayName: 'Arena Clara',
        sampleFiles: [import.meta.path],
        vendorModelId: 'qwen-audio-3.1-tts-plus',
      } as Parameters<NonNullable<typeof alibaba.createClone>>[0]);
      expect(id).toBe('v-clara');
      expect(bodies[0]).toMatchObject({
        model: 'voice-enrollment',
        input: { action: 'create_voice', target_model: 'qwen-audio-3.1-tts-plus', prefix: 'clara' },
      });
      expect(bodies[1]).toEqual({
        model: 'voice-enrollment',
        input: { action: 'query_voice', voice_id: 'v-clara' },
      });
    } finally {
      mock.mockRestore();
    }
  });

  it('runs the duplex task protocol and times the first binary frame', async () => {
    const sent: { header: Record<string, unknown>; payload: Record<string, unknown> }[] = [];
    let failTask = false;
    class FakeSocket {
      binaryType = '';
      onopen?: () => void;
      onmessage?: (event: { data: unknown }) => void;
      constructor() {
        queueMicrotask(() => this.onopen?.());
      }
      send(frame: string) {
        const parsed = JSON.parse(frame);
        sent.push(parsed);
        const action = parsed.header.action;
        if (action === 'run-task')
          queueMicrotask(() =>
            this.onmessage?.({
              data: JSON.stringify(
                failTask
                  ? { header: { event: 'task-failed', error_code: 'Throttling.RateQuota', error_message: 'slow down' } }
                  : { header: { event: 'task-started' } },
              ),
            }),
          );
        if (action === 'finish-task')
          queueMicrotask(() => this.onmessage?.({ data: new Uint8Array([1, 2]).buffer }));
      }
      close() {}
    }
    globalThis.WebSocket = FakeSocket as unknown as typeof WebSocket;
    const trial = () =>
      handshakeWsTrial({
        url: 'wss://example/api-ws/v1/inference',
        headers: {},
        onOpen: () => [runTaskFrame('task-1', 'qwen-audio-3.1-tts-flash', 'v-clara')],
        onJson: alibabaTrialReply('task-1', 'Bench line.'),
      });
    expect((await trial()).ttfbMs).toBeGreaterThanOrEqual(0);
    expect(sent.map((frame) => frame.header.action)).toEqual(['run-task', 'continue-task', 'finish-task']);
    expect(sent.every((frame) => frame.header.task_id === 'task-1')).toBe(true);
    expect(sent[0].payload.parameters).toMatchObject({ voice: 'v-clara', format: 'pcm', sample_rate: 24000 });
    expect(sent[1].payload.input).toEqual({ text: 'Bench line.' });
    failTask = true;
    await expect(trial()).rejects.toBeInstanceOf(RateLimitedError);
  });
});
