# Sync-wave / CARRIER

企画・統合仕様 DaifukuOhnuma / 実装、造形、楽曲 Glass Meridian、録音制作 Codex による本プロジェクト向け生成。外部録音、商用ループ、実在人物の声は使用していません。tools/carrier.py と tools/live_bank.py が生成したオリジナル音素材とその参考ミックスは権利の及ぶ範囲で [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) とします。利用者自身の持ち込み素材には適用されません。

- Three.js (MIT), Zod (MIT), fflate (MIT)
- ogg-opus-decoder (MIT), libopus (BSD-3-Clause), WebAssembly Audio Decoders, codec-parser
- Space Grotesk / IBM Plex Mono (SIL Open Font License 1.1)、Fontsource 経由
- 制作ツール Python / NumPy / SciPy / FFmpeg・libopus・LAME。ツール本体は同梱しません。


[依存ライブラリの許諾文](public/licenses/) を静的ビルドの licenses に同梱します。codec-parser 2.5.0 は LGPL-3.0-or-later、配布ビルドの licenses/codec-parser-source に npm の非圧縮ソースを含めます。このライブラリを変更・差し替えて再結合するには、[ソース一式](https://github.com/DaifukuOhnuma/sync-wave/tree/feat/m1-first-synchronization) で `npm ci` の後に node_modules/codec-parser を変更して `npm run build` します。同ライブラリの変更、差し替えやそのデバッグに必要なリバースエンジニアリングを制限しません。
