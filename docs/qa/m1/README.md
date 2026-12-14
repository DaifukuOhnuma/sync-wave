# FIRST SYNCHRONIZATION　 /　 M1 検収室

[試遊手順](../../../README.md)　[音声](listen/)　[飛行と演奏](voyage.mp4)　[Studio 作例](Relay.syncstage)　[今回のテスト結果](voyage-tests.txt)　[初回の検証結果](check.txt)

**機能の自動検証は PASS。音楽品質・映像品質はオーナー検収待ち。実機性能は未検収です。** 手元のソフトウェア描画では 1080p の目標を満たしません。本番公開と main への反映を保留しています。

## 7区間の飛行と、発射から破砕まで

[映像 · 51秒](voyage.mp4)　[7区間の演出・動作と制限](voyage.md)　[各テイクの入力と発音時刻](voyage.json)　[通し試験](flight-runs.json)　[10地点の描画](landscapes.json)　[Studioの再読込](studio.json)

約17秒の下の演奏では3.125秒と9秒で離します。8体すべてが止まる瞬間から最後の音までの間を、配信ビルドの `/listen/cues.html` で40 msずつ追えます。約51秒の映像は `/listen/cues.html?clip=voyage` から10場面を選べます。両方とも強い発光とカメラの回転を含みます。

## 操作の間を演奏に残す

[映像 · 17秒](phrasing.mp4)　[低い打音と強弱あり](listen/phrase-current.mp3)　[なし](listen/phrase-previous.mp3)　[画面と録画ログ](phrasing.md)　[観察手順と出典](../../interaction-study.md)

冒頭は4音ずつに分け、次は逆向きに一息で演奏。11.25秒からはゲート前の2小節へ移ります。配信ビルドの `/listen/cues.html` で、操作と音域、画面の明るさが変わる時刻を比較できます。下記の過去の収録には改修前の音や映像が含まれます。

## ハイハットと編隊間の休符

[操作と測定結果](hats.md)　[ハイハット入り](listen/lock-after.mp3)　[以前のクリック](listen/lock-before.mp3)　[打音だけ](listen/lock-solo.mp3)

冒頭の編隊は0秒、7.5秒、15秒に出現し、22.5秒からはゲートだけが残ります。8体目でハイハットが開き、離すと主旋律が続きます。[冒頭の動画](flight.mp4) と [単音・なぞり弾きの比較](playing.md) を再収録しました。

## 白いコアの連続ロック

[1回の長押しで開く・音付き約6秒](gate-lock.mp4)　[操作と検証](gate-lock.md)　[同じコアへの3発と発音ログ](gate-lock.json)　[テスト結果](gate-lock-tests.txt)

## 残り耐久と連続ロック

[音付きの実演・約13秒](locks.mp4)　[1枠・2枠・4枠・8枠の比較](locks.md)　[取得時刻・残り耐久・音高](locks.json)　[テスト結果](locks-tests.txt)

## ゲート前後の演出

[2つのゲートの再描画と実音声 · 19秒](crossings.mp4)　[5か所のタイミング・通し記録・入力確認](crossings.md)　[当時のテスト抜粋](crossing-tests.txt)　[通し試遊](crossing-run.json)

## 演奏と空間

[飛行経路と10地点の静止画](immersion.md)　[9場面の抜粋](reel.mp4)　[前回の通し試遊](immersion-run.json)　[テスト抜粋](immersion-tests.txt)

## ゲートと奥行き

[ゲートの試遊手順](passage.md)　[録画中の進行](gate.json)　[テスト抜粋](passage-tests.txt)

## 主旋律

[演奏の比較と再検証](playing.md)　[演奏改修時のテスト抜粋](playing-tests.txt)　[無操作](listen/rest.mp3)　[1体ずつ](listen/taps.mp3)　[なぞり弾き](listen/sweep.mp3)

戦闘中の Motif と Prism をガイドトラックに移し、プレイヤーが主旋律を担当するよう変更しました。以下の初回版の比較音源、性能値と通し記録は変更前の基準です。Studio の移行結果は現行版で更新しました。

## 最初の一巡

1. [Glass Meridian 全曲](listen/reference-mix.mp3) を通して聴き、1:15 の主題、2:15 の応答、3:15 の引き算、4:00 のボスと5:00 の解決を確認します。ダウンロードしたビルドの `/listen/` に、7区間へ移動し操作密度を同じ位置で切り替える試聴室があります。GitHub では各ファイルの Download raw file から保存してください。
2. タイトルの Start で冒頭の一列を横切り、8ロックで離します。離した瞬間の反応と、拍に乗る返答を聴き分けます。[新版の映像](flight.mp4) は1列目をゆっくり左から右へ、2列目をすばやく右から左へなぞり、3編隊目を自動入力で進め、最初のゲートを2回撃って待ってから最後の1回で開ける記録です。960×540 の WebGL と HUD を重ねたキャンバスと同じブラウザの音声を収録。別レイヤーの DOM ボタンは映りません。
3. [ボス戦の音](listen/boss-transition.mp3) と [Guardian の画面](screens/guardian.png) を確認。Studio の Copy AREA 01 → Bar 129 → Playtest で戦闘から始められます。通しでは5分までに全3段階を倒す必要があります。
4. [Studio ガイド](../../studio-guide.md) に沿って WAV を置き、敵・カメラを加え、途中から Playtest。Export 後に別ブラウザの Stage Select から読み込みます。[Relay](Relay.syncstage) でインポートだけ先に試すこともできます。

![冒頭のロックオン](screens/locks.png)

[タイトル](screens/title.png) · [Transmission](screens/transmission.png) · [Resonance](screens/resonance.png) · [結果画面](screens/result.png) · [横画面タイトル](screens/touch-title.png) · [タッチ HUD](screens/touch.png) · [Studio](screens/studio.png)

セクション画像と結果画面の取得にはシークを使用。完走結果は下の実時間ログに記録しています。

## 初回版の音楽と演奏

[制作方法・パート表](../../music-production.md)　[音源台帳・和声・波形](../../../public/session.json)　[ミキサーと予約](../../audio-system.md)　[測定値](audio.json)　[出典](../../../CREDITS.md)

|ファイル|長さ|統合 LUFS|dBTP|収録内容|
|---|---:|---:|---:|---|
|[reference-mix](listen/reference-mix.mp3)|330.00秒|−14.2|−1.0|オフラインの楽曲単体、全7区間|
|[game-low](listen/game-low.mp3)|44.94秒|−14.8|−3.1|低密度、1.26秒間隔で最大2体を狙う|
|[game-normal](listen/game-normal.mp3)|44.94秒|−14.6|−3.2|標準、0.78秒間隔で最大5体を狙う|
|[game-high](listen/game-high.mp3)|44.88秒|−14.7|−3.1|高密度、0.34秒間隔で最大8体を狙う|
|[game-high-recheck](listen/game-high-recheck.mp3)|45.00秒|−14.7|−3.0|ステムの予約を早めた高密度再試験|
|[boss-transition](listen/boss-transition.mp3)|78.96秒|−14.9|−2.7|標準の3:52〜5:11|

- 参考原盤は 48 kHz / 24 bit WAV、−13.9 LUFS、−1.3 dBTP、サンプルピーク −1.55 dBFS。再生成は制作ガイド参照。MP3 は全て 224 kbps。原盤と全 MP3 で非有限値、フルスケール以上、約0.5秒の無音区間を検出しませんでした。音を聴いた評価は行っていません。**機能検収用の暫定曲**です。
- 録音は Chromium の Web Audio 出力から MediaRecorder を通して採取。全バス既定ゲイン1、mute / solo なし。Interactive send 0.27。初回3周で同一区間 135〜180秒を切り出し、各録音に共通で −1.5 dB を適用。個別の音量正規化なし。開始の差は数十 ms。照準の線分が途中の対象も捕捉するため、狙う数と実際のロック数は異なります。
- ボス抜粋の経過約8秒で衛星、10.6秒で外周破壊、26.7秒で内殻、30.5秒で内殻破壊、45.5秒でコア、52.7秒で撃破、68秒で最終区間。時刻は [イベント](soak.json) を参照。
- **loop-boundary** は全165チャンクでテールを除く復号長が720000フレーム。隣接156組で20 ms重複部分の圧縮後の差は RMS 中央値0.00130、最大0.04429。20 ms のクロスフェードを実装。Workshop.wav の両端差は0。継ぎ目の聴感、実出力のステム間位相差は未検収です。
- **pause-resume / overdrive** は [各条件の pause 配列](performance.json) を参照。内部72小節でゲージを獲得し、Space・右クリック・タッチボタンから発動。各3回のポーズで tick が固定、240 ms 後に旧世代のソース・ボイス・バッファ計上が0。全6回で再開時に Master の信号と tick の進行を確認しました。

## チェックポイント

|CP|自動検証|内容|
|---|---|---|
|0|PASS|ビルド、型、CI、共通スキーマ、タイムライン|
|1|PASS|3D 戦闘、3系統の入力、無敵・勝敗・発射順|
|2|機能 PASS、聴感未検収|8ステム、22区画、88和声イベント、12ワンショット、1ループ|
|3|機能 PASS、映像未検収|全編、12編隊パターン、6系統とボス、結果・リトライ|
|4|PASS|WAV 2本の新規制作、試遊、再読込、端末間移行相当の隔離ブラウザ試験|
|5|機能 PASS、1080p ソフトウェア描画 FAIL、実機未検収|統合、3周＋再走、復帰、音声・映像・測定記録とビルド|

[初回 CP5 のローカル検証の抜粋](check.txt) は Node 24、Biome、strict TypeScript、Vitest 20件、Vite、Playwright 9件。4種の高速走破で無操作は27小節付近で敗北、低・標準・高はいずれもクリア。高速走破は音声・映像を含みません。[開発記録](../../decisions.md) と [CI 設定](../../../.github/workflows/verify.yml) も参照してください。

### 入力別

|実装済みの操作|自動検証|物理端末で残る項目|
|---|---|---|
|マウス|Chromium で横断、枠外 release、capture 喪失、blur、右クリック、Space、Esc、Retry。WebGL 強制喪失から描画・音声復帰|Windows Chrome / Edge での照準感度、60fps、映像と音の出力遅延|
|標準ゲームパッド|模擬 Gamepad API で決定、RT の押下・解放、切断、再入力。単体で閾値、再接続、RB、Menu、デッドゾーン、時間換算|Xbox / PlayStation 系の実パッド、メニュー移動、接続切替、振動|
|スマホ横画面|Chromium CDP で高速8ロック、2本指、キャンセル、模擬回転、OD、ポーズ。ページ非表示はイベントを模擬|Android Chrome、iOS Safari の実タッチ、音声開始、safe area、回転、タブ復帰、振動、発熱、連続動作|

同じ標的列を3入力で横切る固定テストを含みます。確認端末は Linux 上の headless Chromium のみ。画面のタッチ対応と実機での快適性は別に判定します。

### 実時間の連続走行

[同一ページで3周、計16分30秒](soak.json) は CP3 時点のプレイを標準 → 低 → 高で実行。[追加の5分30秒](high-recheck.json) は CP5 の改善後です。800×450、SwiftShader、録音を併用。最初の3周は並行して開発・他の検証も実施しています。

|順番|クリア秒|撃破|最大ロック|最大演奏ボイス|10 ms超の予約遅れ|平均 fps|
|---|---:|---:|---:|---:|---:|---:|
|標準|330|328|6|15|0|26.7|
|低|330|287|7|11|0|25.1|
|高|330|328|8|18|24|25.7|
|高・再試験|330|328|8|21|0|32.2|

予約遅れはステムのクリップ単位。固定曲を2秒先、可変の編曲を150 ms先まで予約するよう変更しました。再試験の並行負荷は初回と異なり、全端末での解消は未確認です。全周でバッファの計上ピーク81,980,632 bytes、終了時の参照ソース数とデコード済みバッファ計上は0。最初の3周の JS ヒープのサンプル最大値は124.6 → 127.8 → 127.1 MiB、終了時 WebGL geometry は各35。GC のタイミング、OS の実メモリ回収、長期のリーク有無はこの計測だけでは確定できません。

### 描画性能

[単独計測](performance.json) は Linux Chromium 156.0.8078.79、ANGLE Vulkan SwiftShader、AudioContext 44.1 kHz、Synchronize 冒頭約11.5秒。[並行負荷ありの初回計測](performance-shared.json) も保存しました。

|ビューポート / DPR|品質と描画幅|平均 fps|p95 / p99 ms|描画呼出|点数|JS ヒープ標本 MiB|
|---|---|---:|---|---:|---:|---:|
|1920×1080 / 1|Medium、1920→1459|16.2|83.4 / 133.3|11〜18|4100|54〜134|
|844×390 / 2、タッチ模擬|Low、693|59.5|16.8 / 16.8|11〜18|1800|49〜121|

負荷が続くと 3D の内部解像度を下げ、HUD の解像度と音楽を維持します。ソフトウェア描画は解像度による差が大きく、1080p の60fps目標に未達。タッチ模擬の数値を実スマホの30fps判定には使えません。ブラウザ申告の baseLatency は10 ms、outputLatency は32 ms。物理的な操作遅延、映像と実音の時間差、端末温度は未測定です。

### Studio

[移行記録](studio.json) は別プロファイルで音源 URL を遮断し、同梱ファイルだけで Music / Master の信号を確認しました。Relay は40素材、11イベントで 3,849,541 bytes。本編は205素材、8トラック、345イベントで 49,962,487 bytes、Bar 129 から再生。大容量の本編パッケージは Studio で Copy AREA 01 → Export により作成できます。操作の詳細は [ガイド](../../studio-guide.md) にあります。

## 再現

[セットアップ](../../../README.md) 後に `npm run check`。以下は任意の長時間・録音試験です。別ターミナルで `npm run preview -- --host 127.0.0.1 --port 4173` を実行。リポジトリ直下から下記を順に実行すると記録ファイルを更新します。使用した Python ライブラリ、原盤の作り方は [音楽制作](../../music-production.md) を参照してください。

```sh
mkdir -p work
node tools/soak.mjs http://127.0.0.1:4173
node tools/soak.mjs http://127.0.0.1:4173 high
python tools/listening.py
python tools/audit.py
node tools/measure.mjs http://127.0.0.1:4173
node tools/roundtrip.mjs http://127.0.0.1:4173
node tools/flight.mjs http://127.0.0.1:4173
```

現在のコードでは3周とも改善後のスケジューラを使います。自動プレイヤーは描画ごとに目標を選ぶため、実時間実行の得点と時刻は変動します。`?qa` を付けた場合のみ seek、pilot 等を使用できます。録音スクリプトの自動再生許可と、通常のユーザー操作による音声開始試験は区別しています。

## オーナー検収の残り

- グルーヴ、キックとベースの分離、主旋律と和声、操作密度による変化、撃破音の馴染み、ボス決着の解放感、継ぎ目と再開時のノイズ。必要なら DAW からパートを差し替えます。
- 通しプレイで初見難易度、敵弾・レーザーの判別、FORM と OVERDRIVE、低画質と演出軽減、ボスの予兆、リザルトと Retry を評価します。
- [仕様 10.4 の A〜G](../../specs/M1-FIRST-SYNCHRONIZATION.md) を各物理端末で確認。実 GPU のフレーム時間、端末名、解像度、DPR、ブラウザ、発熱、音声出力先、遅延を追記し、Settings の A/V と入力補助を調整します。
