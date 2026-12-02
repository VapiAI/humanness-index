/// <reference types="bun" />
/**
 * Cloned-voice-id registry: provider → source voice → provider voice id.
 *
 * The four licensed source voices (Clara, Emma, Godfrey, Nelliot) were
 * cloned on each provider once; every clip a provider's models generate
 * uses these clone ids. The static ids below match the clips already hosted
 * on the audio origin.
 *
 * New providers get their ids from `cloneVoices.ts`, which persists them to
 * pipeline/voices.local.json (gitignored, machine state). That file is
 * merged over this table at load, so freshly registered clones are
 * immediately usable by generateClips without a code edit.
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const SOURCE_VOICE_IDS = [
  'voice-clara',
  'voice-emma',
  'voice-godfrey',
  'voice-nelliot',
] as const;

export type SourceVoiceId = (typeof SOURCE_VOICE_IDS)[number];

export type VoiceMap = Partial<Record<SourceVoiceId, string>>;

/** Clone ids for the active source voices (match the hosted clips). */
const STATIC_CLONED_VOICE_IDS: Record<string, VoiceMap> = {
  // Falcon 2.1 instant clones of the licensed masters, created 2026-10-27.
  murf: {
    'voice-clara': 'cln_017930245726003MM_017931182460928G3',
    'voice-emma': 'cln_017930245726003MM_017931182516193HD',
    'voice-godfrey': 'cln_017930245726003MM_017931182581654CJ',
    'voice-nelliot': 'cln_017930245726003MM_017931182650377KC',
  },
  elevenlabs: {
    'voice-clara': 'ScCxrqX5aNtDVkIsrVZ1',
    'voice-emma': 'xMG5lL0U1x81qhneSMar',
    'voice-godfrey': '0jNCeOHaNZsiWL2WCbBV',
    'voice-nelliot': 'YcoL0DQXdQl4JjCqteDM',
  },
  // Fresh IVCs from the licensed source recordings, verified on both v4
  // models. Keep the earlier models' professional-clone map unchanged.
  'elevenlabs-v4': {
    'voice-clara': '8gfyLJBl74bSIkLdjo6i',
    'voice-emma': 'lMvwNeETciJrFHgoxr14',
    'voice-godfrey': 'bK0wdWcE86kPv8pU6AUv',
    'voice-nelliot': 'PC50bwd8nb5m2FErOfAW',
  },
  // Existing Vapi-owned V3 professional clones, recovered 2026-10-26.
  // Each lists sonic-3.6-2026-08-27 in fine_tunes.public_model_id.
  // Provider handles changed; arena voice identities and hosted hashes do not.
  cartesia: {
    'voice-clara': 'ab8dcf7d-107f-49b4-8a04-19e77470e6a5',
    'voice-emma': '2f3dc5c2-03c8-4e4f-a99a-75966faa7cec',
    'voice-godfrey': '09a27b75-0045-4195-b016-0f844a3a35a3',
    'voice-nelliot': 'b21691f2-a798-4835-8c1f-016a0d04f77c',
  },
  minimax: {
    // MiniMax voice_ids are caller-chosen at clone time, so the four source
    // voices use these canonical arena ids verbatim.
    'voice-clara': 'minimax-clara',
    'voice-emma': 'minimax-emma',
    'voice-godfrey': 'minimax-godfrey',
    'voice-nelliot': 'minimax-nelliot',
  },
  // Inworld: Index-made clones on the December 2026 workspace, used for
  // TTS-2 Flash. The TTS-1.5-max and TTS-2 clips came from earlier clones.
  inworld: {
    'voice-clara': 'velvet-topaz-2054__arena_clara',
    'voice-emma': 'velvet-topaz-2054__arena_emma',
    'voice-godfrey': 'velvet-topaz-2054__arena_godfrey',
    'voice-nelliot': 'velvet-topaz-2054__arena_nelliot',
  },
  // Slots for expansion providers, filled by `humanness:clone` into
  // voices.local.json (source masters in results/source-voices/originals/).
  // smallestai holds the Lightning v3.1 Pro clones; neuphonic's ids still live
  // in voices.local.json.
  smallestai: {
    'voice-clara': 'voice_GrWR5wZEzZ',
    'voice-emma': 'voice_LtCeGWohpE',
    'voice-godfrey': 'voice_8v8zY7NXV8',
    'voice-nelliot': 'voice_Xsli02dcMu',
  },
  neuphonic: {},
  hume: {},
  sesame: {},
  // Index-made instant clones (private Fish models) used for s3-pro. The
  // s2.1-pro clips were vendor-rendered on Fish's own clones.
  boson: {
    'voice-clara': 'voice_b142adf550c45360127d7d8dd5c36562c3efcf220cfea315001c186ba7601435',
    'voice-emma': 'voice_32f861524cb080a2812e0a741b018959bac86c4a24a16c99f41ae4e8e8f16f43',
    'voice-godfrey': 'voice_5f3f0a9464b22f93725e5f70ab0f10a3bb7f2c8c66bff445c5ced1b02302af8d',
    'voice-nelliot': 'voice_7ae4361115438c7b8aa96d5793c77dbba71d8035c8b5b225838cabfff9327ec4',
  },
  kugelaudio: {
    'voice-clara': '2775',
    'voice-emma': '2776',
    'voice-godfrey': '2777',
    'voice-nelliot': '2778',
  },
  heygen: {
    'voice-clara': '2359fb1102e84fde8b2d8c8408668595',
    'voice-emma': '1e0abdfee22048d59e0fa0fe78c6dc7d',
    'voice-godfrey': '639bd417489a43208aac358f75dfa1a1',
    'voice-nelliot': 'c24761f222344544917b46c1eb0be006',
  },
  vuilabs: {
    'voice-clara': 'humanness-clara',
    'voice-emma': 'humanness-emma',
    'voice-godfrey': 'humanness-godfrey',
  },
  fish: {
    'voice-clara': 'af14d6a71e344814b20b3ba3ac4f9aa8',
    'voice-emma': '941162604d2141a08e469c4d3077d236',
    'voice-godfrey': '5e4074ffeb9e47808acee51f586f7755',
    'voice-nelliot': '6b8feb6834864dcc839cec8e8905abd1',
  },
};

const LOCAL_VOICES_PATH = resolve(import.meta.dir, 'voices.local.json');

const loadLocalVoices = (): Record<string, VoiceMap> => {
  if (!existsSync(LOCAL_VOICES_PATH)) return {};
  return JSON.parse(readFileSync(LOCAL_VOICES_PATH, 'utf8')) as Record<
    string,
    VoiceMap
  >;
};

/** Static table merged with locally registered clones (local wins). */
export const clonedVoiceIds = (): Record<string, VoiceMap> => {
  const local = loadLocalVoices();
  const merged: Record<string, VoiceMap> = {};
  for (const providerId of new Set([
    ...Object.keys(STATIC_CLONED_VOICE_IDS),
    ...Object.keys(local),
  ])) {
    merged[providerId] = {
      ...STATIC_CLONED_VOICE_IDS[providerId],
      ...local[providerId],
    };
  }
  return merged;
};

/** Some model families need different clones without changing older renders. */
export const voiceMapKeyForModel = (providerId: string, vendorModelId?: string): string =>
  providerId === 'alibaba' && vendorModelId
    ? `alibaba:${vendorModelId}`
    : providerId === 'elevenlabs' &&
  (vendorModelId === 'eleven_v4' ||
    vendorModelId === 'eleven_v4_turbo' ||
    vendorModelId === 'eleven_v3_conversational')
    ? 'elevenlabs-v4'
    : providerId;

/** Voice map for a provider/model covering `voices`, or a clear missing-clone error. */
export const requireVoiceMap = (
  providerId: string,
  vendorModelId?: string,
  voices: readonly SourceVoiceId[] = SOURCE_VOICE_IDS,
): Record<SourceVoiceId, string> => {
  const mapKey = voiceMapKeyForModel(providerId, vendorModelId);
  const map = clonedVoiceIds()[mapKey] ?? {};
  const missing = voices.filter((voiceId) => !map[voiceId]);
  if (missing.length > 0) {
    throw new Error(
      `Voice map ${mapKey} is missing cloned voice ids for: ${missing.join(', ')}. ` +
        `Run \`bun run humanness:clone ${providerId} <source-clips-dir>\`` +
        (vendorModelId ? ' with --model <catalog-model-id>' : '') +
        ' first (see pipeline/RUNBOOK.md).',
    );
  }
  return map as Record<SourceVoiceId, string>;
};

export { LOCAL_VOICES_PATH };
