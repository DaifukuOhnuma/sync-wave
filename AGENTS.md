# AGENTS.md — Sync-wave

## Project mandate

Read [the full M1 specification](docs/specs/M1-FIRST-SYNCHRONIZATION.md) before implementation. It is the authoritative, owner-approved brief for **Sync-wave / Sync-wave Studio — M1: FIRST SYNCHRONIZATION**. The integrated input specification in §3.1.1 supersedes earlier optional mobile/gamepad proposals. Do not substitute this short file for the full specification.

The owner requests implementation, not another plan. Execute CP0 through CP5 in order, testing and recording each checkpoint; proceed without routine intermediate approval when possible. Preserve completed work if blocked.

## Non-negotiables

- Deliver one polished, original 3D rail-shooter stage (AREA 01 — CARRIER) and a functional DAW-like stage authoring tool, sharing the same runtime, transport and stage schema.
- Music is a first-class deliverable. Produce a musically developed soundtrack with WAV stems/loops, samplers, offline rendering and DSP as appropriate; do not prioritize real-time synthesis over musical/audio quality. Keep source/asset provenance, provide the actual playable audio and listening evidence, and allow DAW-created stem replacements. Never claim listening or hardware verification that did not happen.
- Mouse, gamepad and mobile touch are mandatory from CP1. Hold/drag or touch/trace to acquire up to eight targets; release to fire immediately. Cancellation must never fire. See §3.1.1 for exact bindings, input ownership, swept acquisition, safety, HUD, mobile UI and controller behavior.
- Separate immediate gameplay/feedback from beat-quantized musical notes and bar-quantized arrangements. Do not delay gameplay to a beat boundary.
- Game/Studio must be real implementations, not mockups; external WAV import, actual timeline edits, preview, save/load and portable stage export must work.
- Preserve the musical/artistic and QA requirements in the full brief. Do not mark placeholders, unmeasured device performance or unreviewed audio quality as accepted.

## Git and execution

- Start from the repository's current main, preserving these documents and any existing work. Use a feature branch such as `feat/m1-first-synchronization`; do not force-push or merge implementation into main without approval.
- Set up reproducible dependencies, lockfile, strict type checks, unit and browser tests, and CI. Commit coherent checkpoint changes. Document actual commands and results, decisions, limitations and known failures.
- Keep the repository free of secrets, unauthorized third-party assets and unnecessary large binaries. It is public: only commit material suitable for redistribution. No external charges, new public releases, or permission changes without explicit authorization.
- Provide a Draft PR and a local test/build procedure. If an approved owner-only preview environment is available, use it as permitted and report the actual URL; do not invent a URL or reuse unrelated deployment commands. Production release and main integration remain on hold.
- For each implementation report, deploy the tested playable build to the existing owner-only Sync-wave project in ChatGPT Sites. Keep the same Site origin for Studio's browser-local saves. Verify owner-only access and successful deployment, then include the live link in the private report. Keep the Site URL, project ID and credentials out of the public repository and PR.
- Completion reporting follows §10–12 of the full specification. Distinguish implementation, automated verification, physical-device testing, and owner listening/visual acceptance. Report unfinished work honestly.

Use the requested model/effort if the execution environment supports it; do not stop solely because a specific model label is unavailable.
