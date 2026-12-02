import { afterEach, describe, expect, it, spyOn } from 'bun:test';

import { stepfun, stepfunTrialReply } from './stepfun';
import { RateLimitedError } from './types';
import { handshakeWsTrial } from './wsHandshake';

const originalKey = process.env.STEPFUN_API_KEY;
const realWebSocket = globalThis.WebSocket;
afterEach(() => {
  if (originalKey === undefined) delete process.env.STEPFUN_API_KEY;
  else process.env.STEPFUN_API_KEY = originalKey;
  globalThis.WebSocket = realWebSocket;
});

describe('StepFun StepAudio 3 TTS', () => {
  it('synthesizes English WAV over the speech endpoint', async () => {
    process.env.STEPFUN_API_KEY = 'test-key';
    let endpoint = '';
    let request: RequestInit | undefined;
    const mock = spyOn(globalThis, 'fetch').mockImplementation(
      Object.assign(
        async (url: RequestInfo | URL, init?: RequestInit) => {
          endpoint = String(url);
          request = init;
          return new Response(new Uint8Array([82, 73, 70, 70]));
        },
        { preconnect: fetch.preconnect },
      ),
    );
    try {
      const result = await stepfun.synthesize!({
        vendorModelId: 'stepaudio-3-tts',
        providerVoiceId: 'voice-tone-x',
        text: 'Hello.',
      });
      expect(endpoint).toBe('https://api.stepfun.ai/v1/audio/speech');
      expect(new Headers(request?.headers).get('Authorization')).toBe('Bearer test-key');
      expect(JSON.parse(String(request?.body))).toEqual({
        model: 'stepaudio-3-tts',
        input: 'Hello.',
        voice: 'voice-tone-x',
        language: 'en',
        response_format: 'wav',
        sample_rate: 24000,
      });
      expect(result.format).toBe('wav');
    } finally {
      mock.mockRestore();
    }
  });

  it('uploads the sample for storage, then clones it', async () => {
    process.env.STEPFUN_API_KEY = 'test-key';
    let form: FormData | undefined;
    let voiceBody: unknown;
    const mock = spyOn(globalThis, 'fetch').mockImplementation(
      Object.assign(
        async (url: RequestInfo | URL, init?: RequestInit) => {
          if (String(url).endsWith('/v1/files')) {
            form = init?.body as FormData;
            return Response.json({ id: 'file-1' });
          }
          expect(String(url)).toBe('https://api.stepfun.ai/v1/audio/voices');
          voiceBody = JSON.parse(String(init?.body));
          return Response.json({ id: 'voice-tone-1', object: 'audio.voice' });
        },
        { preconnect: fetch.preconnect },
      ),
    );
    try {
      const id = await stepfun.createClone!({
        voiceKey: 'voice-clara',
        displayName: 'Arena Clara',
        sampleFiles: [import.meta.path],
      });
      expect(id).toBe('voice-tone-1');
      expect(form?.get('purpose')).toBe('storage');
      expect(form?.get('file')).toBeInstanceOf(Blob);
      expect(voiceBody).toEqual({ model: 'stepaudio-3-tts', file_id: 'file-1' });
    } finally {
      mock.mockRestore();
    }
  });

  it('creates the session before sending text and times the first audio delta', async () => {
    const sent: { type: string; data: Record<string, unknown> }[] = [];
    let errorCode = '';
    class FakeSocket {
      binaryType = '';
      onopen?: () => void;
      onmessage?: (event: { data: string }) => void;
      constructor() {
        queueMicrotask(() => {
          this.onopen?.();
          this.reply('tts.connection.done', { session_id: 's-1' });
        });
      }
      reply(type: string, data: object) {
        queueMicrotask(() => this.onmessage?.({ data: JSON.stringify({ type, data }) }));
      }
      send(frame: string) {
        const event = JSON.parse(frame);
        sent.push(event);
        if (event.type === 'tts.create')
          this.reply(
            errorCode ? 'tts.response.error' : 'tts.response.created',
            errorCode ? { code: errorCode, message: 'rate limited' } : { session_id: 's-1' },
          );
        if (event.type === 'tts.text.done') {
          this.reply('tts.response.audio.delta', { audio: '', status: 'unfinished' });
          this.reply('tts.response.audio.delta', { audio: 'AQI=', status: 'unfinished' });
        }
      }
      close() {}
    }
    globalThis.WebSocket = FakeSocket as unknown as typeof WebSocket;
    const trial = () =>
      handshakeWsTrial({
        url: 'wss://api.stepfun.ai/v1/realtime/audio?model=stepaudio-3-tts',
        headers: {},
        onOpen: () => [],
        onJson: stepfunTrialReply('voice-tone-1', 'Bench line.'),
      });
    expect((await trial()).ttfbMs).toBeGreaterThanOrEqual(0);
    expect(sent.map((event) => event.type)).toEqual(['tts.create', 'tts.text.delta', 'tts.text.done']);
    expect(sent.every((event) => event.data.session_id === 's-1')).toBe(true);
    expect(sent[0].data).toMatchObject({ voice_id: 'voice-tone-1', response_format: 'pcm', sample_rate: 24000 });
    expect(sent[1].data.text).toBe('Bench line.');
    errorCode = '429';
    await expect(trial()).rejects.toBeInstanceOf(RateLimitedError);
  });
});
