# Sync-wave　 /　 FIRST SYNCHRONIZATION

**PLAY THE SOUND. SHOOT THE SILENCE.**

音楽に参加するブラウザ向け3Dレールシューティング。AREA 01 — CARRIER の全176小節を飛び、敵をなぞって旋律を加えます。制作ツール **Sync-wave Studio** はゲームと同じタイムライン、音源、3D描画、戦闘処理を使います。

[全曲を聴く · 5分30秒](docs/qa/m1/listen/reference-mix.mp3)　[ゲートの通過を聴く・見る · 19秒](docs/qa/m1/crossings.mp4)　[7区間の飛行と演奏 · 51秒](docs/qa/m1/voyage.mp4)　[演奏と空間の検証](docs/qa/m1/immersion.md)　[以前の冒頭の連続プレイ](docs/qa/m1/flight.mp4)　[ゲートと奥行きの検証](docs/qa/m1/passage.md)　[操作密度別の試聴・検証結果](docs/qa/m1/)　[Studio ガイド](docs/studio-guide.md)

[8音の演奏と通過の映像 · 17秒](docs/qa/m1/phrasing.mp4)　[打音と強弱あり](docs/qa/m1/listen/phrase-current.mp3)　[なし](docs/qa/m1/listen/phrase-previous.mp3)　[プレイ動画からの設計と観察手順](docs/interaction-study.md)　[収録と検証](docs/qa/m1/phrasing.md)

### 飛行と演奏を試す

[7区間の見どころと試験結果](docs/qa/m1/voyage.md)　[飛行の10場面を選ぶ](docs/qa/m1/listen/cues.html?clip=voyage)　[Studioで飛行経路と編隊を作る](docs/studio-guide.md)

冒頭で自機の翼と床の線を見てください。翼は1拍ごとに開き、ロックを重ねた場所では床がせり上がります。離した瞬間に命中と得点が決まり、機体が青白く固まります。1音ずつ、撃った順に機体が砕けます。耐久が残った機体は最後の打点で飛行を再開し、残り耐久まで再び狙えます。

![8体を捕捉、解放と同時に凍結、4音後の休符、最後の音](docs/qa/m1/screens/fracture.jpg)

### 冒頭の8体を弾く

最初の列を左から右へ、4体目で半秒ほど止まり、押したまま残り4体をなぞります。自機から伸びる光の弦が8本になったら離してみてください。4音目のあとの休符を挟んで、低い打音と光が右端まで走ります。ロックごとにハイハットが鳴り、8体目で少し長く響きます。指やボタンを離すと、なぞった順に主旋律が鳴ります。約7.5秒後に現れる次の列では右から左へ。次に1体ずつ、好きな間隔で離してみてください。両手を休めると伴奏が残ります。弾いた音の順に、周囲の柱や光の帯にも同じ色が走ります。

[ハイハット入り](docs/qa/m1/listen/lock-after.mp3)　[以前のクリック](docs/qa/m1/listen/lock-before.mp3)　[ハイハットだけ](docs/qa/m1/listen/lock-solo.mp3)　[編隊の出現間隔と測定記録](docs/qa/m1/hats.md)

約22.5秒で最初のゲートが出ます。**白いコアを狙って長押しし、金色の 3/3 で離す**と、3本の光線でゲートが開きます。短く撃って残りを後から取ることもできます。開くまでは直前の伴奏が続き、4小節の猶予を過ぎたら Retry gate から再挑戦できます。[1回の長押しでゲートを開く・音付き約6秒](docs/qa/m1/gate-lock.mp4)

コアの打数に合わせて周囲の格子が狭まり、最後の小節で粒子と逆再生した音が加速します。切り替わる拍で背景のブラーが最大になり、次の景色が見えてきます。強い光や動きが気になる場合は Settings の flash、motion、trails、rgb で軽減できます。[ゲートのタイミングと検証結果](docs/qa/m1/crossings.md)

[無操作](docs/qa/m1/listen/rest.mp3) · [1体ずつ](docs/qa/m1/listen/taps.mp3) · [なぞり弾き](docs/qa/m1/listen/sweep.mp3) · [演奏トラックだけ](docs/qa/m1/listen/part-sweep.mp3) · [比較の記録](docs/qa/m1/playing.md)

![Sync-wave タイトル](docs/qa/m1/screens/title.png)

## 試遊を始める

Node.js 24 と npm を使用します。必要な音源はリポジトリに含まれ、初回起動時に生成する作業はありません。

```sh
git clone --branch feat/m1-first-synchronization https://github.com/DaifukuOhnuma/sync-wave.git
cd sync-wave
npm ci
npm run dev
```

ターミナルに表示されるローカル URL を開き、**Start** をクリックまたはタップして音声を有効にします。ゲームパッドで初回の音声開始を許可されない場合は Enable audio を押してください。音量は Settings → Master で調整できます。

- WebGL 2、Web Audio、WebAssembly、module Worker、Web Crypto、IndexedDB 対応の現行ブラウザを使用。検証環境は [QA](docs/qa/m1/) に記載しています。ゲームは localhost または HTTPS で開いてください。スマホを別端末から接続する場合も HTTPS が必要です。
- スマホは横画面推奨。タッチ端末は初期画質 Low。画面の向き変更やタブ離脱で入力を解除し、プレイを中断します。対応するブラウザでは振動や全画面を利用できます。
- Settings に入力別の感度、補助、オフセット、左右配置、A/V 補正、音量、演出軽減、操作ヘルプがあります。プレイ中に F3 で描画と音声の統計を表示します。

|操作|マウス|標準ゲームパッド|スマホ|
|---|---|---|---|
|照準|マウス移動|左スティック|指を移動|
|捕捉|左ボタン長押しでなぞる|RT / R2 長押しで照準移動|触れてなぞる|
|一斉発射|左ボタンを離す|RT / R2 を離す|指を離す|
|OVERDRIVE|右クリック / Space|RB / R1|OD ボタン|
|ポーズ|Esc|Menu / Options|Ⅱ ボタン|

### 耐久のある敵を弾く

最初の1枠は照準が触れた瞬間に取れます。敵やボス部位を狙い続けると、16分音符ごとに1枠ずつ追加。敵の下の数字は「この敵につけたロック数 / 撃破までの残り発数」です。必要な数が揃うと金色に変わります。照準の横の数字は全体の使用枠で、合計8枠までです。

ゲートで待たずに進むと約1分19秒で耐久2の Prism が出ます。1発だけ撃ってからもう一度狙うと **1/1** で止まり、無傷の敵なら **2/2** まで増えます。離すとすぐ一斉射撃し、次の16分音符から捕捉順に旋律が鳴ります。キャンセル時は発射しません。ゲートの白いコアも同じルールで、敵と合計8枠を使います。[音付きの実演・約13秒](docs/qa/m1/locks.mp4)　[挙動と検証](docs/qa/m1/locks.md)

赤い弾は迎撃し、赤い帯は照準を左右へ移動して回避します。連続撃破で FORM を上げ、ゲージ満タンで OVERDRIVE。4分からの PHASE ARRAY は外周、内殻、コアの順に5分までに撃破してください。

## ステージを作る

![Studio タイムライン](docs/qa/m1/screens/studio.png)

PC で Studio → Copy AREA 01 から原本のコピーを編集します。New は空のセッション、Relay 45s は短い作例です。Import WAV で複数のトラックを作り、編隊・コード・カメラ・演出を同じ時間軸に配置。ルーラーで位置を選び Play で確認し、Playtest で操作します。

設定は localStorage、制作データと WAV は同一オリジンの IndexedDB に保存します。Save / Load と Autosave に加え、**Export** で音源込みの `.syncstage` を保存できます。移行先の Studio → Import で編集を再開、Stage Select → Open .syncstage で直接試遊。[45秒の作例をダウンロード](docs/qa/m1/Relay.syncstage)。持ち込み素材の再配布権を確認してください。

## 検証とビルド

```sh
npx playwright install --with-deps chromium
npm run check
npm run preview
```

`check` は `lint`、`typecheck`、`test`、`build`、`e2e` を順に実行します。ビルドのみなら `npm run build`。ゲーム、Studio、試聴室、ライセンスを `dist/` に出力します。試聴室はビルドの `/listen/` で開けます。動画を低速で見ながら音量・明るさの変化を追い、メモを記録できる観察ノートは `/listen/cues.html` にあります。

GitHub Actions の Verify で検収指定の push が成功した場合のみ、7日間 Artifacts の **sync-wave-m1** にビルドを保管します。GitHub にログインして ZIP を展開し、index.html のあるディレクトリで次を実行します。

```sh
python -m http.server 4173 --bind 127.0.0.1
```

[ローカル試遊](http://127.0.0.1:4173/) と [ローカル試聴室](http://127.0.0.1:4173/listen/) を開けます。ゲームの file:// 起動は非対応です。配信用には dist の階層を保ち、JS モジュールや音源を正しい MIME 型で返す静的 HTTPS サーバーが必要です。承認前の main 統合、本番配備は保留しています。

## 開発資料

実装担当は [AGENTS.md](AGENTS.md) と [M1 統合実装仕様](docs/specs/M1-FIRST-SYNCHRONIZATION.md) を全文読んでください。TypeScript、Three.js、WebGL 2、Web Audio、Vite を使用しています。

- [実装と勝敗条件](docs/architecture.md) · [音声と同期](docs/audio-system.md) · [楽曲制作と原盤の再生成](docs/music-production.md)
- [ステージ形式](docs/stage-schema.md) · [Studio と外部 DAW](docs/studio-guide.md) · [制作判断と修正履歴](docs/decisions.md)
- [テスト、性能、オーナー検収手順](docs/qa/m1/) · [出典・ライセンス](CREDITS.md)

M1 は統合試遊版です。楽曲は機能検収用の暫定曲で、音楽・映像の最終評価と物理端末の検収が残っています。

## CI の成果物と検収手順

push・PR とも `npm run check` を実行します。失敗時のブラウザー診断は3日間です。Owner が検収を依頼する場合は、対象ブランチに push する先頭コミット（HEAD）の件名を `[owner-package]` で始めます。成功時だけ `dist/` を7日保存します。公開リポジトリなので非公開資料を含めないでください。
