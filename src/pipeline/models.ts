/**
 * Pipeline model resolution.
 *
 * Registered models come straight from the registry (../catalog) so anything
 * in catalog/models.ts is generatable/benchable with zero extra wiring. The
 * NEW_MODELS table below covers models whose clips must be generated BEFORE
 * they enter the registry (the strict sequencing rule: clips uploaded +
 * verified first, registry second). Once a model is registered its registry
 * entry wins and the NEW_MODELS row is dead weight that can be deleted.
 */
import { MODEL_ENTRIES } from '../catalog';

export type PipelineModel = {
  /** Registry id (or future id for unregistered models). */
  id: string;
  slug: string;
  providerId: string;
  /** Frozen arena api id — feeds variant ids and audio content hashes. */
  arenaApiId: string;
  /** The model id the vendor's API expects. */
  vendorModelId: string;
  name: string;
  registered: boolean;
};

/**
 * Vendor API ids for registry entries whose frozen `apiModelId` is not the
 * literal id the provider endpoint accepts today.
 */
const VENDOR_MODEL_ID_OVERRIDES: Record<string, string> = {
  // Pin synthesis independently of Sonic 3.5's frozen arena identity and hashes.
  'cartesia-sonic-35': 'sonic-3.5-2026-05-04',
  // Inworld's registry ids are frozen without dots; the API wants the
  // `inworld-` prefixed dotted form (docs.inworld.ai/tts/tts-models).
  'inworld-tts-15-max': 'inworld-tts-1.5-max',
  'inworld-tts-2': 'inworld-tts-2',
  'inworld-tts-2-flash': 'inworld-tts-2-flash',
};

/**
 * Models whose clips are generated ahead of registration. providerId and
 * arenaApiId feed the audio content hashes, so they are FROZEN FOREVER once
 * a model's clips are hashed — graduated rows get deleted, never edited.
 */
const NEW_MODELS: PipelineModel[] = [
  // The Human baseline. FROZEN ids (provider/arenaApiId both `human`) feed the
  // clip hashes. It is not synthesized: real actors recorded the 20 lines and
  // ingestHumanClips.ts (humanness:human-clips) uploads them. The row keeps
  // the frozen ids documented in the pipeline; once `human` is registered in
  // catalog/models.ts the registry entry wins and pipelineModels() drops this
  // one (so it is harmless dead weight today, kept for the pre-registration
  // record). vendorModelId is a placeholder: there is no synthesis transport.
  {
    id: 'human',
    slug: 'human',
    providerId: 'human',
    arenaApiId: 'human',
    vendorModelId: 'human',
    name: 'Human',
    registered: false,
  },
  // The Inworld pair stays here until cloning is completed (the current
  // INWORLD_API_KEY lacks the `voices` write scope; see RUNBOOK.md).
  {
    // PARKED (2026-06-12): clips hosted + HEAD-verified, but Neuphonic's
    // API ignores the `model` field, so they came from the same served
    // pool as neuphonic-neu-hq's — registering both would put two names
    // on one system. Revisit if Neuphonic re-honors the field (the request
    // body did send `model: neu_fast`). Full story: RUNBOOK status table.
    id: 'neuphonic-neu-fast',
    slug: 'neuphonic-neu-fast',
    providerId: 'neuphonic',
    arenaApiId: 'neu-fast',
    vendorModelId: 'neu_fast',
    name: 'neu_fast',
    registered: false,
  },
  {
    id: 'inworld-tts-1',
    slug: 'inworld-tts-1',
    providerId: 'inworld',
    arenaApiId: 'tts-1',
    vendorModelId: 'inworld-tts-1',
    name: 'TTS-1',
    registered: false,
  },
  {
    id: 'inworld-tts-15-mini',
    slug: 'inworld-tts-1-5-mini',
    providerId: 'inworld',
    arenaApiId: 'tts-1-5-mini',
    vendorModelId: 'inworld-tts-1.5-mini',
    name: 'TTS-1.5 Mini',
    registered: false,
  },
  // Fish Audio s2.1-pro. Ids proposed in PR #3 (github.com/VapiAI/humanness-index/pull/3)
  // and FROZEN here, because the vendor-rendered clip set is hashed against them.
  {
    id: 'fish-s21-pro',
    slug: 'fish-s2-1-pro',
    providerId: 'fish',
    arenaApiId: 's2-1-pro',
    vendorModelId: 's2.1-pro',
    name: 's2.1-pro',
    registered: false,
  },
  // December 2026 expansion: ids are frozen once clips are hashed.
  {
    id: 'alibaba-qwen-audio-31-tts-plus',
    slug: 'alibaba-qwen-audio-3-1-tts-plus',
    providerId: 'alibaba',
    arenaApiId: 'qwen-audio-3-1-tts-plus',
    vendorModelId: 'qwen-audio-3.1-tts-plus',
    name: 'Qwen-Audio 3.1 TTS Plus',
    registered: false,
  },
  {
    id: 'alibaba-qwen-audio-31-tts-flash',
    slug: 'alibaba-qwen-audio-3-1-tts-flash',
    providerId: 'alibaba',
    arenaApiId: 'qwen-audio-3-1-tts-flash',
    vendorModelId: 'qwen-audio-3.1-tts-flash',
    name: 'Qwen-Audio 3.1 TTS Flash',
    registered: false,
  },
  {
    id: 'heygen-voice-1',
    slug: 'heygen-voice-1',
    providerId: 'heygen',
    arenaApiId: 'heygen-voice-1',
    vendorModelId: 'heygen-voice-1',
    name: 'Voice 1',
    registered: false,
  },
  {
    id: 'heygen-voice-1-turbo',
    slug: 'heygen-voice-1-turbo',
    providerId: 'heygen',
    arenaApiId: 'heygen-voice-1-turbo',
    vendorModelId: 'heygen-voice-1-turbo',
    name: 'Voice 1 Turbo',
    registered: false,
  },
  {
    id: 'stepfun-stepaudio-3-tts',
    slug: 'stepfun-stepaudio-3-tts',
    providerId: 'stepfun',
    arenaApiId: 'stepaudio-3-tts',
    vendorModelId: 'stepaudio-3-tts',
    name: 'StepAudio 3 TTS',
    registered: false,
  },
  {
    id: 'mistral-voxtral-3-tts',
    slug: 'mistral-voxtral-3-tts',
    providerId: 'mistral',
    arenaApiId: 'voxtral-mini-tts-3-0',
    vendorModelId: 'voxtral-mini-tts-3-0',
    name: 'Voxtral 3 TTS',
    registered: false,
  },
  {
    id: 'minimax-speech-28-hd',
    slug: 'minimax-speech-2-8-hd',
    providerId: 'minimax',
    arenaApiId: 'speech-2-8-hd',
    vendorModelId: 'speech-2.8-hd',
    name: 'Speech 2.8 HD',
    registered: false,
  },
  {
    id: 'soniox-tts-rt-v2',
    slug: 'soniox-tts-rt-v2',
    providerId: 'soniox',
    arenaApiId: 'tts-rt-v2',
    vendorModelId: 'tts-rt-v2',
    name: 'TTS Real-Time v2',
    registered: false,
  },
  {
    id: 'async-flash-v1-5',
    slug: 'async-flash-v1-5',
    providerId: 'async',
    arenaApiId: 'flash-v1-5',
    vendorModelId: 'async_flash_v1.5',
    name: 'Flash v1.5',
    registered: false,
  },
  {
    id: 'async-pro-v1-0',
    slug: 'async-pro-v1-0',
    providerId: 'async',
    arenaApiId: 'pro-v1-0',
    vendorModelId: 'async_pro_v1.0',
    name: 'Pro v1.0',
    registered: false,
  },
  {
    id: 'cambai-mars-8-1-flash',
    slug: 'cambai-mars-8-1-flash',
    providerId: 'cambai',
    arenaApiId: 'mars-8-1-flash',
    vendorModelId: 'mars-8.1-flash-beta',
    name: 'MARS 8.1 Flash',
    registered: false,
  },
  {
    id: 'vuilabs-luna-tts-1-5',
    slug: 'vuilabs-luna-tts-1-5',
    providerId: 'vuilabs',
    arenaApiId: 'luna-tts-1-5',
    vendorModelId: 'luna-tts-1.5',
    name: 'Luna TTS 1.5',
    registered: false,
  },
];

const registryModels = (): PipelineModel[] =>
  MODEL_ENTRIES.map((entry) => ({
    id: entry.id,
    slug: entry.slug,
    providerId: entry.providerId,
    arenaApiId: entry.arenaApiId,
    vendorModelId: VENDOR_MODEL_ID_OVERRIDES[entry.id] ?? entry.apiModelId,
    name: entry.name,
    registered: true,
  }));

/** Registry models first; NEW_MODELS rows only where not yet registered. */
export const pipelineModels = (): PipelineModel[] => {
  const fromRegistry = registryModels();
  const registeredIds = new Set(fromRegistry.map((model) => model.id));
  return [
    ...fromRegistry,
    ...NEW_MODELS.filter((model) => !registeredIds.has(model.id)),
  ];
};

/** Resolve by registry id, slug, or `provider/arenaApiId` key. */
export const resolvePipelineModel = (key: string): PipelineModel => {
  const models = pipelineModels();
  const match = models.find(
    (model) =>
      model.id === key ||
      model.slug === key ||
      `${model.providerId}/${model.arenaApiId}` === key,
  );
  if (!match) {
    const known = models
      .map((model) => `  ${model.id} (${model.providerId}/${model.arenaApiId})`)
      .join('\n');
    throw new Error(`Unknown model "${key}". Known models:\n${known}`);
  }
  return match;
};
