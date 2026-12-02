/**
 * The 13 provider entries. ORDER IS FROZEN: it feeds the arena PROVIDERS
 * array in server/catalog.ts, whose order shapes the derived MODELS array
 * (and so the first-paint identity surfaces). Append new providers at the
 * end, before any unlisted ones.
 *
 * Stats provenance: verified against official provider docs/pricing pages as
 * of June 2026 (see each Sourced). Prices are published pay-as-you-go API
 * rates normalized to USD per 1M characters; unsourced prices are omitted
 * and render as a dash.
 */
import type { ProviderEntry } from './types';

export const PROVIDER_ENTRIES: ProviderEntry[] = [
  {
    id: 'elevenlabs',
    slug: 'elevenlabs',
    name: 'ElevenLabs',
    websiteUrl: 'https://elevenlabs.io',
    mark: 'elevenlabs.svg',
    monogram: '11',
    stats: {
      languages: {
        value: 32,
        sourceUrl: 'https://elevenlabs.io/docs/overview/models',
        asOf: '2026-06-10',
        note: 'Low-latency tier default (Turbo/Flash v2.5); Turbo v2 and Flash v2 are English-only, Multilingual v2 lists 29, and Eleven v3 lists 70+, encoded per model.',
      },
      pricing: {
        value: '$50',
        sourceUrl: 'https://elevenlabs.io/pricing/api',
        asOf: '2026-06-10',
        note: 'ElevenAPI pay-as-you-go: Flash/Turbo $0.05 per 1k characters = $50 per 1M. Eleven v3 and Multilingual v2 bill $0.10 per 1k ($100 per 1M), encoded per model.',
      },
    },
    copy: [
      {
        heading: 'About ElevenLabs',
        paragraphs: [
          'ElevenLabs is the incumbent voice platform, with model families that span ultra low latency conversational agents to maximum expressiveness. Latency and language coverage vary sharply across those families, so every ElevenLabs model on the Humanness Index™ carries its own figures rather than one provider-wide number.',
        ],
        sourceUrls: ['https://elevenlabs.io/docs/overview/models'],
      },
      {
        heading: 'Model families and pricing',
        paragraphs: [
          'Six ElevenLabs models compete in the arena, spanning the Turbo, Flash, v3, and v4 families; Multilingual v2 and Turbo v2.5 are retired from battles but retain their pages. Published API rates vary by model: as of October 2026, Eleven v4 is $80 per million characters and v4 Turbo is $40 per million. Each model carries its own sourced pricing and measurement date.',
        ],
        sourceUrls: [
          'https://elevenlabs.io/docs/overview/models',
          'https://elevenlabs.io/pricing/api',
        ],
      },
    ],
  },
  {
    id: 'cartesia',
    slug: 'cartesia',
    name: 'Cartesia',
    websiteUrl: 'https://cartesia.ai',
    mark: 'cartesia.png',
    stats: {
      languages: {
        value: 42,
        sourceUrl: 'https://docs.cartesia.ai',
        asOf: '2026-06-10',
        note: 'Sonic 3 and 3.5; earlier Sonic and Sonic 2 shipped 15, encoded per model.',
      },
      pricing: {
        value: '$50',
        sourceUrl: 'https://www.cartesia.ai/pricing',
        asOf: '2026-10-26',
        note: 'The displayed $50 per 1M characters is the effective rate of Pro included credits ($5/month for 100K), assuming full use, rather than an overage rate. Startup included credits are about $39.20/1M ($49 for 1.25M); Scale about $37.38/1M ($299 for 8M). Overages cost $65/$45/$38 per 1M credits on Pro/Startup/Scale. TTS uses approximately 1 credit per character; preprocessing can affect usage (docs.cartesia.ai/pricing). Professional voice clones require Startup or higher; custom Enterprise rates may differ.',
      },
    },
    copy: [
      {
        heading: 'About Cartesia',
        paragraphs: [
          'Cartesia was founded by the researchers who created state space models, the S4 and Mamba architectures from their academic work. Every Sonic generation is a state space model rather than a Transformer, which is the architectural basis of the latency claims the family is known for.',
        ],
        sourceUrls: ['https://cartesia.ai/blog/sonic'],
      },
      {
        heading: 'Platform and compliance',
        paragraphs: [
          'Five Sonic generations sit on the Humanness Index™, from the May 2024 debut model to Sonic 3.6. Since Sonic 3 the platform has carried SOC 2 Type II, HIPAA, and PCI Level 1 compliance, aimed at regulated phone work.',
        ],
        sourceUrls: ['https://docs.cartesia.ai'],
      },
    ],
  },
  {
    id: 'xai',
    slug: 'xai',
    name: 'xAI',
    websiteUrl: 'https://x.ai',
    mark: 'xai.svg',
    monogram: 'xAI',
    stats: {
      languages: {
        value: 20,
        sourceUrl:
          'https://docs.x.ai/developers/model-capabilities/audio/voice',
        asOf: '2026-06-10',
      },
      pricing: {
        value: '$15',
        sourceUrl: 'https://x.ai/news/grok-stt-and-tts-apis',
        asOf: '2026-06-10',
        note: '$15.00 per 1M characters per the launch post (x.ai/api/voice; docs.x.ai/developers/models/text-to-speech). Secondary coverage reported $4.20 per 1M; the launch post figure is used.',
      },
    },
    copy: [
      {
        heading: 'About xAI',
        paragraphs: [
          'xAI built its voice stack fully in house, from voice activity detection to the audio models themselves, for Grok Voice, the assistant that ships on Grok mobile apps, Tesla vehicles, and Starlink customer support. The Grok Voice Agent API opened the stack to developers in December 2025, and standalone TTS and STT APIs followed in April 2026.',
        ],
        sourceUrls: [
          'https://x.ai/news/grok-voice-agent-api',
          'https://x.ai/news/grok-stt-and-tts-apis',
        ],
      },
      {
        heading: 'The Grok voice stack',
        paragraphs: [
          'Grok TTS offers five expressive voices (Ara, Eve, Leo, Rex, and Sal, with Eve as the default) across 20 languages, with inline speech tags like [laugh], [sigh], and [whisper] for delivery control. REST requests accept up to 15,000 characters, and a WebSocket streaming variant accepts unbounded input. Both variants currently sit at the top of the Humanness Index™.',
        ],
        sourceUrls: [
          'https://docs.x.ai/developers/model-capabilities/audio/voice',
        ],
      },
    ],
  },
  {
    id: 'minimax',
    slug: 'minimax',
    name: 'MiniMax',
    websiteUrl: 'https://www.minimax.io',
    mark: 'minimax.svg',
    monogram: 'MM',
    stats: {
      languages: {
        value: 40,
        sourceUrl:
          'https://platform.minimax.io/docs/api-reference/speech-t2a-http',
        asOf: '2026-06-10',
        note: 'Vendor lists 40+ languages for the current speech generation.',
      },
      pricing: {
        value: '$60',
        sourceUrl: 'https://platform.minimax.io/docs/guides/pricing-paygo',
        asOf: '2026-07-23',
        note: 'Turbo tier $60 per 1M characters pay-as-you-go (speech-2.8-turbo; HD bills $100); the arena clips are the 2.8 generation, turbo tier (matches the measured realtime latency).',
      },
    },
    copy: [
      {
        heading: 'About MiniMax',
        paragraphs: [
          'MiniMax is the Shanghai AI lab behind the MiniMax speech line, served through its hosted t2a_v2 API with HD and Turbo tiers. It is widely regarded as the strongest text to speech provider for Chinese, and its recent generations brought English accuracy and rhythm up alongside that strength.',
        ],
        sourceUrls: ['https://www.minimax.io/news/minimax-speech-25'],
      },
      {
        heading: 'Speech generations',
        paragraphs: [
          'The speech line moved fast through 2025 and into 2026, with the Speech-02 series arriving in April 2025, Speech 2.5 following in August, and the Speech 2.8 generation current since early 2026. The current generation supports more than 40 languages and clones a voice from roughly six to ten seconds of reference audio using a learnable speaker encoder that needs no transcript. The clips on this Index were generated with the Speech 2.8 generation, turbo tier.',
        ],
        sourceUrls: [
          'https://platform.minimax.io/docs/guides/models-intro',
          'https://platform.minimax.io/docs/api-reference/speech-t2a-http',
        ],
      },
    ],
  },
  {
    id: 'gradium',
    slug: 'gradium',
    name: 'Gradium',
    websiteUrl: 'https://gradium.ai',
    mark: 'gradium.svg',
    stats: {
      languages: {
        value: 5,
        sourceUrl: 'https://docs.gradium.ai/api-reference/endpoint/tts-post',
        asOf: '2026-06-10',
        note: 'English, French, Spanish, Portuguese, and German.',
      },
      pricing: {
        value: '$58',
        sourceUrl: 'https://gradium.ai/pricing',
        asOf: '2026-06-10',
        note: '1 credit per character (docs.gradium.ai/guides/credits); entry XS plan is $13/mo for 225k credits, a $58 per 1M effective rate.',
      },
    },
    copy: [
      {
        heading: 'About Gradium',
        paragraphs: [
          'Gradium is the commercial company from the founders of Kyutai, the Paris open research lab that shipped the first real time conversational speech model. Founded in September 2025 by generative audio pioneers from Google DeepMind and Meta, it raised a $70M seed led by FirstMark and Eurazeo, with angels including Yann LeCun.',
        ],
        sourceUrls: [
          'https://gradium.ai/blog/gradium',
          'https://slator.com/voice-ai-startup-gradium-70m-seed-round/',
        ],
      },
      {
        heading: 'Production speech APIs',
        paragraphs: [
          'Gradium came out of stealth with production speech APIs in December 2025, built on a decade of generative audio research spanning neural codecs, audio LLMs, and Moshi. Its text to speech streams from servers in Europe and the US, speaks five languages, and clones a voice from a ten second sample.',
        ],
        sourceUrls: ['https://docs.gradium.ai/api-reference/endpoint/tts-post'],
      },
    ],
  },
  {
    id: 'canopylabs',
    slug: 'canopy-labs',
    name: 'Canopy Labs',
    websiteUrl: 'https://canopylabs.ai',
    mark: 'canopy.svg',
    stats: {
      languages: {
        value: 'English',
        sourceUrl: 'https://github.com/canopyai/Orpheus-TTS',
        asOf: '2026-06-10',
        note: 'Flagship trained on English; a multilingual research preview followed in April 2025.',
      },
      pricing: {
        value: 'Open source',
        sourceUrl: 'https://github.com/canopyai/Orpheus-TTS',
        asOf: '2026-06-10',
        note: 'Apache 2.0 code; weights under the Llama 3.2 Community License. No commercial per-character price.',
      },
    },
    copy: [
      {
        heading: 'About Canopy Labs',
        paragraphs: [
          'Canopy Labs is the team behind Orpheus, the open source speech LLM family released in March 2025 under the Apache 2.0 license. The company has promised smaller 1B, 400M, and 150M variants alongside the flagship 3B model, and it partners with managed inference providers such as Baseten for production hosting.',
        ],
        sourceUrls: [
          'https://canopylabs.ai/model-releases',
          'https://www.baseten.co/blog/canopy-labs-selects-baseten-as-preferred-inference-provider-for-orpheus-tts-model/',
        ],
      },
      {
        heading: 'Open weights on the Index',
        paragraphs: [
          'Orpheus is the open weights entry on the Humanness Index™, and it showed that an open model can compete with closed source rivals on prosody and empathy. Teams can self host it or run it through managed providers.',
        ],
        sourceUrls: ['https://github.com/canopyai/Orpheus-TTS'],
      },
    ],
  },
  {
    id: 'inworld',
    slug: 'inworld',
    name: 'Inworld',
    websiteUrl: 'https://inworld.ai',
    mark: 'inworld.png',
    monogram: 'IW',
    stats: {
      languages: {
        value: 15,
        sourceUrl: 'https://docs.inworld.ai/release-notes/tts',
        asOf: '2026-06-10',
        note: 'TTS 1.5 generation; Realtime TTS-2 covers 100+, encoded per model.',
      },
      pricing: {
        value: '$35',
        sourceUrl: 'https://inworld.ai/pricing',
        asOf: '2026-06-10',
        note: 'On-demand rates: TTS 1.5 Max $35 per 1M characters; TTS-2 $25 per 1M, encoded per model.',
      },
    },
    copy: [
      {
        heading: 'About Inworld',
        paragraphs: [
          'Inworld builds voice models for interactive agents, and its TTS line climbed third party speech arenas through 2025, with the 1.5 generation reaching the top of the Artificial Analysis Speech Arena ahead of Google and ElevenLabs. Integration partners for its realtime models include Vapi.',
        ],
        sourceUrls: ['https://inworld.ai/blog/realtime-tts-2'],
      },
      {
        heading: 'Model line',
        paragraphs: [
          'The 1.5 generation targets the quality and speed balance most production agents need, with a mini sibling for the lowest latency. Realtime TTS-2, released as a research preview in May 2026, conditions on the audio of prior conversation turns and holds a single voice identity across more than 100 languages.',
        ],
        sourceUrls: ['https://docs.inworld.ai/release-notes/tts'],
      },
    ],
  },
  {
    id: 'smallestai',
    slug: 'smallest-ai',
    name: 'Smallest.ai',
    websiteUrl: 'https://smallest.ai',
    mark: 'smallestai.png',
    stats: {
      languages: {
        value: 12,
        sourceUrl:
          'https://docs.smallest.ai/waves/model-cards/text-to-speech/lightning-v-3-1',
        asOf: '2026-06-12',
        note: 'Lightning v3.1 model card: 12 languages with auto-detection and code-switching; the Lightning V3 launch post lists 15 including major European languages.',
      },
      pricing: {
        value: '$15',
        sourceUrl: 'https://smallest.ai/pricing',
        asOf: '2026-06-12',
        note: 'Lightning V3.1 pay-as-you-go at ~$0.0145 per 1k characters = $14.50 per 1M; the Lightning V3.1 Pro tier bills ~$0.0195 per 1k ($19.50 per 1M).',
      },
    },
    copy: [
      {
        heading: 'About Smallest.ai',
        paragraphs: [
          'Smallest.ai is a research-first voice AI company whose Waves platform spans the Lightning text to speech line, the Pulse speech to text models, and the Atoms voice agent stack. Its March 2026 Lightning V3 launch claimed blind listener wins over OpenAI, Cartesia, and ElevenLabs on the EmergentTTS benchmark, positioning the family squarely at conversational agents.',
        ],
        sourceUrls: [
          'https://smallest.ai/blog/introducing-lightning-v3',
          'https://docs.smallest.ai/waves/model-cards/text-to-speech/lightning-v-3-1',
        ],
      },
      {
        heading: 'Platform and pricing',
        paragraphs: [
          'One Lightning model sits on the Index, served through the unified Waves API with HTTP, SSE, and WebSocket access and instant voice cloning from a 5 to 15 second sample via API or console. Pay-as-you-go usage bills about $0.0145 per 1,000 characters, a $14.50 per 1M effective rate, with custom enterprise and on premises options above it.',
        ],
        sourceUrls: [
          'https://smallest.ai/pricing',
          'https://docs.smallest.ai/waves/documentation/voice-cloning/instant-clone-api',
        ],
      },
    ],
  },
  {
    id: 'neuphonic',
    slug: 'neuphonic',
    name: 'Neuphonic',
    websiteUrl: 'https://neuphonic.com',
    mark: 'neuphonic.png',
    stats: {
      languages: {
        value: 9,
        sourceUrl: 'https://docs.neuphonic.com/build-group/languages',
        asOf: '2026-06-12',
        note: 'English, Chinese, French, German, Japanese, Korean, Spanish, Portuguese, and Urdu.',
      },
      // No published per-character API pricing as of 2026-06-12 (plans sit
      // behind the app); omitted, renders as a dash.
    },
    copy: [
      {
        heading: 'About Neuphonic',
        paragraphs: [
          'Neuphonic is a London voice AI startup founded in 2024 by Jiameng Gao and Sohaib Ahmad, focused on low latency text to speech APIs and on-device voice. It raised a 3M pound pre-seed in October 2024 on the back of a closed beta, and alongside the hosted API it publishes the open source NeuTTS family of on-device speech models with instant cloning.',
        ],
        sourceUrls: [
          'https://www.thesaasnews.com/news/neuphonic-secures-3m-in-pre-seed-funding/',
          'https://github.com/neuphonic/neutts',
        ],
      },
      {
        heading: 'Platform',
        paragraphs: [
          'The hosted API streams over SSE and WebSockets with a per-request language code across nine languages, clones a voice from a short clean sample, and layers a conversational agents product on top. Neuphonic marked version 1.0.0 of the API in August 2025.',
        ],
        sourceUrls: [
          'https://docs.neuphonic.com/build-group/text-to-speech',
          'https://docs.neuphonic.com/changelog',
        ],
      },
    ],
  },
  {
    id: 'speechify',
    slug: 'speechify',
    name: 'Speechify',
    websiteUrl: 'https://speechify.ai',
    mark: 'speechify.svg',
    stats: {
      languages: {
        value: '30+',
        sourceUrl: 'https://docs.speechify.ai/build/guides/concepts/models',
        asOf: '2026-07-23',
        note: 'Simba Multilingual covers 30+ languages; the streaming-native Simba 3.2 on the Index is English only, encoded per model.',
      },
      pricing: {
        value: '$10',
        sourceUrl: 'https://speechify.ai/text-to-speech-api',
        asOf: '2026-07-23',
        note: 'Flat per-character rate by plan: $10 per 1M characters on Starter, $8 on Pro, $6 on Scale; no credit conversion.',
      },
    },
    copy: [
      {
        heading: 'About Speechify',
        paragraphs: [
          'Speechify grew from one of the most used consumer reading apps into a full voice platform, and SpeechifyAI Build exposes the same text to speech stack that powers its products as a developer API. The Simba model family spans the streaming native Simba 3.2 flagship, the earlier streaming Simba 3.0, and the legacy multilingual and English models.',
        ],
        sourceUrls: [
          'https://speechify.ai/build',
          'https://docs.speechify.ai/build/guides/concepts/models',
        ],
      },
      {
        heading: 'Platform and pricing',
        paragraphs: [
          'The API serves batch and streaming endpoints with SSML, emotion controls, speech marks, and voice cloning, billed per character at a flat rate per plan: $10 per 1M characters on Starter, $8 on Pro, and $6 on Scale. Simba 3.2 serves a curated voice allow list, and cloned voices on it currently require manual Speechify approval of the voice key.',
        ],
        sourceUrls: [
          'https://speechify.ai/text-to-speech-api',
          'https://docs.speechify.ai/build/text-to-speech-api',
        ],
      },
    ],
  },
  {
    id: 'fish',
    slug: 'fish-audio',
    name: 'Fish Audio',
    websiteUrl: 'https://fish.audio',
    mark: 'fish.svg',
    stats: {
      languages: {
        value: 83,
        sourceUrl:
          'https://docs.fish.audio/developer-guide/models-pricing/models-overview',
        asOf: '2026-07-30',
        note: 'S2.1-Pro covers 83 languages with automatic language detection; S2-Pro lists 80+ and S1 lists 13, encoded per model.',
      },
      pricing: {
        value: '$15',
        sourceUrl:
          'https://docs.fish.audio/developer-guide/models-pricing/pricing-and-rate-limits',
        asOf: '2026-07-30',
        note: 'Pay as you go, billed per 1M UTF-8 bytes rather than characters: $15 on s2.1-pro, s2-pro, and s1. The s2.1-pro-free model string runs the same model at $0 under a fair use policy, with no SLA or latency guarantee.',
      },
    },
    copy: [
      {
        heading: 'About Fish Audio',
        paragraphs: [
          'Fish Audio grew out of Fish Speech, the open source text to speech project started by Shijia Liao, and took its current name with the S1 release. The company kept publishing open weights as it commercialized: S2 is built on a Qwen3-4B backbone and shipped open source alongside the hosted API.',
        ],
        sourceUrls: [
          'https://docs.fish.audio/developer-guide/getting-started/changelog',
          'https://github.com/fishaudio/fish-speech',
        ],
      },
      {
        heading: 'Platform and pricing',
        paragraphs: [
          'The platform spans text to speech, speech to text, voice design from a text prompt, and voice cloning, over a REST API and a realtime WebSocket stream. Pricing is pay as you go with no monthly minimum, billed per 1M UTF-8 bytes of input rather than per character, and concurrency limits step up with total prepaid spend.',
        ],
        sourceUrls: [
          'https://docs.fish.audio/developer-guide/models-pricing/pricing-and-rate-limits',
          'https://docs.fish.audio/api-reference/endpoint/websocket/tts-live',
        ],
      },
    ],
  },
  // The Human baseline reference (not a vendor). Appended last and kept off
  // the model/provider counts; it anchors the Humanness scale at 100. Has no
  // languages or pricing (it is people reading lines, not an API), so both
  // render as a dash.
  {
    id: 'human',
    // The model slug is the frozen `human` (/models/human); the provider slug
    // stays distinct so it never collides with it (separate URL namespaces,
    // but the registry keeps every slug globally unique).
    slug: 'human-baseline',
    name: 'Human',
    websiteUrl: 'https://humannessindex.vapi.ai',
    mark: 'human.svg',
    stats: {},
    copy: [
      {
        heading: 'About the Human baseline',
        paragraphs: [
          'Human is the reference point on the Humanness Index, not a text to speech model. The four original source voices on the Index (Clara, Emma, Godfrey, and Nelliot) are real people, and each of them recorded the same 20 customer support lines that every TTS model reads. Those recordings are the Human baseline.',
        ],
      },
      {
        heading: 'Why it anchors the scale',
        paragraphs: [
          'In the arena a Human recording goes head to head against a cloned TTS version of the same voice reading the same line, so the question is literally which one is human. Human is pinned to a Humanness score of 100, and every model is then read as a share of that human mark. Because it is a reference and not a competitor, the Human baseline sits outside the model and provider counts and outside the latency comparison.',
        ],
      },
    ],
    faq: [
      {
        question: 'Is the Human baseline a text to speech model?',
        answer:
          'No. It is the four source voices, recorded by the real people behind them reading the same 20 lines the models read. It exists to anchor the top of the scale, so a model score reads as how close that model gets to a real person.',
      },
      {
        question: 'How is the Human baseline recorded?',
        answer:
          'The same four actors read all 20 customer support lines exactly as written, in a quiet room at a consistent level. The recordings are loudness normalized and converted to MP3 on ingest, the same handling the synthetic clips get, so the only difference a listener hears is the voice itself.',
      },
    ],
  },
  {
    id: 'murf',
    slug: 'murf',
    name: 'Murf',
    websiteUrl: 'https://murf.ai',
    mark: 'murf.svg',
    stats: {
      pricing: {
        value: '$10',
        sourceUrl: 'https://murf.ai/api/docs/text-to-speech-models/falcon-2-1',
        asOf: '2026-10-27',
        note: 'Falcon 2.1 public API rate: $0.01 per 1,000 characters, equivalent to $10 per 1M. Workspace agreements may differ. Instant cloning requires workspace enablement.',
      },
    },
    copy: [
      {
        heading: 'About Murf',
        paragraphs: [
          'Murf offers speech APIs for conversational agents and studio narration. Falcon 2.1 is its streaming model; Gen2 serves studio voiceovers. The Index evaluates Falcon 2.1 with the same licensed source voices as the rest of the field.',
        ],
        sourceUrls: ['https://murf.ai/api/docs/text-to-speech/overview'],
      },
      {
        heading: 'Shared voices',
        paragraphs: [
          'Murf Instant Voice Cloning creates private workspace voices from short reference recordings. The four Index clones use licensed recordings of Clara, Emma, Godfrey and Nelliot. Cloning access must be enabled on a Murf workspace before these endpoints can be used.',
        ],
        sourceUrls: ['https://murf.ai/api/docs/voices-styles/instant-voice-cloning'],
      },
    ],
  },
  {
    id: 'boson',
    slug: 'boson-ai',
    name: 'Boson AI',
    websiteUrl: 'https://www.boson.ai',
    mark: 'boson.svg',
    stats: {
      pricing: {
        value: '$14',
        sourceUrl: 'https://docs.boson.ai/pricing',
        asOf: '2026-12-01',
        note: 'Text input at $0.014 per 1K characters, equivalent to $14 per 1M; generated audio is free. The same rate applies to higgs-tts-3 and higgs-tts-3.1.',
      },
    },
    copy: [
      {
        heading: 'About Boson AI',
        paragraphs: [
          'Boson AI offers the hosted Higgs TTS API, which serves Higgs TTS 3 and Higgs TTS 3.1. Both models share the same endpoints, request fields, and price, and both clone a voice zero-shot from a short reference clip and its transcript.',
        ],
        sourceUrls: ['https://docs.boson.ai/models/higgs-tts/overview'],
      },
      {
        heading: 'Platform and pricing',
        paragraphs: [
          'The API streams raw PCM over HTTP, or takes text in over a WebSocket as it arrives, and stores reusable custom voices made from a reference clip of at least 3 seconds plus its transcript. Text input bills $0.014 per 1,000 characters, a $14 per 1M rate, and generated audio is free.',
        ],
        sourceUrls: [
          'https://docs.boson.ai/models/higgs-tts/streaming',
          'https://docs.boson.ai/api-reference/audio/create-a-voice',
          'https://docs.boson.ai/pricing',
        ],
      },
    ],
  },
  {
    id: 'kugelaudio',
    slug: 'kugelaudio',
    name: 'KugelAudio',
    websiteUrl: 'https://www.kugelaudio.com',
    mark: 'kugelaudio.svg',
    stats: {
      languages: {
        value: 39,
        sourceUrl: 'https://docs.elbic.com/models',
        asOf: '2026-12-01',
        note: 'Kugel 3 covers 39 languages in a single multilingual model.',
      },
      // Billed per minute of generated audio (EUR 0.0525 for Kugel 3.5), not
      // per character, so no per-1M price is shown.
    },
    copy: [
      {
        heading: 'About KugelAudio',
        paragraphs: [
          'KugelAudio builds European voice AI, and its developer platform and text to speech API are branded elbic. Kugel 3 covers 39 languages in a single multilingual model, and Kugel 3.5, built on Kugel 3, has been the default model since October 13, 2026.',
        ],
        sourceUrls: [
          'https://www.kugelaudio.com',
          'https://docs.elbic.com/models',
          'https://docs.elbic.com/changelog',
        ],
      },
      {
        heading: 'Platform and pricing',
        paragraphs: [
          'The API streams input text and output audio, is served in EU and US regions, and clones voices zero-shot from reference audio once the speaker consent flag is set. Kugel 3.5 bills €0.0525 per minute of generated audio, charged per second, rather than per character, so the Index shows no price per 1M characters.',
        ],
        sourceUrls: [
          'https://docs.elbic.com/models',
          'https://docs.elbic.com/features/voice-cloning',
          'https://www.kugelaudio.com/en/pricing',
        ],
      },
    ],
  },
];
