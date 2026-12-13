# M1 作業記録

- CP0 — 作業環境 work は 530e722、変更なし。GitHub の main bdf78bccaf5ba3d5450ee91a63ea6c49266e3948 を fetch。README / AGENTS / 仕様の3ファイルを照合して feat/m1-first-synchronization を開始。Node 24、strict TS、Vite、Three、Zod、Vitest、Playwright、Biome を固定。音声時刻と描画ループの分離、共通 Cue 判別共用体、任意コードを含まない version 1、4/4 固定 BPM とした。範囲、参照、重複と旧形式変換を追加。npm run check 成功（単体2、Chromium 156 起動1）。

- CP1 — 120 Hz 戦闘、3D 投影、入力所有権と線分判定。丸め境界でスコアが1点ずれるケースを修正（8体ボーナス込み2064）。Vite の試験終了後の残存ロックを回避しポート競合は strictPort で検出。lint / 型 / 8単体 / build / Chromium 3件成功（CDP touch、マウス blur、模擬パッド切断含む）。物理端末は未検収。

- CP2 — 8ステムを自作し、原盤を WAV、配信を Ogg Opus と WAV に分離。キックのダッキング開始を 3 ms に平滑化。初回ブラウザ実験で内蔵 Worker がバンドル後に free を参照できず停止したため、専用 module Worker に変更した。10単体 / 3 Chromium / build / 型 / lint 通過。実ブラウザで冒頭6ソースから Master 非ゼロを確認。全165チャンクを FFmpeg で復号、長さ誤差0。音量測定は audio.json、試聴は listen/。聴感は未検収。

- CP3 — 7区間 / 12編隊 / 6系統＋PHASE ARRAY、カメラ曲線、3D 磁力線、7シーン、画面と設定を実装。シーン画像を確認し操作ヒントと機体の重なりを解消。8体を横切った後、切断・復帰してさらに同方向に移動するテストは端に到達していたため、帰路のなぞりに修正。15単体、起動 / タッチ / 模擬パッド、型とビルド通過。4リプレイの結果は idle 敗北、low / normal / high 全てクリア。実時間連続試験は CP5 で集計。

- CP4 — 同一画面と Runner を再利用する Studio を実装。再生途中の移動中編隊、波形のオフセット表示、ゲームからの直接インポートを改善。npm run check で18単体と4ブラウザ試験が成功。新規WAV2本の制作→別プロファイル移行を確認。さらに tools/roundtrip.mjs で Relay と CARRIER を実ファイルに書き出し、配信音源を遮断した別プロファイルに移して Master 出力を確認。実測は docs/qa/m1/studio.json。
