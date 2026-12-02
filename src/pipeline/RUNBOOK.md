# Humanness Index™ expansion pipeline: RUNBOOK

Everything clip-related lives in this folder and runs through package.json
scripts (bun). It is maintainer-run: generating clips needs the licensed
source voices and provider keys (`pipeline/.env`, gitignored). The transports
follow each vendor's public synthesis/cloning/TTFB request shapes.

```
pipeline/
  .env                 # secrets (gitignored); see .env.example
  voices.local.json    # clone ids registered by humanness:clone (gitignored)
  results/             # clips, masters, manifests, benchmark JSON (gitignored)
  transports/          # per-provider synthesis + clone + TTFB request shapes
  env.ts               # pipeline/.env loader + requireEnv
  lib.ts               # frozen hash scheme, clip URLs, arg/stat helpers
  prompts.ts           # the 20 arena prompts (verbatim copy, sync note inside)
  voices.ts            # provider -> source voice -> cloned-voice-id registry
  models.ts            # registry-backed model resolution (+ pre-registration table)
  generateClips.ts     # humanness:clips  -- 80 clips per model, hash-named
  uploadClips.ts       # blob upload, skip-if-exists
  cloneVoices.ts       # humanness:clone -- register the 4 source voices
  ttfbBench.ts         # humanness:ttfb  -- 50-trial TTFB bench
  verifyClips.ts       # humanness:verify-clips -- registry-derived HEAD check
  segmentHumanTakes.ts # humanness:human-segment -- Deepgram nova-3 cut to lines
  detapTakes.ts        # humanness:human-detap -- de-tap/clean recorded takes
  audioClean.ts        # shared de-tap high-pass + light denoise filters
  arenaNormalize.ts    # shared trim + loudness-to-field-median + MP3 encode
  ingestHumanClips.ts  # humanness:human-clips -- normalize + upload human clips
  ingestVendorClips.ts # humanness:vendor-clips -- ingest a vendor-rendered 80-clip set
  HUMAN-RECORDING.md   # the actor recording brief (the 20 lines)
```

## The five frozen steps for ANY new model

Sequencing is strict: **clips uploaded + HEAD-verified BEFORE the registry
change lands**. The moment the registry includes a model, battles can serve
it.

1. **Clone voices** (once per provider): all 4 licensed source voices
   (Clara, Emma, Godfrey, Nelliot) must exist as clones on the provider.

   ```sh
   bun run humanness:clone <provider> <source-clips-dir>   # api cloning
   bun run humanness:clone <provider> --list               # inspect/verify
   bun run humanness:clone <provider> --record voice-clara=<id> ...  # UI-created clones
   ```

   `<source-clips-dir>`: `clara.wav`/`emma.wav`/... or `clara/*.wav` subfolders.

2. **Generate + upload the 80 clips** (4 voices x 20 prompts, MP3, named
   `sha256("{variantId}|{promptId}|settings-v3")[:32].mp3` with
   `variantId = variant:{voiceId}:{providerId}:{arenaApiId}`):

   ```sh
   bun run humanness:clips <model-id> --upload
   ```

   Exit 0 means every expected hash HEAD-resolves on the audio origin.
   Models not yet in the registry resolve via the pre-registration table in
   `pipeline/models.ts` (add a row there first: id, providerId, arenaApiId,
   all FROZEN FOREVER once clips are hashed, plus the vendor model id).

3. **Register** in `catalog/models.ts` following the header checklist
   (entry + provider if new + mark file; sourced stats; at least 2 copy
   blocks and 2 FAQs, no em dashes; `sample.fallbackClip` pinned via
   `clip()` to one of the just-uploaded hashes; bump the pinned counts in
   `catalog.test.ts`). Then:

   ```sh
   bun run check-types && bun test
   bun run humanness:verify-clips <model-id>      # registry-derived HEAD pass
   ```

4. **Benchmark TTFB** (50 trials, 2 discarded warm-ups, sequential per
   provider, pre-established connection, first-audio-chunk timing):

   ```sh
   bun run humanness:ttfb <model-id ...>          # default: all benchable models
   ```

   Write the median into the model's registry entry as
   `pipelineTtfb(<median>)` (provenance:
   `src/pipeline/results/ttfb_results_50trial.json`).
   Latency is measured-only, never a vendor estimate; leave
   `latencyMs: null` if the model has no reachable endpoint.

5. **Browser check** on the dev server: the index table shows the model,
   battles can pair it, its Listen sample plays, and `/models/<slug>`
   renders.

New models enter at Elo 1200 on their first live votes (no seed-standings
row; `mergeStandings` handles unseeded models and the table includes them on
the first live fetch).

## Vendor-rendered clip sets (special case)

Where a provider gives us no API access, it can render the 80 arena clips
itself (four cloned source voices x the 20 frozen prompts, layout
`voice-clara/clip-01.mp3`...) and supply them as a zip. Precedent: Gradium;
first scripted use: Speechify Simba 3.2 (2026-07-23); then Fish Audio
S2.1-Pro (2026-07-30). Ingest is
all-or-nothing (the run fails on an incomplete matrix) and each clip runs
the shared arenaNormalize.ts chain (trim, single-gain loudnorm to the
generated-field median -24.7 LUFS, true-peak limit, mono 44.1 kHz 128 kbps
MP3) before landing at its frozen content-hash address:

```sh
bun run humanness:vendor-clips <model-id> <source-dir> --upload
```

Then register per the standard steps (the entry's copy must say the clips
were vendor-rendered), leave `latencyMs: null` unless the bench can run
with a real key, and add the provider to UNMEASURABLE_PROVIDERS with the
sourced reason.

Vendor-rendered clips do NOT imply an unmeasurable latency: the two are
independent. Speechify is the worked example (2026-07-30) — the clips stay
vendor-rendered and hash-frozen, but a key later arrived and a bench-only
transport (no `synthesize`/`createClone`, like xai's) took Simba 3.2 from a
dash to a measured 428 ms. When that happens, drop the provider's
UNMEASURABLE_PROVIDERS row and rewrite the entry's "latency shows a dash"
copy along with the stat.

A vendor zip is unverified audio until it is checked, and the checks are
cheap. Never trust the folder names: the Fish set arrived with FIVE voice
folders (an extra "Elliot" alongside "Nelliot"), and folder-to-source-voice
identity was settled by fingerprinting each folder (median F0 plus a
long-term average spectrum) against hosted clips of the same source voice
from two registered models. Also confirm every clip reads the line its
name claims: transcribe the set (`brew install whisper-cpp` plus a
`ggml-base.en.bin`) and match each transcript to the 20 frozen prompts, and
sanity-check duration against prompt length (a clip far off the fitted
speaking rate is a truncation or a runaway render, per the Smallest.ai
clara/clip-05 defect). Fish's 80 clips scored a 0.98 median word match with
zero wrong lines.

## The Human baseline (special case)

`human` is registered in `catalog/models.ts` (provider `human`, display name
"Homo Sapien", `baseline: true`) and anchors the Humanness scale at 100 (the
human reference point, not a perfect-score ceiling). It is
NOT synthesized: the four source-voice actors read the same 20 lines the TTS
models read (see `HUMAN-RECORDING.md`). Its clips share the frozen content-hash
scheme (`variant:voice-X:human:human`), so the human-clip scripts stand in for
`generateClips.ts`. Battles only pair Human on the voices it has recorded,
declared as `sourceVoices` on the registry entry (Clara + Nelliot today);
extend that one-line list as each voice's clips land.

Recordings arrive under
`results/source-voices/human-readings/{clara,emma,godfrey,nelliot}/`. Three steps:

1. **Segment** longer takes into one clean clip per line (skip if the actor
   already recorded one line per file). Needs `DEEPGRAM_API_KEY` in
   `pipeline/.env` (https://console.deepgram.com):

   ```sh
   bun run humanness:human-segment   # Deepgram nova-3 word timestamps, aligned
                                     # to the script, neighbor-bounded cuts (cached)
   ```

2. **Clean** the cut takes: a de-tap high-pass that removes mouth/keyboard taps
   plus a light room-tone denoise, with per-voice params in the script:

   ```sh
   bun run humanness:human-detap     # preview/clean the de-tap chain on the takes
   ```

3. **Ingest**: normalize (mono / 44.1 kHz / loudnorm / trim silence), upload,
   HEAD-verify. The clean chain can also run inline here via flags:

   ```sh
   bun run humanness:human-clips                          # dry run: which of the 80 are present/missing
   bun run humanness:human-clips --detap --denoise light --upload   # clean + upload + verify
   bun run humanness:human-clips --upload --overwrite               # replace a re-recorded take in place
   bun run humanness:verify-clips human                             # HEAD pass over the hosted human clips + fallback
   ```

   Flags: `--detap` applies the de-tap high-pass; `--denoise off|light|medium`
   (with `--noise-floor <dB>`) tunes the denoise; `--voices clara,emma` limits
   the run; `--overwrite` replaces existing hashes (skip-if-exists is the
   default, so partial sets upload incrementally as takes arrive);
   `--skip-verify` skips the in-loop HEAD check (verify separately).

Then `bun run check-types && bun test`, browser-check `/models/human` and a
battle that pairs Human, and deploy. Never upload placeholder audio: it would
take the real clip's hash slot and skip-if-exists would then block the real
upload. No TTFB bench (Human has no API; `latencyMs: null`).

## Status: the remaining expansion models

| Provider | Models | Blocker | Next action |
| --- | --- | --- | --- |
| Inworld | TTS-1, TTS-1.5 Mini | **Cloning RESOLVED**: TTS-1.5-max (`inworld-tts-15-max`) and TTS-2 (`inworld-tts-2`) are registered + active in the catalog with measured TTFB (337 ms / 288 ms), so the Inworld voices are cloned and the earlier `voices`-scope 403 is behind us. Only TTS-1 and TTS-1.5 Mini remain, as pre-registration rows in `pipeline/models.ts` (`inworld-tts-1` / `inworld-tts-15-mini`, frozen arenaApiIds `tts-1` / `tts-1-5-mini`) | Generate + upload their 80 clips against the existing Inworld clones (`humanness:clips inworld-tts-1 --upload`, then `inworld-tts-15-mini`), register, bench; or delete the two pre-registration rows if the 1.5-max / TTS-2 pair is considered complete coverage for Inworld |
| Smallest.ai | Lightning v3.1 | **REGISTERED + MEASURED (2026-06-12)**: in the catalog as `smallestai-lightning-v31` + `smallestai` ProviderEntry; all 81 hosted clips HEAD-verify; 50-trial TTFB median 420 ms (`pipelineTtfb(420)`). Transport uses the unified `POST /waves/v1/tts` with body `model: lightning_v3.1` (per-model get_speech routes retire 2026-07-14); clone endpoint `POST /waves/v1/voice-cloning` (5-15 s sample, max 5 MB). clara x clip-05 DEFECT RESOLVED IN PLACE: the model deterministically reads the prompt but truncates the final question ("...have the wrong-") and then screams for ~87 s (reproduced 4x incl. one regen on 2026-06-12); the hosted clip was trimmed at the 13.0 s silence boundary (now 13.2 s, Scribe-verified clean speech, same hash path) and the registry pins emma x clip-12 as fallbackClip, NEVER clara/clip-05. BENCH QUIRKS (2026-06-12): Bun 1.0.3 fetch wedges the event loop (100% CPU, 0 sockets) after ~30-40 streaming trials in one process, so run the bench in `--trials 10` slices in fresh processes and merge (see results/merge-ttfb-20260612.ts); killing a wedged run mid-stream tripped a ~15-min server-side throttle where `/waves/v1/tts` accepts connections but never responds while other routes stay 200. Wedge REPRODUCED later the same day: a redundant single-process 50-trial retry stalled at 30/50 (killed; the bench only writes the artifact at the end, so nothing was lost). The slice guidance stands | None: done (median 420 ms landed via the 5 x 10-trial slices) |
| Neuphonic | neu_hq | **REGISTERED + MEASURED (2026-06-12)**: in the catalog as `neuphonic-neu-hq` + `neuphonic` ProviderEntry; all 81 hosted clips HEAD-verify; 50-trial TTFB median 276 ms (`pipelineTtfb(276)`). The public API **ignores `model`** everywhere (bogus values return audio; identical TTFB distributions; both current SDKs dropped the field): one served pool, so the entry represents that pool under the neu_hq branding and the model page says so. Clone quirks: endpoint is `POST /voices?voice_name=...` (multipart `voice_file`); sample must be **3-10 s** (docs say at least 6 s, and the upper bound is wrong); some WAVs 500 instantly, re-encoding the same audio as MP3 succeeds. Bench quirk: an EMPTY `voice_id` draws an in-stream 500 error event, so omit the field for the default voice (fixed in transports/neuphonic.ts 2026-06-12) | None: done |
| Neuphonic | neu_fast | **PARKED, hosted but unregistered (2026-06-12)**: 80 clips uploaded + HEAD-verified under arenaApiId `neu-fast` (FROZEN), but the API ignores the model param, so these clips came from the SAME served pool as neu_hq's; registering both would put two rows on one system (methodology integrity wins). The request body did send `model: neu_fast`, so the clips become retroactively correct if Neuphonic exposes true per-model selection | Revisit if Neuphonic exposes true per-model selection; the pre-registration row stays in pipeline/models.ts |
| Hume | Octave, Octave 2 | Clone creation is **Platform-UI only** (the API uses clones but cannot create them), manual console work | `bun run humanness:clone hume` prints the console steps; record ids with `--record`; then steps 2-5. Octave 2 voices are not backward compatible with Octave 1, so clone on the right model family |
| Sesame | CSM-1B | **Decision needed**: the hosted deployment's clone path expects source samples staged in its own private storage, which this pipeline cannot reach | Decide: get upload access / self-host CSM-1B cloning / drop Sesame. Transport synthesis works against the SESAME_URL host; `createClone` intentionally throws with this note |

Source clips for cloning: the licensed master recordings live at
`pipeline/results/source-voices/originals/{clara,emma,godfrey,nelliot}/`
(32 files). Use these for all future cloning. (The 2026-06-11 MiniMax
re-clones used equivalent samples recovered from the ElevenLabs PVC voices
via `GET /v1/voices/{id}/samples/{sample_id}/audio` before the masters were
dropped in; the originals supersede them.)

## Provider quirks worth knowing

- **Fish Audio S3-Pro (2026-12-01)**: `s3-pro` over the existing msgpack
  WebSocket transport. Unlike S2.1-Pro (vendor-rendered on Fish's clones),
  the clips use four Index-made instant clones (private models, ids in
  `voices.ts`) from 28-second mono 44.1 kHz excerpts: Clara Recording 2
  from 0:30, Emma Recording 2 from 0:30, Godfrey Recording 2 from 0:01.5
  (Recording 1 exceeds the Drive connector's 10 MB limit) and Nelliot's
  Jordan recording from 33:00 (dual mono, one speaker). No excerpt contains
  an arena line. All 80 clips passed whisper.cpp base.en checks (mean WER
  0.015, max 0.10 from digit formatting) and a median-F0 check against
  the human baseline and S2.1-Pro clips of the same voices. TTFB on the
  stock voice: median 123 ms; S2.1-Pro measured 191 ms the same night.

- **Boson AI Higgs TTS 3 (2026-12-01)**: saved voices (`POST
  /v1/audio/voices`) need a reference clip of at least 3 s plus its
  transcript. The clones reuse the 28-second Fish excerpts, with Whisper
  transcripts beside them in `clone-samples-fish/<voice>/<voice>.txt`.
  Latency is null in the registry until a stable re-bench.

- **KugelAudio Kugel 3.5 (2026-12-01)**: clones (`POST /v1/voices`, with
  `speaker_consent: true`) use 28-second excerpts. Generation allows 3
  concurrent requests, so run `humanness:clips` with `--concurrency 3`.

- **Inworld TTS-2 Flash (2026-12-01)**: new Index-made clones on a fresh
  Inworld workspace, not the clones behind the older Inworld entries,
  from 18-second excerpts. The free plan allows 2 clone requests a minute.

- **Smallest.ai Lightning v3.1 Pro (2026-12-01)**: clones use 9-second
  excerpts (limit 5 to 15 s, 5 MB). `lightning_v3.1` was retired on
  2026-11-30 and now routes to Pro.

- **Murf (2026-10-27)**: Falcon 2.1 uses `falcon-2.1` explicitly. Older
  Falcon aliases now serve 2.1; Gen2 does not accept instant clones.
  `MURF_API_KEY` accepts the shared Development alias `MURF`. Cloning needs
  workspace enablement (otherwise 403); prepare one WAV per voice, <=30 s,
  >=24 kHz and <=40 MB. The four committed clones use 25-second, mono 24 kHz
  excerpts of the licensed masters. Create is asynchronous; the transport
  recovers matching workspace tags and persists job receipts in gitignored
  `results/murf/clone-jobs/` before polling to avoid duplicate creation.
  `humanness:clone murf --list` lists workspace clones. Synthesis uses the
  global HTTP stream in mono 24 kHz PCM, then canonical arena MP3 encoding.
  WebSocket TTFB uses the same Clara clone and global router, PCM (no WAV
  header), en-US, matching voice/text context IDs and default rate/pitch.
  Empty audio is ignored and fallback warnings fail the trial. Credentials
  appear in the WS handshake query per Murf's protocol; never log that URL.
  The run returned 50/50 timings after two discarded warmups: median 117 ms,
  p90 140 ms, min 109 ms, max 190 ms, stdev 16 ms, zero errors/rate limits.
  Raw trials/configuration are in gitignored `results/murf/`. All 80 clips
  passed local whisper.cpp base.en transcription and duration/format checks
  (median normalized WER 0.020, no flags); no regeneration or manual edits.
  Official references: https://murf.ai/api/docs/voices-styles/instant-voice-cloning
  and https://murf.ai/api/docs/text-to-speech/web-sockets .

- **ElevenLabs**: synthesis pins the arena's settings-v3 voice settings
  (stability 0.35 / similarity 0.95 / style 0.5 / speaker boost) at
  mp3_44100_128. Keep these or the new clips will not match the family
  sound. Multilingual v2 and v3 are rejected by the realtime stream-input
  WS; their TTFB runs on the chunked HTTP /stream endpoint.
- **ElevenLabs v4 (2026-10-27)**: `eleven_v4` and `eleven_v4_turbo` use
  the Text to Dialogue WebSocket, with the exact model ID in the URL and
  one complete, unchanged prompt per connection. Send the voice/settings
  frame, the single-speaker input, then `close_socket: true` to flush short
  lines. Collect audio until `is_final`, rejecting an earlier close.
  Settings are stability 0.35 and similarity 0.95; this protocol does not
  use the older adapter's style/speaker-boost settings. Synthesis requests
  MP3 44.1 kHz/128 kbps and uses the canonical mono conversion.
  Four fresh Instant Voice Clones were created from 30-second excerpts of
  the licensed source recordings: Clara Recording 2, Emma Recording 2,
  Godfrey Recording 1 and Nelliot's Jordan recording. All four work on both
  exact model IDs. The `elevenlabs-v4` map in `voices.ts` keeps these separate
  from the earlier models' professional clones. Use `humanness:clone
  elevenlabs <samples> --model elevenlabs-eleven-v4` for this family.
  The Development variable `ELEVEN_LABS` is accepted as an alias for
  `ELEVENLABS_API_KEY`; the standard name takes priority.
  Each model has 80 generated, uploaded and HEAD-verified clips, with no
  regeneration or manual audio edits. All 160 passed duration, encoding
  and local Whisper transcript checks; Amanda approved samples covering
  all four voices on both models before upload. QA and manifests are in
  gitignored `results/elevenlabs-v4/` and `results/clips/<model-id>/`.
  TTFB uses the same Clara IVC, English and settings, with raw 24 kHz PCM
  on the established WebSocket. Each run returned 50/50 timings after two
  discarded warm-ups, zero errors and zero rate limits. v4: median 671 ms,
  p90 727, min 563, max 836, stdev 63. v4 Turbo: median 158 ms, p90 213,
  min 141, max 353, stdev 40. These include local-machine network RTT and
  exclude connection setup. Raw trials and configuration are archived in
  `results/elevenlabs-v4/ttfb-2026-10-27-50trial.json`.
  Protocol: https://elevenlabs.io/docs/api-reference/text-to-dialogue/ttd-websocket.
- **Cartesia (2026-10-26)**: Sonic 3.6 uses snapshot
  `sonic-3.6-2026-08-27`, with four existing Vapi-owned V3 professional clones.
  Three old committed handles returned 404; the recovered IDs in `voices.ts`
  are active PVCs and each lists this exact snapshot in
  `fine_tunes.public_model_id`. No new cloning or fine-tuning was performed.
  Older PVC compatibility is documented at
  https://docs.cartesia.ai/build-with-cartesia/tts-models/latest.
  The shared Development key is named `CARTESIA`; `loadPipelineEnv` accepts
  that alias for `CARTESIA_API_KEY`, with the standard name taking priority.
  The transport uses Bearer auth, API version `2026-08-14`, string voice IDs
  and explicit English. Clips are canonical MP3; TTFB uses raw 24 kHz PCM
  over WebSocket and the same Clara clone map as synthesis. The October 26
  run returned 50/50 timings after two discarded warm-ups, median 101 ms,
  p90 126 ms, min 93 ms, max 144 ms, stdev 13 ms, zero errors and rate limits.
  Raw trials/configuration are retained in gitignored `results/sonic36/`.
  The measurement excludes connection setup and includes local-machine RTT.
  Sonic 3.5 synthesis is pinned independently in `VENDOR_MODEL_ID_OVERRIDES`;
  all existing arena IDs, hosted hashes, fallbacks and votes stay frozen.
- **MiniMax**: hosted clips are mp3 32 kHz/128 kbps mono (`audio_setting`);
  `voice_id`s are caller-chosen at clone time. The arena's are
  `minimax-clara|emma|godfrey|nelliot`. `MINIMAX_GROUP_ID` is appended as
  `?GroupId=` where present.
- **Inworld**: `INWORLD_API_KEY` is a base64 **Basic** token. Hosted clips
  are MP3 48 kHz. Registry `arenaApiId`s are frozen without dots (e.g.
  `tts-1-5-max`); the vendor API wants the dotted form `inworld-tts-1.5-max`,
  and the mapping lives in `pipeline/models.ts` (VENDOR_MODEL_ID_OVERRIDES
  handles the already-registered ids).
- **xAI (2026-06-12)**: both Grok configs speak the SAME realtime WebSocket
  `wss://api.x.ai/v1/tts`; per the team, the two Index models differ only by
  the `optimize_streaming_latency` query param: enabled for Grok TTS
  (Streaming) (`xai-streaming`), disabled for plain Grok TTS
  (`xai-xai-tts`). `transports/xai.ts` benches each with its own flag state
  (protocol per xAI's public realtime TTS docs: params in the URL query,
  `Authorization: Bearer`, send `{"type":"text.delta","delta":...}` +
  `{"type":"text.done"}`, binary PCM frames back; built-in voice `eve`,
  pcm 24 kHz, 30 s timeout, one in-trial retry). 2026-06-12 runs, 50/50
  clean single-process trials each: flag ON median 285 ms
  (`pipelineTtfb(285)`), flag OFF median 460 ms (`pipelineTtfb(460)`), a
  clean ~175 ms read on what the flag buys. WS trials do not hit the Bun
  fetch wedge that forces HTTP-stream benches into slices. HTTP side note:
  the documented batch route `POST /v1/tts` works with this key (200,
  audio/mpeg, single-probe first-byte ~463 ms); only the legacy
  `/v1/audio/speech` path 403s (re-probe: `results/probe-xai-http.ts`).
- **Speechify (2026-07-30)**: bench-only transport against
  `POST /v1/audio/stream` (`Authorization: Bearer`, body
  `{input, voice_id, model}`). The `Accept` header is REQUIRED and picks the
  container; we send `audio/pcm` (served as `audio/L16;rate=24000;channels=1`).
  **The container choice is worth ~150 ms**: three 50/50 clean runs the same
  day gave 575 ms and 581 ms on `audio/mpeg` versus 428 ms on `audio/pcm`.
  PCM is the right pick because the bench convention across the field is each
  provider's lowest-latency streaming mode — raw PCM for Cartesia, ElevenLabs'
  realtime WS, Inworld (LINEAR16), Neuphonic, and xAI, WAV for Smallest.ai —
  so MP3 would have handicapped Simba against them (and it puts an ID3 tag
  ahead of the first audio frame). Registry cites the PCM run,
  `pipelineTtfb(428)`, p90 552 / min 396 / max 957 / stdev 90.
  `loudness_normalization` stays off (the docs say it adds latency).
  simba-3.2 serves a curated voice allow list (`geffen_32` et al) and the
  arena's clones are NOT on it, so the bench uses a stock voice. Response is
  raw chunked audio with no JSON envelope, so `anyBytesMarker` is correct. No
  Bun fetch wedge on Bun 1.3.14 (the Smallest.ai slicing workaround was a
  1.0.3 problem).
- **Blob store**: `audio/{hash}.mp3`, public access, `addRandomSuffix:
  false`. Uploads are idempotent (skip-if-exists); the token's store id must
  be the arena audio origin (bkvlbh5qphzaen1w...).

## TTFB results provenance

`humanness:ttfb` writes `results/ttfb_results_50trial.json` (gitignored,
like the original prototype's artifact) and OVERWRITES it per invocation,
so back it up before filtered runs and re-merge (precedent scripts:
`results/merge-ttfb-20260612.ts`, `results/merge-ttfb-20260612-xai.ts`).
That overwrite bit the 2026-06-12 session itself: the final filtered
xai-xai-tts run (median 460) replaced the just-merged artifact, so as of
2026-06-12 the artifact holds only that record and the rest live in the
dated backups beside it (`.backup-20260612` = the wave-1 three,
`.bak-20260612-pre-xai` = five records pre-xai, `.xai-only` =
xai-streaming). Those dated backups are NOT on the current bench machine —
`results/` came back with only `clips/` in it — so treat the registry's
`pipelineTtfb(...)` values as the durable record and re-run the bench for
anything you need the raw trials of. As of the 2026-07-30 Speechify run the
artifact holds only the `speechify-simba-3-2` record (nothing was lost: the
file did not exist before that run). Re-merge from backups (or re-run the
bench) before citing the artifact wholesale. June 2026 run context: local dev machine,
includes network RTT; relative ordering is the robust signal.
