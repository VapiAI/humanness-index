/**
 * WebSocket TTFB trial for protocols that need a server acknowledgement
 * (session or task started) before text may be sent. connectMs covers the
 * socket open plus that handshake; t0 is taken just before the text frames
 * are sent and t1 at the first non-empty audio, matching the pre-established
 * connection methodology of wsTtfbTrial.
 */
import { RateLimitedError, TransportError, type TtfbTrialResult } from './types';

export type HandshakeStep = {
  send?: string[];
  /** Start the clock immediately before sending `send` (the text frames). */
  startClock?: boolean;
  audio?: boolean;
  error?: string;
};

type HandshakeTrialSpec = {
  url: string;
  headers: Record<string, string>;
  onOpen: () => string[];
  onJson: (payload: Record<string, unknown>) => HandshakeStep | null;
  timeoutMs?: number;
};

export const handshakeWsTrial = (spec: HandshakeTrialSpec): Promise<TtfbTrialResult> =>
  new Promise((resolve, reject) => {
    const tConnect = performance.now();
    // Bun accepts an options object with headers; the DOM signature does not.
    const ws = new WebSocket(spec.url, { headers: spec.headers } as unknown as string[]);
    ws.binaryType = 'arraybuffer';
    let t0 = 0;
    let connectMs = 0;
    let settled = false;
    const finish = (settle: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        ws.close();
      } catch {
        // already closed
      }
      settle();
    };
    const timer = setTimeout(() => {
      finish(() => reject(new TransportError('no audio within timeout')));
    }, spec.timeoutMs ?? 30_000);

    const act = (step: HandshakeStep | null, now: number) => {
      if (!step || settled) return;
      if (step.error) {
        const detail = step.error.slice(0, 300);
        finish(() =>
          reject(
            /429|throttl/i.test(detail)
              ? new RateLimitedError(detail)
              : new TransportError(`provider error: ${detail}`),
          ),
        );
        return;
      }
      if (step.audio) {
        if (t0 > 0) finish(() => resolve({ ttfbMs: now - t0, connectMs }));
        return;
      }
      if (step.startClock) {
        t0 = performance.now();
        connectMs = t0 - tConnect;
      }
      try {
        for (const frame of step.send ?? []) ws.send(frame);
      } catch (error) {
        finish(() => reject(error));
      }
    };

    ws.onopen = () => act({ send: spec.onOpen() }, performance.now());
    ws.onmessage = (event: MessageEvent) => {
      const now = performance.now();
      const data: unknown = event.data;
      if (data instanceof ArrayBuffer) {
        if (data.byteLength > 0) act({ audio: true }, now);
        return;
      }
      if (typeof data !== 'string') return;
      let payload: Record<string, unknown>;
      try {
        payload = JSON.parse(data) as Record<string, unknown>;
      } catch {
        return;
      }
      act(spec.onJson(payload), now);
    };
    ws.onerror = () => {
      finish(() => reject(new TransportError('websocket error')));
    };
    ws.onclose = (event: CloseEvent) => {
      finish(() =>
        reject(
          new TransportError(
            `websocket closed before audio (code ${event.code} ${event.reason})`.trim(),
          ),
        ),
      );
    };
  });
