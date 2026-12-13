# Sync-wave Studio で1面作る

PC の横幅 1280 px 以上を推奨。タイトルの Studio を押すと CARRIER の編集用コピーが開きます。左上の Sync-wave Studio でタイトルへ戻ります。Copy AREA 01 は常に原本を複製し、New は 24 小節の空セッション、Relay 45s は [持ち運べる作例](qa/m1/Relay.syncstage) と同じ構成を生成します。

## 45 秒の制作例

1. New を選び Inspector の Name に曲名、Bars に 24、BPM に 128。4/4 固定です。短縮すると末尾の範囲外データを切り詰めるため、意図しない変更は Undo で戻してください。
2. [Workshop.wav](../public/audio/Workshop.wav) を保存し、Bar 1 で Import WAV。音源の単体試聴は Library の ▷。クリップを選び、Loop をオン、Length を 92160 ticks にします。2 小節のリズムが 12 回繰り返されます。頭・末尾を数 ms フェードし、音量を Mixer で調整します。
3. Bar 1 で + Enemies、Family と Role を Pulse に、Count を 8 にします。Bar 5 で同様に Shard と Wave、Bar 11 で Orbit と Ring を置きます。Family は形と動き、Role は演奏音色です。Attack の bolt は迎撃、beam は横移動。左のプリセットをドラッグして直接置くこともできます。
4. Bar 9 で + Camera、FOV 70、Yaw 5、Z −144、+ Visual FX の Scene を Transmission に。+ Harmony を加え Bbmaj7、Bass 34、MIDI notes に `62,65,69,70`。ステム自体の調は外部 DAW で合わせます。Bar 17 の + Boss は衛星テンプレート。必要なら部位数 Parts と必須数 Required を調整します。部位を減らす場合は先に Required を下げます。
5. 横スクロール、Zoom、Snap を使い、クリップ本体をドラッグして移動、右端で長さを変更。先頭側のカットは Offset 秒で指定。クリックで Inspector が切り替わります。Bar 入力やルーラーでシーク。Loop 1 — 5 なら最初の 4 小節を試聴。範囲リピートは停止・再予約する確認用で、クリップのサンプルループには Loop in / out を使います。
6. Play は戦闘を眺めるプレビュー、Playtest はカーソルからの実プレイ。途中再生では移動中の編隊を復元し、耐久と残部位は初期状態、過去の攻撃・スコアは持ち越しません。Esc → Return to Studio で戻ります。全体の難易度を確かめるときは Stop → Playtest。
7. Save は同じ名前のローカルスロットに保存、Load はスロット一覧。変更は 700 ms 後に Autosave 1 枠へ保存。サイトデータの消去、容量制限、別オリジンでは利用できなくなることがあります。区切りごとに **Export** でバックアップします。別ブラウザの Studio → Import で編集を再開するか、Stage Select → Open .syncstage → Start で直接遊べます。外部サーバーへの WAV 送信はありません。

## 演奏パートの確認

Copy AREA 01 では Play でガイド入り、Playtest で主旋律を自分で演奏します。Motif / Prism のクリップを選び、トラックの Variation を guide から base にするとプレイ中もその録音が流れます。編隊の Role と和音の MIDI notes / density で、実際に撃つ音色と使用音、1回に弾く音数の上限を編集できます。新しい演奏音源は Library の Tine、Flare、Bow、Wire から選択し、Replace WAV で差し替えます。旧プロジェクトに新しい音源は自動追加しません。

## Studio One 等から持ち込む

- 4/4 の同一 BPM、全トラック同じ範囲、マスター処理の重複を避けてパート別に WAV 書き出し。頭の無音は保持。推奨は stereo 48 kHz 24 bit。44.1 / 48 kHz、1 / 2 ch、PCM 16・24・32 bit / float32、1 本 80 MiB、360 秒まで。8 小節なら 128 BPM で 720000 フレームです。
- 例として 1 小節目から Kick、Bass、Pad を複数選択すると同じ開始位置に別トラックができます。後続の素材は Library の＋で配置後、目的のトラックへドラッグ。既存の素材を差し替える場合はクリップ → Edit audio asset → Replace WAV。元の長さを維持するため短い素材には警告が出ます。素材 BPM・拍数・ループ範囲・Root は Inspector で確認。速度やピッチを自動で変えません。
- ループ素材の残響は DAW で前へ折り返すか、別のテールトラックを用意。ループ終端は排他。CARRIER の配信素材は次の 20 ms までを含み、次の素材とクロスフェードします。通常の差し替え WAV にはこの余白を含めず、フェード時間を素材に合わせ直します。
- Mixer の M / S はミュート / ソロ、Send は付点8分のディレイと残響へ送ります。Interactive / SFX / UI / Music / Master のバスを含みます。Meter は直近の解析窓のピークです。録音・VST ホスト・可変拍子・汎用タイムストレッチ・共同編集は対象外です。

編集欄以外では Space で再生 / 一時停止、Ctrl または ⌘ と S / Z / Shift+Z / D で保存・Undo・Redo・複製、Delete で削除。編集履歴は最大40回です。

## 視点と景色の編集

Visual FX の Scene で7種類の景色を切り替えます。[飛行経路の作例](qa/m1/immersion.md) で各シーンを確認できます。Camera の位置や傾きを編集すると周囲の建物と機体の見え方も変わります。Copy AREA 01 で Bar 17 前後の Camera と Visual FX を確認し、Playtest で手前のゲートを開いてみてください。発音の順に周囲へ色が走る様子は、同じ編隊を逆方向からなぞると比較できます。

Play では次のゲートの小節頭に合わせて格子とブラーの変化をプレビューできます。Playtest では実際にゲートを開けるまで切り替えが保留されます。Gate hits を変えると、打つたびに進む演出の割合も変わります。Visual FX の粒子量を0にすると、飛び過ぎる粒子も消えます。[操作・映像の例](qa/m1/crossings.md)

## 演奏で開くゲート

Sections で行き先を選び、Inspector の Gate hits に1〜8を入力します。0はゲートなし。数値は必要な命中数です。コアを狙い続けると曲の16分音符ごとに1枠ずつ、必要な命中数までロックできます。小節頭に配置し、直前にボス戦と重ならない4小節を確保します。開かない場合に使う伴奏は直前の1小節です。コピーした CARRIER の Bar 13 から Playtest すると、白いコアを長押しして3枠を揃えて離す操作と、撃たずに伴奏を繰り返す挙動を確認できます。Play は通しで編曲を確認するためゲートを省略します。ゲートを通過した後の小節から始める場合、以前の区間は解除済みと扱います。
