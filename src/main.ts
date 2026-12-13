import "./ui/style.css";
import { Runner } from "./game/runner";
import { Devices } from "./input/devices";
import { controls, MAX_LOCKS } from "./input/aim";
import { BAR, clamp, position } from "./core/time";
import { quality, View } from "./render/view";
import { carrier } from "./content/carrier";
import { project } from "./content/project";
import type { Stage } from "./content/schema";
import { Score } from "./audio/score";
import type { Files } from "./audio/bank";
import type { Mix } from "./audio/mixer";
import { button, esc, help, prefs, save, settings } from "./ui/prefs";
import { title } from "./ui/title";
import { Pilot, type Mode } from "./qa/pilot";
const app = document.querySelector("main")!;
app.innerHTML = `<div id="portrait">↻　横画面に回転してください</div><div id="screen"><canvas id="scene"></canvas><canvas id="hud"></canvas><div id="playUI"></div><div id="page"></div><div id="debug"></div></div><div id="notice" role="status"></div>`;
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const screenBox = el("screen"),
  canvas = el<HTMLCanvasElement>("scene"),
  page = el("page"),
  ui = el("playUI");
const qa = new URLSearchParams(location.search).has("qa");
if (
  !canvas.getContext("webgl2", { antialias: true, powerPreference: "high-performance" }) ||
  !window.AudioContext
) {
  page.innerHTML = '<div class="sheet">WebGL 2 と Web Audio 対応のブラウザで開いてください。</div>';
  throw Error("WebGL2 / Web Audio required");
}
const view = new View(canvas, el("hud"));
let original: Stage;
let game = new Runner(project()),
  score: Score | undefined,
  ctx: AudioContext | undefined;
let mode: "home" | "play" | "pause" | "loading" | "result" | "options" | "info" | "studio" = "home";
let last = 0,
  lastTitle = -100,
  noticeTimer = 0,
  back = "home",
  epoch = 0,
  debug = false,
  pilot: Pilot | undefined;
let stage: Stage,
  files: Files = new Map(),
  mix: Mix = prefs.mix;
let editor: Editor | undefined,
  testing = false,
  preview = false;
interface Editor {
  tick: (g: Runner, score?: Score) => void;
  restore: () => void;
  stop: () => void;
}
const frames: number[] = [];
function notify(s: unknown) {
  el("notice").textContent = String(s);
  clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => (el("notice").textContent = ""), 6000);
}
function audio() {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: "interactive" });
    ctx.onstatechange = () => {
      if (ctx?.state !== "running" && mode === "play") pause();
    };
  }
  return ctx;
}
function halt() {
  epoch++;
  devices.cancel();
  game.aim.cancel();
  score?.stop();
  score = undefined;
  ui.replaceChildren();
  screenBox.classList.remove("live");
}
function show(s: string) {
  page.innerHTML = s;
  page.scrollTop = 0;
}
function sheet(sub: string, head: string, body: string) {
  show(`<div class="sheet"><small>${sub}</small><h2>${head}</h2>${body}</div>`);
}
function home() {
  halt();
  mode = "home";
  editor?.stop();
  editor = undefined;
  testing = false;
  preview = false;
  pilot = undefined;
  mix = prefs.mix;
  files = new Map();
  if (original) stage = original;
  view.resetScale();
  game = new Runner(project());
  show(title());
  lastTitle = -100;
  back = "home";
}
function pause() {
  if (mode !== "play") return;
  if (preview) {
    editor?.restore();
    return;
  }
  halt();
  mode = "pause";
  sheet(
    "PAUSED　 /　 " + position(game.tick),
    esc(game.song.name),
    button("resume", "Resume", "primary") +
      button("settings", "Settings") +
      button("retry", "Retry") +
      exitButton(),
  );
}
function exitButton() {
  return button(testing ? "return" : "home", testing ? "Return to Studio" : "Title");
}
function result() {
  halt();
  mode = "result";
  const ok = game.result === "clear";
  const t = Math.round(game.time);
  const metrics = [
    ["SCORE", game.score],
    ["DESTROYED", Math.round((100 * game.kills) / Math.max(1, game.spawned)) + "%"],
    ["MAX LOCK", game.maxLocks],
    ["MAX COMBO", game.maxCombo],
    ["SYNC RATE", Math.round(game.sync) + "%"],
    ["TIME", Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0")],
  ];
  sheet(
    esc(stage.name) +
      "　 /　 " +
      (ok ? "CLEAR" : game.result === "timeout" ? "ARRAY TIMEOUT" : "SIGNAL LOST"),
    ok ? "Synchronized" : game.route.failedAt <= game.playTick ? "Gate closed" : "Link lost",
    (game.route.failedAt <= game.playTick
      ? "<p>白いコアを長押しでロックし、枠が金色になったら離してゲートを開きます。</p>"
      : "") +
      '<div class="stats">' +
      metrics.map(([k, v]) => `<div>${k}<b>${v}</b></div>`).join("") +
      "</div>" +
      (game.route.failedAt <= game.playTick ? button("gate-retry", "Retry gate", "primary") : "") +
      button("retry", "Retry", "primary") +
      exitButton(),
  );
}
function failure(e: unknown) {
  if (preview) {
    editor?.restore();
    notify(e);
    return;
  }
  halt();
  mode = "info";
  sheet(
    "AUDIO　 /　 ERROR",
    "Playback stopped",
    "<p>" + esc(String(e)) + "</p>" + button("retry", "Retry", "primary") + exitButton(),
  );
}
async function start(at = 0, resume = false) {
  halt();
  const serial = epoch;
  mode = "loading";
  if (!preview)
    sheet(
      "INITIALIZING　 /　 WEB AUDIO",
      "Connecting",
      '<p id="load">音声を有効にしています。反応がない場合は画面をタップしてください。</p>' +
        button("enable", "Enable audio") +
        exitButton(),
    );
  try {
    const c = audio();
    await c.resume();
    if (!original) await load();
    if (serial !== epoch) return;
    if (!resume) game = new Runner(stage, () => {}, preview, at);
    game.space.motion = quality.motion;
    game.aim.assist = controls.assist;
    const s = new Score(c, game, files, mix, failure);
    score = s;
    game.respond = (k, a, n) => {
      s.respond(k, a, n);
      if (!preview && ["lock", "release", "hurt"].includes(k))
        devices.feedback(k === "hurt" ? 88 : k === "release" ? 27 : 9);
    };
    await s.start(game.playTick, (v) => {
      if (serial === epoch && el("load")) el("load").textContent = "AUDIO　" + Math.round(v * 100) + "%";
    });
    if (serial !== epoch) return;
    if (document.hidden) {
      mode = "play";
      pause();
      return;
    }
    mode = "play";
    show("");
    frames.length = 0;
    if (!preview) {
      screenBox.classList.add("live");
      ui.innerHTML = button("pause", "Ⅱ") + button("drive", "OD", "od") + '<div id="hint"></div>';
      ui.querySelector("button")!.setAttribute("aria-label", "Pause");
      ui.classList.toggle("left", controls.left);
    }
    if (pilot && !resume) pilot.next = game.time;
  } catch (e) {
    if (serial === epoch) failure(e);
  }
}
let fetching: Promise<void> | undefined;
function load() {
  fetching ??= fetch("./session.json")
    .then((r) => r.json())
    .then((s) => {
      original = carrier(s);
      stage = original;
    })
    .catch((e) => {
      fetching = undefined;
      throw e;
    });
  return fetching;
}
function go(k: string) {
  if (k === "home") home();
  if (k === "resume") void start(0, true);
  if (k === "gate-retry" && game.gate) void start(game.gate.start);
  if (k === "start" || k === "retry") void start();
  if (k === "enable") void audio().resume().catch(notify);
  if (k === "pause") pause();
  if (k === "drive") game.drive();
  if (k === "back") {
    if (back === "pause") {
      mode = "play";
      pause();
    } else home();
  }
  if (k === "settings") {
    back = mode === "pause" ? "pause" : "home";
    mode = "options";
    settings(page, () => {
      view.resetScale();
      if (!save()) notify("設定を保存できませんでした");
    });
  }
  if (k === "full")
    void (
      document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen()
    ).catch(notify);
  if (k === "stages") {
    mode = "info";
    sheet(
      "SELECT AREA",
      "Stage Select",
      button("start", "01　CARRIER　　 05:30", "primary") +
        "<p>128 BPM　 /　 D MINOR　 /　 176 BARS</p>" +
        button("open-stage", "Open .syncstage") +
        '<input id="cartridge" type="file" hidden accept=".syncstage,.zip">' +
        button("studio", "Studio") +
        button("home", "Back"),
    );
  }
  if (k === "open-stage") {
    const input = el<HTMLInputElement>("cartridge");
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const { unpack } = await import("./studio/io");
        const data = await unpack(file);
        if (!input.isConnected) return;
        stage = data.stage;
        mix = data.mix;
        files = data.files;
        sheet(
          "LOCAL STAGE",
          esc(stage.name),
          button("start", "Start", "primary") + button("home", "Back"),
        );
      } catch (e) {
        notify(e);
      }
    };
    input.click();
  }
  if (k === "credits") {
    mode = "info";
    sheet(
      "SYNC-WAVE",
      "Credits",
      "<p>Original concept　 /　 DaifukuOhnuma<br>Music　 /　 Glass Meridian<br>Design, code & original sound production　 /　 Codex<br>Three.js · Web Audio · libopus · Zod · fflate<br>Space Grotesk · IBM Plex Mono<br>ヘッドホン推奨。光の演出は Settings で調整できます。</p>" +
        button("home", "Back", "primary"),
    );
  }
  if (k === "return") editor?.restore();
  if (k === "studio") {
    Promise.all([load(), import("./studio/studio")])
      .then(([, module]) => {
        halt();
        mode = "studio";
        show("");
        pilot = undefined;
        editor = new module.Studio({
          screen: screenBox,
          original,
          audio,
          home,
          pause() {
            halt();
            mode = "studio";
            show("");
            testing = false;
            preview = false;
          },
          render(g) {
            game = g;
            view.resize();
            render(g);
          },
          play(s, tick, test) {
            stage = s.stage;
            files = s.files;
            mix = s.mix;
            testing = test;
            preview = !test;
            view.resize();
            void start(tick);
          },
          notify,
        });
      })
      .catch(notify);
  }
}
function menu(k: string) {
  if (mode === "studio" || preview) return;
  const items = Array.from(page.querySelectorAll<HTMLElement>("button,input:not([hidden]),select"));
  const i = items.indexOf(document.activeElement as HTMLElement),
    item = items[i];
  if (k === "ok") (item ?? items[0])?.click();
  if (k === "upMenu" || k === "downMenu")
    items[(i + (k === "upMenu" ? -1 : 1) + items.length) % items.length]?.focus();
  if (k === "left" || k === "right") {
    const sign = k === "left" ? -1 : 1;
    if (item instanceof HTMLInputElement && item.type === "range") {
      item.stepUp(sign);
      item.dispatchEvent(new Event("input"));
    }
    if (item instanceof HTMLSelectElement) {
      item.selectedIndex = clamp(item.selectedIndex + sign, 0, item.options.length - 1);
      item.dispatchEvent(new Event("input"));
    }
  }
  if (k === "back" || k === "pause") {
    if (mode === "pause") go("resume");
    else if (mode === "options") go("back");
    else if (mode !== "home") go(testing ? "return" : "home");
  }
}
const devices = new Devices(
  canvas,
  () => (mode === "play" && !preview ? game.aim : undefined),
  pause,
  () => game.drive(),
  menu,
  notify,
  advanceGame,
);
for (const node of [page, ui])
  node.onclick = (e) => {
    const b = (e.target as Element).closest<HTMLElement>("[data-do]");
    if (b) go(b.dataset.do!);
  };
window.addEventListener("keydown", (e) => {
  if (e.repeat) return;
  if (e.code === "Escape" && mode !== "play" && !e.defaultPrevented) menu("back");
  if (e.code === "F3") {
    e.preventDefault();
    debug = !debug;
    el("debug").textContent = "";
  }
});
canvas.addEventListener("webglcontextlost", (e) => {
  e.preventDefault();
  pause();
  notify("WebGL の復帰を待っています");
});
canvas.addEventListener("webglcontextrestored", () => {
  view.resize();
  notify("描画を復旧しました");
});
new ResizeObserver(() => {
  view.resize();
  if (mode === "studio") render(game);
}).observe(screenBox);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && preview) pause();
});
function render(g: Runner) {
  view.level = score?.mixer.peak("Music") ?? 0;
  view.strikes = score?.strikes ?? [];
  view.note = score
    ? Math.max(0, ...score.flashes.filter((t) => t <= g.playTick).map((t) => 1 - (g.playTick - t) / 480))
    : 0;
  view.draw(g);
}
function advanceGame() {
  if (mode === "play" && score) game.advance(score.visual(prefs.offset));
}
function gateHint(remaining: number) {
  const n = game.gateLocks;
  if (n === remaining) return "離してゲートを開く";
  if (game.aim.locks.length === MAX_LOCKS) return "いったん離して発射　/　もう一度コアを狙う";
  return n ? "白いコアを狙い続ける　" + n + "/" + remaining : "白いコアを長押し　/　金色で離す";
}
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = now - last;
  last = now;
  advanceGame();
  devices.poll(Math.min(0.25, dt / 1000));
  if (mode === "home" && now - lastTitle > (quality.level === 0 ? 64 : 38)) {
    view.title(game);
    lastTitle = now;
  }
  if (mode !== "play" || !score) return;
  if (!preview) view.adapt(dt);
  frames.push(dt);
  if (frames.length > 30000) frames.shift();
  pilot?.play(game);
  render(game);
  if (preview) {
    editor?.tick(game, score);
    return;
  }
  const touch = devices.device === "touch";
  ui.querySelector("button.od")!.classList.toggle("ready", game.charge === 100);
  ui.querySelector<HTMLElement>("button.od")!.hidden = !touch;
  const tutor = stage.events.find((e) => e.kind === "gameplay" && e.action === "tutorial");
  const bar = (game.tick - (tutor?.tick ?? 0)) / BAR;
  const i = bar < 2 ? 0 : bar < 8 ? 1 : 2;
  el("hint").textContent =
    game.gate && !game.gate.ready
      ? gateHint(game.gate.remaining)
      : tutor &&
          game.actors.some((a) => a.family === "Prism" && !a.bolt && a.hp === 2 && a.valid) &&
          !game.threats.length &&
          !game.phase
        ? "×2 を狙い続ける　/　2/2 で離して撃破"
        : game.threats.length
          ? "赤い弾をロック　/　帯は左右に回避"
          : tutor && score.live && bar >= 4 && bar < 8
            ? "逆から弾く　 /　 1体ずつ離すと単音"
            : tutor && bar >= 0 && bar < 12
              ? help[devices.device][i]
              : "";
  if (debug)
    el("debug").textContent =
      `${position(game.tick)}　${Math.round(1000 / dt)} FPS　${view.gl.info.render.calls} calls　${(score.bank.bytes / 1048576).toFixed(1)} MiB　${score.bank.pending.size} loading　${score.nodes.size} nodes / ${score.voices.size} voices`;
  if (game.result) result();
}
window.addEventListener("pagehide", (e) => {
  if (e.persisted) pause();
  else {
    halt();
    view.dispose();
    void ctx?.close();
  }
});
if (qa)
  Object.assign(window, {
    read: () => game,
    qa: () => ({ view, score, frames, game, mode, quality }),
    pilot: (m: Mode) => {
      pilot = new Pilot(m);
    },
    seek: (bar: number) => start(bar * BAR),
  });
home();
void load().catch(notify);
requestAnimationFrame(frame);
