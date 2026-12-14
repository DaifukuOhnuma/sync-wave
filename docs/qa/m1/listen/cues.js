"use strict";
const $ = (id) => document.getElementById(id);
const video = $("video"),
  canvas = $("chart"),
  ctx = canvas.getContext("2d");
const samples = {
  phrasing: [
    [
      0.75,
      "操作",
      "1列目を左から右へ",
      "自機が拍ごとに開き、床の線が手元へ近づく。狙った位置で波が高くなるか。",
    ],
    [
      1.5,
      "連動",
      "4体目でいったん手を止める",
      "次の捕捉まで約0.5秒。離した後の4音目と5音目の間に注目。",
    ],
    [
      3.125,
      "音楽",
      "最初の8音を再生",
      "離すと全機が凍る。得点は確定。左から4機が割れた後、休符の長さだけ次の機体が残るか。",
    ],
    [8.31, "操作", "逆向きの速いスワイプ", "高音域に打音が集中。最初の列との違いを比較。"],
    [9, "連動", "右から左へ8音が走る", "4音目のあとに手を止めた最初の列と間隔を聴き比べる。"],
    [11.25, "映像", "ゲートの2小節前にカット", "ここは録画の編集点。ゲーム内の急な移動ではありません。"],
    [12, "操作", "コアを長押し", "1つの対象に3回の捕捉音。離すまで主旋律は待つ。"],
    [14.53, "音楽", "切り替え前の1拍", "リズム隊を引き、上昇音は残す。画面の明るさにも注目。"],
    [
      15,
      "連動",
      "街の入口で低音が戻る",
      "次の街の色が中心から外へ広がる。照準を止めて、街がどの拍で見えるか確かめる。",
    ],
  ],
  voyage: [
    [
      0,
      "操作",
      "右端から弾き返す",
      "列の出現する順番と、照準が通る順番を比べる。奥の羽根の間を抜けるときの床の高さにも注目。",
    ],
    [
      5.625,
      "操作",
      "弧をなぞる",
      "水平に往復した指を上へ誘う配置。なぞり終わりの高さと最後の音の位置を比べる。",
    ],
    [
      9.375,
      "連動",
      "都市に入る前の2小節",
      "コアを開くと折り目が喉を絞り、最後の拍で打楽器が引く。13.125秒で外へ開く。",
    ],
    [
      15,
      "映像",
      "塔の屋上から谷へ",
      "カメラが傾く前に地面がどこまで下がるか。手前の橋と遠いビルの横切る速さを比べる。",
    ],
    [20.625, "映像", "螺旋に沿って旋回", "前の柱が消える方向と、線の束のねじれる向きを追う。"],
    [26.25, "音楽", "4打のコアから回転する壁へ", "低域の戻る30秒を境に、視線が内側から外へ移るか。"],
    [31.875, "連動", "波を描く8体", "機体の軌跡、音に反応した羽根、自機の傾きが同時に読めるか。"],
    [37.5, "映像", "月のそばを滑空", "線の密度を下げた区間。手を止めたときの明るさと音域に注目。"],
    [
      41.25,
      "操作",
      "最後の1部位",
      "最初の8発が解けた後、本体に残り2枠、手前の弾にも1枠。2/2と3/8が同時に見える。",
    ],
    [45, "音楽", "金色の上昇", "終章では狙うものがなくなる。翼の開閉と下に残る波で拍を追えるか。"],
  ],
  flight: [
    [1.09, "操作", "前版の最初の列", "約1.09〜2.72秒に高音域の8つのピーク。"],
    [3.08, "連動", "1列目の発射", "前版の同時着弾。新しい録画で1音ずつどう変わったか。"],
    [8.5, "音楽", "一度に8体をなぞる", "密集した打音と、後から鳴る旋律を聴き分ける。"],
    [23.84, "操作", "ゲートに1打目", "2回撃って待つ。3打目は約31.74秒。"],
    [33.48, "映像", "背景に光が広がる", "平均輝度は約75%。前後の変化を確認。"],
  ],
  "gate-lock": [
    [0.97, "音楽", "前版のゲートの3打", "高音域のピークは0.97、1.09、1.21秒。"],
    [1.96, "操作", "長押しを解放", "中央の映像変化と低音の位置を確認。"],
    [4, "連動", "1拍前との比較", "これまでの通過演出。新しい録画の15秒と比較。"],
  ],
};
const rows = [
  ["mix", "音量"],
  ["high", "高音"],
  ["low", "低音"],
  ["light", "明るさ"],
  ["center", "中央 Δ"],
  ["sides", "両端 Δ"],
];
for (const [, name] of rows) {
  const line = document.createElement("div"),
    label = document.createElement("span");
  label.textContent = name;
  line.append(label, document.createElement("i"));
  $("meters").append(line);
}
const lines = [...$("meters").querySelectorAll("i")];
const colours = lines.map((el) => getComputedStyle(el).color);
const time = (t) =>
  String(Math.floor(t / 60)).padStart(2, "0") +
  ":" +
  ((Math.floor(t * 100) % 6000) / 100).toFixed(2).padStart(5, "0");
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let data,
  name,
  entries = [],
  active,
  zoom = false,
  loop = false,
  blob,
  revision = 0,
  editing,
  drag,
  dirty = false;
let low = 0,
  high = 1,
  windowStart = 0,
  windowEnd = 1;
function renderNotes() {
  $("cues").replaceChildren();
  for (const entry of entries) {
    const [t, kind, fact, idea] = entry;
    const item = document.createElement("div"),
      jump = document.createElement("button");
    item.className = "item";
    jump.className = "jump";
    for (const [tag, value] of [
      ["time", time(t)],
      ["b", kind],
      ["strong", fact],
      ["small", idea],
    ]) {
      const el = document.createElement(tag);
      el.textContent = value;
      jump.append(el);
    }
    jump.setAttribute("aria-current", String(active === entry));
    jump.onclick = () => {
      active = entry;
      seek(t - 0.4);
      renderNotes();
    };
    item.append(jump);
    if (entry[4]) {
      const del = document.createElement("button");
      del.className = "remove";
      del.textContent = "×";
      del.setAttribute("aria-label", "メモを削除");
      del.onclick = () => {
        entries = entries.filter((e) => e !== entry);
        if (active === entry) {
          active = undefined;
          repeat(false);
        }
        dirty = true;
        renderNotes();
        paint();
      };
      item.append(del);
    }
    $("cues").append(item);
  }
  $("count").textContent = entries.length + " CUES" + (dirty ? " · 未保存" : "");
}
function paint() {
  if (!data) return;
  const now = video.currentTime;
  const width = canvas.clientWidth,
    height = canvas.clientHeight,
    ratio = Math.min(2, devicePixelRatio);
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const size = zoom ? Math.min(4, high - low) : high - low;
  if (!drag) windowStart = zoom ? clamp(now - size / 2, low, high - size) : low;
  windowEnd = windowStart + size;
  const x = (t) => (width * (t - windowStart)) / size;
  $("clock").textContent = time(now);
  $("window").textContent = time(windowStart) + " — " + time(windowEnd);
  canvas.setAttribute("aria-valuenow", now.toFixed(2));
  canvas.setAttribute("aria-valuetext", time(now));
  ctx.font = "10px monospace";
  const step =
    [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 30, 60, 120, 300].find((s) => (s * width) / size > 55) ?? 600;
  for (let t = Math.ceil(windowStart / step) * step; t < windowEnd; t += step) {
    ctx.fillStyle = "#263047";
    ctx.fillRect(x(t), 20, 1, height - 20);
    ctx.fillStyle = "#91a3c2";
    ctx.fillText(t.toFixed(step < 1 ? 1 : 0) + "s", x(t) + 4, 13);
  }
  rows.forEach(([key], row) => {
    const audio = row < 3,
      rate = audio ? data.audioHz : data.fps;
    const series = data[key];
    const y = 56 + row * 33;
    const value = series?.[Math.floor((now - low) * rate)];
    lines[row].textContent =
      value == null ? "—" : audio ? value.toFixed(1) + " dB" : (value * 100).toFixed(1) + "%";
    ctx.fillStyle = "#1a2539";
    ctx.fillRect(0, y, width, 1);
    if (!series?.length) return;
    const heightOf = (v) => 28 * clamp(audio ? 1 + v / 72 : v / (row === 3 ? 1 : 0.3), 0, 1);
    const left = Math.max(0, Math.floor((windowStart - low) * rate));
    const right = Math.min(series.length - 1, Math.ceil((windowEnd - low) * rate));
    ctx.beginPath();
    ctx.moveTo(x(low + left / rate), y);
    for (let i = left; i <= right; i++) ctx.lineTo(x(low + i / rate), y - heightOf(series[i]));
    ctx.strokeStyle = colours[row];
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.lineTo(x(low + right / rate), y);
    ctx.globalAlpha = 0.24;
    ctx.fillStyle = colours[row];
    ctx.fill();
    ctx.globalAlpha = 1;
  });
  for (const e of entries) {
    const at = x(e[0]);
    ctx.fillStyle = e === active ? "#ffca75" : "#6ae8cf";
    ctx.beginPath();
    ctx.moveTo(at - 4, 17);
    ctx.lineTo(at + 4, 17);
    ctx.lineTo(at, 23);
    ctx.fill();
    ctx.globalAlpha = e === active ? 0.62 : 0.22;
    ctx.fillRect(at, 23, 1, height - 23);
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = "#fff";
  ctx.fillRect(clamp(x(now), 0, width - 1.5), 16, 1.5, height - 16);
}
function seek(t) {
  video.currentTime = clamp(t, low, high);
  paint();
}
function repeat(next) {
  loop = next;
  if (loop && !active) active = entries.find((e) => e[0] >= video.currentTime) ?? entries.at(-1);
  if (!active) loop = false;
  $("loop").setAttribute("aria-pressed", String(loop));
  if (loop) {
    seek(active[0] - 0.4);
    renderNotes();
  }
}
function update() {
  const from = loop ? Math.max(low, active[0] - 0.4) : low;
  const to = loop ? Math.min(high, active[0] + 1.6) : high;
  if (video.currentTime >= to) {
    if (loop) seek(from);
    else video.pause();
  }
  paint();
  if (!video.paused) requestAnimationFrame(update);
}
async function toggle() {
  if (!video.paused) {
    video.pause();
    return;
  }
  if (video.currentTime >= high - 0.01) seek(low);
  try {
    await video.play();
  } catch {
    $("status").textContent = "再生できません。動画形式やブラウザの設定を確認してください。";
  }
}
video.onplay = () => {
  $("play").textContent = "Ⅱ";
  $("play").setAttribute("aria-label", "一時停止");
  update();
};
video.onpause = () => {
  $("play").textContent = "▶";
  $("play").setAttribute("aria-label", "再生");
  paint();
};
video.onended = () => {
  if (loop) {
    seek(active[0] - 0.4);
    toggle();
  }
};
video.onseeked = paint;
video.onclick = $("play").onclick = toggle;
function step(d) {
  video.pause();
  seek(video.currentTime + d);
}
$("next").onclick = () => step(0.04);
$("back").onclick = () => step(-0.04);
$("speed").onchange = () => {
  video.playbackRate = Number($("speed").value);
};
$("mute").onclick = () => {
  video.muted = !video.muted;
  $("mute").setAttribute("aria-pressed", String(video.muted));
};
$("loop").onclick = () => repeat(!loop);
$("zoom").onclick = () => {
  zoom = !zoom;
  $("zoom").setAttribute("aria-pressed", String(zoom));
  paint();
};
function point(e) {
  const rect = canvas.getBoundingClientRect();
  seek(windowStart + ((e.clientX - rect.left) / rect.width) * (windowEnd - windowStart));
}
canvas.onpointerdown = (e) => {
  if (!data) return;
  drag = true;
  video.pause();
  repeat(false);
  canvas.setPointerCapture(e.pointerId);
  point(e);
};
canvas.onpointermove = (e) => {
  if (drag) point(e);
};
canvas.onlostpointercapture = () => {
  drag = false;
  paint();
};
canvas.onkeydown = (e) => {
  if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
    e.preventDefault();
    step(e.key === "ArrowLeft" ? -0.04 : 0.04);
  }
};
new ResizeObserver(paint).observe(canvas);
function form(show) {
  $("edit").hidden = !show;
  $("cues").hidden = show;
  $("add").disabled = show;
  $("save").disabled = show;
}
$("add").onclick = () => {
  if (!data) return;
  video.pause();
  repeat(false);
  editing = video.currentTime;
  $("stamp").textContent = time(editing);
  $("edit").reset();
  form(true);
  $("fact").focus();
};
$("cancel").onclick = () => form(false);
$("edit").onsubmit = (e) => {
  e.preventDefault();
  if (!$("fact").value.trim()) return;
  active = [editing, $("kind").value, $("fact").value.trim(), $("idea").value.trim(), true];
  entries.push(active);
  entries.sort((a, b) => a[0] - b[0]);
  dirty = true;
  form(false);
  renderNotes();
  paint();
  $("cues").querySelector('[aria-current="true"]').scrollIntoView({ block: "nearest" });
};
$("save").onclick = () => {
  if (!data) return;
  const file = new Blob([JSON.stringify({ clip: name, entries, analysis: data })], {
    type: "application/json",
  });
  const link = document.createElement("a");
  link.download = "sync-wave-cues.json";
  link.href = URL.createObjectURL(file);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 15000);
  dirty = false;
  renderNotes();
  $("status").textContent = "ノートのダウンロードを開始しました。録画は含まれません。";
};
function validate(d) {
  if (
    !d ||
    d.version !== 1 ||
    !Number.isFinite(d.start) ||
    d.start < 0 ||
    !(d.duration > 0) ||
    !Number.isFinite(d.duration)
  )
    throw Error("計測範囲を確認してください。");
  if (d.manual === true) {
    if (rows.some(([key]) => key in d)) throw Error("動画単体のノートを確認してください。");
    return;
  }
  if (d.duration > 120 || d.audioHz !== 100 || d.fps !== 25)
    throw Error("tools/cues.py で作成した計測JSONを選んでください。");
  rows.forEach(([key], i) => {
    const seq = d[key];
    if (
      !Array.isArray(seq) ||
      seq.length < Math.floor(d.duration * (i < 3 ? 100 : 25)) ||
      !seq.every(Number.isFinite)
    )
      throw Error("計測値が欠けています。");
  });
}
async function load(key, file, note) {
  const id = ++revision;
  if (!file && (typeof key !== "string" || !Object.hasOwn(samples, key)))
    throw Error("外部のノートは元の動画と一緒に選択してください。");
  const info =
    note?.analysis ?? note ?? (file ? null : await fetch(key + ".json").then((r) => r.json()));
  if (id !== revision) return;
  if (info) validate(info);
  const values = note?.entries ?? (file ? [] : samples[key]);
  if (
    !Array.isArray(values) ||
    !values.every(
      (e) =>
        Array.isArray(e) &&
        Number.isFinite(e[0]) &&
        e.length >= 4 &&
        [e[1], e[2], e[3]].every((s) => typeof s === "string"),
    )
  )
    throw Error("ノートを読み取れません。");
  video.pause();
  repeat(false);
  active = undefined;
  data = null;
  form(false);
  if (blob) URL.revokeObjectURL(blob);
  blob = file ? URL.createObjectURL(file) : null;
  name = file ? "local" : key;
  const local = document.querySelector('option[value="local"]');
  if (file && !local) $("clip").add(new Option("手元の動画", "local"));
  if (!file) local?.remove();
  $("clip").value = name;
  $("status").textContent = "録画を読み込み中…";
  video.onerror = () => {
    $("status").textContent = "この動画を読み込めません。ブラウザで再生できる動画を選んでください。";
  };
  video.onloadedmetadata = () => {
    if (id !== revision) return;
    if (!Number.isFinite(video.duration) || video.duration < 0.1) {
      $("status").textContent = "長さを取得できる動画を選んでください。";
      return;
    }
    data = info ?? { version: 1, start: 0, duration: video.duration, manual: true };
    low = data.start;
    high = Math.min(video.duration, low + data.duration);
    if (high <= low) {
      data = null;
      $("status").textContent = "計測区間が動画の範囲外です。";
      return;
    }
    entries = values
      .filter((e) => e[0] >= low && e[0] <= high)
      .slice()
      .sort((a, b) => a[0] - b[0]);
    dirty = false;
    $("status").textContent = data.manual
      ? "動画単体で再生中です。計測グラフを表示するには動画と計測JSONを一緒に選択してください。"
      : "音声 10 ms ／ 映像 40 ms　　場面を選んで再生。映像には強い発光があります。";
    canvas.setAttribute("aria-valuemin", low);
    canvas.setAttribute("aria-valuemax", high);
    video.playbackRate = Number($("speed").value);
    renderNotes();
    seek(low);
  };
  video.src = blob ?? "../" + key + ".mp4";
}
function warn() {
  return dirty && !confirm("未保存のノートがあります。破棄して切り替えますか？");
}
function error(e) {
  $("status").textContent = e.message;
  if (name) $("clip").value = name;
}
$("clip").onchange = () => {
  if (warn()) {
    $("clip").value = name;
    return;
  }
  load($("clip").value).catch(error);
};
$("import").onclick = () => $("files").click();
$("files").onchange = async () => {
  const files = [...$("files").files];
  $("files").value = "";
  if (!files.length || warn()) return;
  try {
    const json = files.find((f) => f.name.toLowerCase().endsWith(".json")),
      movie = files.find((f) => f !== json);
    if (
      files.length > Number(!!json) + Number(!!movie) ||
      (movie && !/\.(mp4|webm)$/i.test(movie.name)) ||
      json?.size > 3000000
    )
      throw Error("1本の動画と計測JSONまたはノート1つまでを選んでください。");
    const note = json ? JSON.parse(await json.text()) : null;
    await load(note?.clip, movie, note);
  } catch (e) {
    error(e);
  }
};
const initial = new URLSearchParams(location.search).get("clip");
load(Object.hasOwn(samples, initial) ? initial : "phrasing").catch(error);
