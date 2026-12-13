# sync-wave
3D game

**PLAY THE SOUND. SHOOT THE SILENCE.**

音楽・映像・操作が一体になるブラウザ向けオリジナル3Dレールシューティングゲーム。音楽とステージを一つのタイムラインで制作できる **Sync-wave Studio** を同時開発する。

## 開発開始

M1 開発ブランチ。Node.js 24 で `npm ci` → `npm run dev`。検証には `npx playwright install --with-deps chromium` 後に `npm run check`。個別には `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run e2e`。ビルドした dist を `npm run preview` で確認。

Codex等の実装担当は以下を全文読んでください。

- [AGENTS.md](AGENTS.md) — 開発エージェントの作業規約
- [M1: FIRST SYNCHRONIZATION — 統合実装仕様](docs/specs/M1-FIRST-SYNCHRONIZATION.md) — ゲーム、音楽制作、オーディオ、Studio、入力、検収の正本

M1ではAREA 01 — CARRIER（約5分30秒、128 BPMを基準）の完全な試遊版と、実際にステージを編集・保存・試遊・出力できるStudioを実装する。CP0〜CP5を順次進める。

## 操作（予定）

| 操作 | PC / マウス | PC / ゲームパッド | スマホ |
|---|---|---|---|
| 照準 | マウス移動 | 左スティック | 指を移動 |
| ロックオン | 左ボタン長押しでなぞる | RT/R2長押しで照準移動 | タッチしてなぞる |
| 一斉発射 | 左ボタンを離す | RT/R2を離す | 指を離す |
| OVERDRIVE | 右クリック / Space | RB/R1 | 専用ボタン |
| ポーズ | Esc | Menu/Options | 専用ボタン |

最大8ロック。キャンセル時は発射しない。スマホ横画面推奨・仮想スティック不要。詳細は統合実装仕様§3.1.1を参照。

## 方針

- 音楽の完成度を最優先。WAVステム、ループ、サンプラー、リアルタイム合成、DSPを適材適所で使う。
- ゲームの反応は即時、音楽フレーズは拍に同期、楽曲展開は小節に同期。
- GameとStudioは同じエンジン・楽曲Transport・データスキーマを共有する。
- TypeScript / Three.js / WebGL 2 / Web Audio API / Viteを基本とする。
- mainは企画の基準点。実装は作業ブランチで行い、承認前のmain統合・本番公開はしない。
