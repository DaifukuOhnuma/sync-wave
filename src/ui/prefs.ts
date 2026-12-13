import { controls } from "../input/aim";
import { quality } from "../render/view";
import { defaults } from "../audio/mixer";
import { buses } from "../content/schema";
export const prefs = { mix: defaults(), offset: 0 };
if (matchMedia("(pointer:coarse)").matches) quality.level = 0;
try {
  const r = JSON.parse(localStorage.getItem("sync.v1") || "null");
  if (r) {
    for (const k of buses)
      if (r.mix[k].gain >= 0 && r.mix[k].gain <= 1) prefs.mix[k].gain = r.mix[k].gain;
    if (Math.abs(r.offset) <= 250) prefs.offset = r.offset;
    for (const [name, obj] of [
      ["quality", quality],
      ["controls", controls],
    ] as const)
      for (const [k, v] of Object.entries(obj))
        if (typeof r[name][k] === typeof v) Object.assign(obj, { [k]: r[name][k] });
  }
} catch {}
export function save() {
  try {
    localStorage.setItem("sync.v1", JSON.stringify({ ...prefs, quality, controls }));
  } catch {
    return false;
  }
  return true;
}
export function esc(s: string) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
export function button(id: string, text: string, cls = "") {
  return `<button type="button" data-do="${id}" class="${cls}">${text}</button>`;
}
export const help = {
  mouse: [
    "左ボタンを押したまま、敵をなぞる",
    "離して一斉発射　•　最大 8 ロック",
    "右クリック / Space で OVERDRIVE　•　Esc でポーズ",
  ],
  touch: [
    "指を置いて、敵をなぞる",
    "指を離して一斉発射　•　最大 8 ロック",
    "専用ボタンで OVERDRIVE とポーズ",
  ],
  pad: [
    "RT / R2 を押しながら左スティックでなぞる",
    "RT / R2 を離して発射　•　最大 8 ロック",
    "RB / R1 で OVERDRIVE　•　Menu でポーズ",
  ],
};
export function settings(node: HTMLElement, change: () => void) {
  node.innerHTML = `<div class="sheet"><small>SYSTEM　 /　 01</small><h2>Settings</h2><div class="settings"><section><h3>Audio</h3></section><section><h3>Control</h3></section><section><h3>Display</h3></section></div><p>${Object.values(
    help,
  )
    .map((t) => t.join("　"))
    .join(
      "<br>",
    )}</p><p>耐久のある敵は狙い続けると16分音符ごとに追加ロック。金色で撃破に必要な数が揃います。白いゲートは1回ずつ離して撃ちます。</p><p>赤い弾はロックして迎撃。赤い帯は照準を左右に動かして回避。</p>${button("back", "Back", "primary")}</div>`;
  const blocks = node.querySelectorAll("section");
  function field(
    i: number,
    label: string,
    obj: object,
    key: string,
    min = 0,
    max = 1,
    step = 0.01,
    values?: string[],
  ) {
    const row = document.createElement("label");
    const current = Reflect.get(obj, key),
      check = typeof current === "boolean";
    row.innerHTML = `<span>${label}</span>${values ? "<select>" + values.map((x) => "<option>" + x + "</option>").join("") + "</select>" : check ? '<input type="checkbox">' : `<input type="range" min="${min}" max="${max}" step="${step}"><output>${current}</output>`}`;
    const el = row.querySelector("input,select") as HTMLInputElement;
    if (values) (el as unknown as HTMLSelectElement).selectedIndex = current;
    else if (check) el.checked = current;
    else el.value = current;
    el.oninput = () => {
      const v = values
        ? (el as unknown as HTMLSelectElement).selectedIndex
        : check
          ? el.checked
          : +el.value;
      Reflect.set(obj, key, v);
      if (row.querySelector("output")) row.querySelector("output")!.textContent = String(v);
      change();
    };
    blocks[i].append(row);
  }
  for (const id of buses) field(0, id, prefs.mix[id], "gain");
  field(0, "A/V ms", prefs, "offset", -250, 250, 5);
  for (const k of ["mouse", "pad", "touch"]) field(1, k, controls, k, 0.45, 2, 0.05);
  field(1, "Dead zone", controls, "dead", 0, 0.65);
  field(1, "Assist", controls, "assist", 0.02, 0.18, 0.002);
  field(1, "Touch ↑ px", controls, "offset", 0, 64, 1);
  field(1, "Vibration", controls, "vibrate");
  field(1, "左利き", controls, "left");
  field(2, "Quality", quality, "level", 0, 2, 1, ["Low", "Medium", "High"]);
  for (const k of ["motion", "flash", "trails", "rgb"]) field(2, k, quality, k);
  if (document.fullscreenEnabled)
    blocks[2].insertAdjacentHTML("beforeend", button("full", "Full screen"));
}
