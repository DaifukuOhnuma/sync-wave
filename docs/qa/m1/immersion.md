# CARRIER　/　弾いた音が空間を走る

[全7区間の抜粋 · 51秒](reel.mp4)　[冒頭から最初のゲートまで · 37秒](flight.mp4)　[ゲートの音 · 16秒](listen/gate.mp3)　[演奏の比較](playing.md)

この文書の動画と下部の測定値は過去の改修時の記録です。静止画10枚は現在の飛行経路で撮り直しました。[最新の7区間](voyage.md)　[現在の演奏と撃破](phrasing.md)

## 最初に試すこと

1. 最初の列を見送り、次の列を右から左へなぞって一度に離します。指を離すとすぐに弾が出ます。主旋律が鳴るたびに、その音に対応する色が機体の周囲から奥へ走ります。今度は1体ずつ離し、音と光が通る順番を変えてみてください。
2. 約22.5秒で白いコアが現れたら、2回撃って待ちます。周囲の板が一段ずつ退きます。30秒を過ぎても同じ伴奏が続き、都市はまだ見えません。
3. HOLD 中に3回目を撃つと、開口部の先に建物が現れます。次の小節で都市に入り、塔の間から上空へ抜けます。[ゲートの進行条件と再挑戦](passage.md)

## 飛行経路

下の静止画は同じブラウザーで各地点にシークして撮影しました。[描画記録](landscapes.json) の bar は0始まりです。

|低い水平線と波の床|弧の下を飛び抜ける|
|---|---|
|![波打ちはじめた床](screens/arcade.jpg)|![上昇後の編隊](screens/bridge.jpg)|
|**ビルの谷間**|**高層部を抜けて上空へ**|
|![Link の塔](screens/vertical.jpg)|![都市の俯瞰](screens/skyline.jpg)|
|**螺旋をくぐる**|**回転するパイプの内側へ**|
|![Transmission の螺旋](screens/braid.jpg)|![Sync のパイプ](screens/organ.jpg)|
|**遠くに見える球体**|**側面を通過**|
|![Null の遠景](screens/satellite.jpg)|![球面と機体の距離](screens/shadow.jpg)|
|**Guardian の中枢**|**Resonance の上昇**|
|![赤い空間](screens/vault.jpg)|![金色の出口](screens/ascend.jpg)|

建物や橋はカメラの経路に沿ってワールド座標に固定しています。手前の柱が速く横切り、遠くの街並みが残ります。ボスの最後の部位を倒すと、その時点から周囲の色と形が変化します。背景と標的を別々の深度で描き、手前の構造物がロック対象を隠さないようにしました。

8つの音の位置と色は演奏履歴と対応します。捕捉した位置と発音時刻を使い、発音前の光を出さず、2拍で消します。伴奏に合わせた脈動は無操作でも残ります。動きや点滅を軽減する設定と Low 画質に対応しています。Studio での編集は [制作ガイド](../../studio-guide.md) を参照してください。

## 収録と検証

この節は [3fedac2 時点の検証](https://github.com/DaifukuOhnuma/sync-wave/tree/3fedac20cb1e891a6aecbd263a5405216a43407f/docs/qa/m1) です。冒頭にリンクした動画と音声はその後の改修に合わせて更新しました。[現行収録の時間と測定結果](crossings.md) も参照してください。

- [当時の全区間の抜粋](https://github.com/DaifukuOhnuma/sync-wave/blob/3fedac20cb1e891a6aecbd263a5405216a43407f/docs/qa/m1/reel.json) は実時間で自動操作した9場面を各3小節、合計50.625秒に編集しました。約6秒からゲート、約11秒から都市、約28秒から球体、約34秒からボス付近、約45秒から最終区間です。場面ごとにシークするため、撃破の成否は通し記録で確認します。映像は24 fpsに変換しています。
- [当時の冒頭の連続収録](https://github.com/DaifukuOhnuma/sync-wave/blob/3fedac20cb1e891a6aecbd263a5405216a43407f/docs/qa/m1/gate.json) は WebGL、HUD、ゲーム内の Master 音声を同時に記録しました。2列目で8体を逆順に捕捉。ゲーム内時刻24.08秒と25.60秒にコアを撃ち、30.03秒に HOLD、32.03秒に3打目、33.78秒に Link を観測しました。録画の経過時間とゲーム内時刻には差があります。
- FFmpeg の ebur128 で測った音量とトゥルーピークは抜粋版で −15.7 LUFS / −1.3 dBTP、連続収録で −18.5 LUFS / −2.2 dBTP。[音源検査](https://github.com/DaifukuOhnuma/sync-wave/blob/3fedac20cb1e891a6aecbd263a5405216a43407f/docs/qa/m1/audio.json) では202素材、ステム165本の復号フレーム数エラー0件。ゲートの MP3 は −19.2 LUFS / −3.7 dBTP、クリップ0件です。
- [標準の自動操作による通し記録](immersion-run.json) は330秒でクリア。5つのゲートを順に3、3、4、4、5打で開き、追加小節なし。450体撃破、228,050点。ボス撃破は285.65秒。10 ms超のステム予約遅れは0件。停止後の管理対象ソース数と保持中の復号音声はともに0です。
- [ローカルのテスト抜粋](immersion-tests.txt) は lint、型検査、単体36件、ビルド、ブラウザー14件を通過。マウス、タッチ、ゲームパッドの入力は自動試験です。10地点の WebGL エラーは0件。Vite はメインの JS が圧縮前772.84 kBであることを警告しています。

Linux の Chromium 156 と SwiftShader を使いました。通し試験は640×360で平均34.7 fps、フレーム時間の95パーセンタイルは66.7 msです。他の収録と実行時間が重なっています。実機の GPU、スマートフォン、物理ゲームパッド、出音の遅延、1080p の目標は未検証です。音楽と演出の評価はオーナー試遊に残しています。

### 参考にした範囲

公開されている [Rez HD のプレイ静止画](https://github.com/xenia-canary/game-compatibility/issues/1133#issuecomment-4616170932) では水平線の見える空間と視界を覆う曲面、[Child of Eden のプレイ静止画](https://github.com/xenia-canary/game-compatibility/issues/495#issuecomment-2676359833) では大きな塊と手前の小片の寸法差に注目しました。いずれもエミュレーターの動作報告で、描画不具合を含み得ます。両作の動画と音声は確認できず、カメラの速度や発音タイミングは比較していません。第三者の映像・音源・造形データは収録していません。

## 再現手順

[セットアップと音源の検証手順](../../../README.md) に従い、Chromium、FFmpeg と Python と NumPy の音声検査環境を用意します。

```sh
npm ci
npx playwright install chromium
npm run check
python -m http.server 4173 --bind 127.0.0.1 --directory dist
```

別の端末で以下を実行します。録画は上書きされます。通し試験の出力先は `work/immersion-run/soak.json` です。

```sh
mkdir -p work
node tools/flight.mjs http://127.0.0.1:4173
node tools/landscapes.mjs http://127.0.0.1:4173
node tools/reel.mjs http://127.0.0.1:4173
node tools/soak.mjs http://127.0.0.1:4173 normal work/immersion-run 640
python tools/audit.py
npm run check
```
