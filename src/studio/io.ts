import { zipSync, strToU8, strFromU8, unzipSync } from "fflate";
import { type Asset, type Stage, compile } from "../content/schema";
import { checkWav, fileFor, hash, type Files } from "../audio/bank";
import { type Mix, defaults } from "../audio/mixer";
import { clamp } from "../core/time";
export type Session = { stage: Stage; files: Files; mix: Mix };
const MB = 1024 ** 2,
  max = 224 * MB;
export const uid = (prefix: string) => prefix + crypto.randomUUID().slice(0, 10);
export function fresh(stage: Stage): Session {
  return { stage: compile(stage), files: new Map(), mix: defaults() };
}
export function copy(s: Session): Session {
  return { stage: structuredClone(s.stage), files: new Map(s.files), mix: structuredClone(s.mix) };
}
export function safeMix(stage: Stage, raw: Mix) {
  const out = defaults();
  for (const id of [...Object.keys(out), ...stage.tracks.map((t) => t.id)]) {
    const v = raw?.[id];
    if (v && Number.isFinite(v.gain) && Number.isFinite(v.send))
      out[id] = {
        gain: clamp(v.gain, 0, 2),
        mute: v.mute === true,
        solo: v.solo === true,
        send: clamp(v.send),
      };
  }
  return out;
}
export async function pack(session: Session) {
  const s = compile(session.stage);
  const files: Record<string, Uint8Array> = {
    "stage.json": strToU8(JSON.stringify(s)),
    "manifest.json": strToU8(
      JSON.stringify({
        format: "Sync-wave",
        version: 1,
        mix: session.mix,
        assets: s.assets.map((a) => [a.path, a.sha256]),
      }),
    ),
  };
  let total = 0;
  for (const a of s.assets) {
    const blob = await fileFor(a, session.files);
    total += blob.size;
    if (total > max - 8 * MB) throw Error("容量上限 216 MiB");
    const data = await blob.arrayBuffer();
    if ((await hash(data)) !== a.sha256) throw Error(a.path + " 破損");
    files[a.path] = new Uint8Array(data);
  }
  return new Blob([new Uint8Array(zipSync(files, { level: 0 }))], { type: "application/zip" });
}
export async function unpack(file: Blob): Promise<Session> {
  if (file.size > max || file.size < 22) throw Error("パッケージ容量不正");
  const names = new Set<string>();
  let sum = 0;
  const data = new Uint8Array(await file.arrayBuffer());
  const raw = unzipSync(data, {
    filter(info) {
      const { name, originalSize, size, compression } = info;
      const meta = name === "manifest.json" || name === "stage.json";
      sum += size;
      if (
        names.has(name) ||
        names.size >= 482 ||
        compression !== 0 ||
        size !== originalSize ||
        sum > max ||
        size > (meta ? 4 : 80) * MB ||
        (!meta && !/^audio\/[a-zA-Z0-9_-]{1,90}\.(wav|ogg)$/.test(name))
      )
        throw Error("未対応の ZIP / パス / サイズ");
      names.add(name);
      return true;
    },
  });
  const manifest = JSON.parse(strFromU8(raw["manifest.json"]));
  if (manifest.format !== "Sync-wave" || manifest.version !== 1)
    throw Error("manifest のバージョンが不正");
  const stage = compile(JSON.parse(strFromU8(raw["stage.json"])));
  const files: Files = new Map();
  if (names.size !== stage.assets.length + 2) throw Error("素材数が一致しません");
  for (const a of stage.assets) {
    const u = raw[a.path];
    if (!u) throw Error(a.path + " がありません");
    const bytes = new Uint8Array(u).buffer;
    if ((await hash(bytes)) !== a.sha256) throw Error(a.path + " 破損");
    if (a.path.endsWith(".wav")) checkWav(bytes);
    else if (
      strFromU8(u.subarray(0, 4)) !== "OggS" ||
      a.frames > 48000 * 20 ||
      bytes.byteLength > 2 * MB
    )
      throw Error("Ogg Opus 入力不正");
    files.set(a.path, new Blob([bytes]));
  }
  return { stage, files, mix: safeMix(stage, manifest.mix) };
}
export async function readWav(file: File, bpm: number, ctx: AudioContext) {
  if (file.size > 80 * MB) throw Error("WAV は 1 本 80 MiB まで");
  const buf = await file.arrayBuffer();
  const { frames, rate, channels } = checkWav(buf);
  const sha256 = await hash(buf);
  const audio = await ctx.decodeAudioData(buf);
  const peaks = new Array<number>(240).fill(0);
  for (let ch = 0; ch < channels; ch++) {
    const x = audio.getChannelData(ch);
    for (let i = 0; i < x.length; i++) {
      if (!Number.isFinite(x[i])) throw Error("WAV 非数値サンプル");
      const b = Math.floor((i * peaks.length) / x.length);
      peaks[b] = Math.min(1, Math.max(peaks[b], Math.abs(x[i])));
    }
  }
  const id = uid("wav");
  const a: Asset = {
    id,
    path: "audio/" + id + ".wav",
    sha256,
    rate,
    channels,
    frames,
    peaks,
    tail: 0,
    loopStart: 0,
    loopEnd: frames,
    kind: "stem",
    gain: 1,
    bpm,
    beats: Math.round((((frames / rate) * bpm) / 60) * 1000) / 1000,
    key: null,
    root: null,
    meter: "4/4",
    author: "Local",
    license: "User provided",
  };
  return a;
}
function db() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("sync-wave-projects", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("sessions");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export async function persist(s: Session, key = s.stage.name) {
  const c = await db();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = c.transaction("sessions", "readwrite");
      tx.objectStore("sessions").put(s, key);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? Error("保存容量不足"));
    });
  } finally {
    c.close();
  }
}
export async function saved(key?: string) {
  const c = await db();
  try {
    return await new Promise<string[] | Session>((resolve, reject) => {
      const obj = c.transaction("sessions").objectStore("sessions"),
        req = key ? obj.get(key) : obj.getAllKeys();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    c.close();
  }
}
export function download(data: Blob, name: string) {
  const url = URL.createObjectURL(data),
    a = document.createElement("a");
  a.href = url;
  a.download = name.replace(/[^\p{L}\d_.-]/gu, "-") + ".syncstage";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
