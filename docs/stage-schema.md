# Stage v1

実行可能な契約は [schema.ts](../src/content/schema.ts)、新規データ例は [project.ts](../src/content/project.ts)、本編組み立ては [carrier.ts](../src/content/carrier.ts) にあります。`stage.json` は単一の JSON オブジェクトです。0 始まりの tick、終了位置は含みません。PPQ 960、1小節3840、tempo は tick 0 の 4/4 固定で BPM 50〜220。1〜512小節。UI は小節・拍を1始まりで表示。試作 v0 の欠落 ppq は 960 に補います。他バージョンや可変テンポは拒否します。

|配列・種別|編集と意味|
|---|---|
|assets|相対パス、SHA-256、PCM frames、rate、channels、loopStart / loopEnd / tail はフレーム、peaks は縮約波形。root は MIDI 番号、非該当は null|
|tracks / clip|Music への経路、variation（base / extra / peak / boss / guide）、send、gain。guide は Studio の Play と勝利後に聞こえる模範演奏。開始 tick、length は tick、offset と fadeIn / fadeOut は秒。loop はサンプル領域の反復|
|section / harmony|0 に必ず1件。名前・bass・許容 MIDI notes・1ジェスチャーの density 上限。transitions は将来の遷移グラフ用に保持。section.gateHits が1〜8ならその発数の命中で解除。1回の斉射でも複数回でも可。省略時または0なら通常進行|
|spawn|再利用可能な family・role・path、count、間隔、移動時間、初期位置、spread、攻撃、HP、スコア、target。個体 ID はイベント ID と連番|
|camera|右に +X、上に +Y、前に −Z のワールド単位。yaw / pitch で視線、roll と縦 fov は度。curve は smooth / linear|
|visual|シーン、色、強度、粒子、拍反応、オーバーレイ。最初の camera と visual は tick 0|
|boss|開始、phase、parts、hp、required、period、open（露出比率）、attack、music、絶対 deadline tick|
|gameplay / rules|回復・ゲージ・チュートリアル・チェックポイント、ライフ・FORM境界・無敵時間・コンボ・ドライブ秒数|

敵の x / y は編隊の基準中心 −1〜1、上が正です。縦60°の基準レンズでワールド空間の航路を作り、z は出現時の基準奥行きに使います。映る位置と大きさは実際のレンズ、レールと編隊内の前後差によって変わります。古いステージの座標も同じ方式で再投影されるため、端の編隊は Playtest で確認してください。クリップ、イベントを安定ソートし同時刻はデータ順。セクション、コード、姿勢、環境の同一レーンの同時刻重複は不可。各スコープで ID の重複、参照切れ、URL、数値範囲、過剰な同時編隊・デコード予定量を検査します。

## パッケージ

拡張子 .syncstage の ZIP STORE。manifest.json（format、version、mix、パスとハッシュの一覧）、stage.json、audio/ 直下の WAV と Ogg Opus。展開先はメモリ内の Map のみです。ZIP 224 MiB、素材合計の書き出し216 MiB、メタファイル各4 MiB、素材480件、イベント5000件、32トラック。事前圧縮済みまたはPCMのため格納時の再圧縮はしません。外部 URL や階層化ファイル、重複名、未知の形式は拒否。バイト列を stage.json 内のハッシュと照合します。署名や作者の認証は行いません。利用者の制作ファイルは利用者自身で再配布権を確認してください。

### 旋律と軌道の補足

既存の v1 データをそのまま読み込めます。`spawn.path` に Return（右からの折り返し）、Crescent（中央が奥にある弧）、Relay（二段）を追加しました。Line と Return は列の順番を音高に対応させ、Return では順番を反転します。他の曲線は捕捉地点が音に影響します。間隔はイベントの `interval` に tick で保存。CARRIERの最初の Return は120 tick 間隔で8体です。

Camera の smooth は区間ごとの時間を考慮した三次補間です。隣の2区間が同じ向きなら各区間の速度の調和平均をキーの接線にします。折り返しや停止の接線は0。線形を指定した区間はそのまま直線です。新しいプロパティや外部ファイルは不要です。旧ランタイムでは追加した3種類の path を含むデータは読み込めません。
