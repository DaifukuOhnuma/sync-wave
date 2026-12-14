import "./studio.css";
import { BAR, clamp, position } from "../core/time";
import { type Stage, type Kind, type Family, type Asset, lane, compile } from "../content/schema";
import { Runner } from "../game/runner";
import { Bank } from "../audio/bank";
import type { Score } from "../audio/score";
import { esc } from "../ui/prefs";
import { fresh, copy, uid, pack, unpack, download, persist, saved, readWav, type Session } from "./io";
import { History, createCue, addTrack, makeClip, sample, snaps, warnings } from "./model";
import { inspector, library, timeline, shell, labelWidth, mixer, btn } from "./widgets";
type Host = {
  screen: HTMLElement;
  original: Stage;
  audio: () => AudioContext;
  pause: () => void;
  home: () => void;
  render: (g: Runner) => void;
  notify: (e: unknown) => void;
  play: (s: Session, tick: number, test: boolean) => void;
};
export class Studio {
  root = document.createElement("div");
  history: History;
  sel = "cDrums0";
  assetMode = false;
  dirty = false;
  playing = false;
  testing = false;
  cursor = 0;
  zoom = 76;
  snap: number = BAR;
  saveTimer = 0;
  serial = 0;
  currentScore?: Score;
  solo?: AudioBufferSourceNode;
  bank?: Bank;
  replacement = "";
  constructor(public host: Host) {
    this.history = new History(fresh(host.original));
    this.root.className = "desk";
    this.root.innerHTML = shell();
    host.screen.parentElement!.append(this.root);
    this.$("monitor").append(host.screen);
    this.root.onclick = (e) => {
      const b = (e.target as Element).closest<HTMLElement>("[data-act]");
      if (b && !b.classList.contains("dragging")) void this.action(b.dataset.act!).catch(host.notify);
    };
    this.root.oninput = (e) => {
      const el = e.target as HTMLInputElement;
      if (el.id === "zoom") {
        this.zoom = +el.value;
        this.drawRoll(true);
        return;
      }
      if (el.dataset.mix) {
        const id = el.closest<HTMLElement>("[data-strip]")!.dataset.strip!;
        Reflect.set(
          this.session.mix[id],
          el.dataset.mix,
          el.type === "checkbox" ? el.checked : +el.value,
        );
        this.currentScore?.mixer.apply();
        this.mark();
      }
    };
    this.root.onchange = (e) => {
      const el = e.target as HTMLInputElement;
      if (el.id === "wav" || el.id === "package") {
        const files = Array.from(el.files ?? []);
        el.value = "";
        if (files.length) void this.import(files, el.id === "package").catch(host.notify);
      } else if (el.id === "snap") this.snap = snaps[(el as unknown as HTMLSelectElement).selectedIndex];
      else if (el.id === "seek") this.seek((+el.value - 1) * BAR);
      else if (el.id === "bpm" || el.dataset.prop) this.property(el);
    };
    this.$("timeline").onpointerdown = (e) => this.drag(e);
    this.root.ondragstart = (e) => {
      const b = (e.target as Element).closest<HTMLElement>(".drag");
      if (b) e.dataTransfer?.setData("application/x-sync", b.dataset.act!);
    };
    this.$("timeline").ondragover = (e) => e.preventDefault();
    this.$("timeline").ondrop = (e) => {
      e.preventDefault();
      const data = e.dataTransfer?.getData("application/x-sync");
      if (!data || !/^(add|asset):/.test(data)) return;
      this.seek(this.xTick(e.clientX));
      const row = (e.target as Element).closest<HTMLElement>("[data-lane]")?.dataset.lane;
      if (data.startsWith("asset:")) this.place(data.slice(6), row);
      else void this.action(data).catch(host.notify);
    };
    window.addEventListener("keydown", this.key);
    this.paint();
  }
  $<T extends HTMLElement = HTMLElement>(id: string) {
    return this.root.querySelector<T>("#" + id)!;
  }
  get session() {
    return this.history.state;
  }
  get s() {
    return this.session.stage;
  }
  num(id: string) {
    return Number(this.$<HTMLInputElement>(id).value);
  }
  key = (e: KeyboardEvent) => {
    if (
      this.testing ||
      e.defaultPrevented ||
      ["INPUT", "SELECT", "TEXTAREA"].includes((e.target as Element)?.tagName)
    )
      return;
    let a = "";
    if (e.ctrlKey || e.metaKey)
      a = (
        { z: e.shiftKey ? "redo" : "undo", y: "redo", s: "save", d: "duplicate" } as Record<
          string,
          string
        >
      )[e.key.toLowerCase()];
    else if (e.code === "Space") a = this.playing ? "pause" : "play";
    else if (e.code === "Delete") a = "remove";
    else if (e.code === "Escape") a = "pause";
    if (a) {
      e.preventDefault();
      void this.action(a).catch(this.host.notify);
    }
  };
  status(text: string) {
    this.$("status").textContent = text;
  }
  updateCursor(follow = false) {
    const x = (this.cursor / BAR) * this.zoom + labelWidth;
    const roll = this.$("timeline");
    this.$("bbt").textContent = position(this.cursor);
    this.$("playhead").style.left = x + "px";
    if (document.activeElement !== this.$("seek"))
      this.$<HTMLInputElement>("seek").value = String(Math.floor(this.cursor / BAR) + 1);
    if (follow && (x < roll.scrollLeft + labelWidth || x > roll.scrollLeft + roll.clientWidth - 35))
      roll.scrollLeft = Math.max(0, x - labelWidth - 50);
  }
  drawRoll(follow = false) {
    const el = this.$("timeline"),
      x = el.scrollLeft,
      y = el.scrollTop;
    el.innerHTML = timeline(this.s, this.zoom, this.assetMode ? "" : this.sel);
    el.scrollTop = y;
    el.scrollLeft = x;
    this.updateCursor(follow);
  }
  details() {
    const el = this.$("inspector"),
      y = el.scrollTop;
    el.innerHTML = inspector(this.s, this.sel, this.assetMode);
    el.scrollTop = y;
  }
  paint() {
    this.cursor = clamp(this.cursor, 0, this.s.durationTicks - 1);
    const lib = this.$("library"),
      y = lib.scrollTop;
    lib.innerHTML = library(this.s, this.sel);
    lib.scrollTop = y;
    for (const b of lib.querySelectorAll<HTMLElement>(".drag")) b.draggable = true;
    this.$<HTMLInputElement>("bpm").value = String(this.s.tempo[0].bpm);
    this.$("summary").textContent =
      this.s.name + "　 /　 " + this.s.durationTicks / BAR + " bars　 /　 4·4";
    this.$("meters").innerHTML = mixer(this.session);
    this.details();
    this.drawRoll(true);
    this.$("dirty").textContent = this.dirty ? "● Unsaved" : "";
    const warn = warnings(this.s);
    this.status(
      warn.length
        ? "△ " + warn[0] + "　/　自動伸縮なし"
        : "4/4 · 固定 BPM　｜　ドラッグで移動、右端で長さ変更　｜　ローカル保存は消去・容量制限あり。Export でバックアップ",
    );
    this.previewFrame();
  }
  previewFrame() {
    const g = new Runner(this.s, () => {}, true, this.cursor);
    this.host.render(g);
  }
  mark() {
    this.dirty = true;
    this.$("dirty").textContent = "● Unsaved";
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(
      () => void persist(this.session, "@auto").catch(this.host.notify),
      700,
    );
  }
  pause() {
    this.playing = false;
    this.currentScore = undefined;
    this.host.pause();
    this.silence();
  }
  silence() {
    this.serial++;
    this.solo?.stop();
    this.solo?.disconnect();
    this.solo = undefined;
    this.bank?.dispose();
    this.bank = undefined;
  }
  stop() {
    clearTimeout(this.saveTimer);
    if (this.dirty) void persist(this.session, "@auto").catch(this.host.notify);
    this.silence();
    window.removeEventListener("keydown", this.key);
    document.querySelector("main")!.append(this.host.screen);
    this.root.remove();
  }
  restore() {
    this.pause();
    this.testing = false;
    this.root.hidden = false;
    this.$("monitor").append(this.host.screen);
    this.paint();
  }
  seek(t: number) {
    this.pause();
    this.cursor = clamp(Math.round(t), 0, this.s.durationTicks - 1);
    this.updateCursor(true);
    this.previewFrame();
  }
  tick(g: Runner, score?: Score) {
    this.currentScore = score;
    this.cursor = Math.floor(g.tick);
    const start = clamp(this.num("from") - 1, 0, this.s.durationTicks / BAR - 1) * BAR;
    const end = clamp((this.num("until") - 1) * BAR, start + BAR, this.s.durationTicks);
    const looping = this.$<HTMLInputElement>("looping").checked;
    if (looping && this.cursor >= end - 1) {
      this.cursor = start;
      this.play(false);
      return;
    }
    if (g.result) {
      this.seek(0);
      return;
    }
    this.updateCursor(true);
    if (!this.$("meters").hidden)
      for (const m of this.$("meters").querySelectorAll("meter"))
        m.value = score?.mixer.peak(m.parentElement!.dataset.strip!) ?? 0;
  }
  play(test: boolean) {
    this.pause();
    this.cursor = Math.min(Math.floor(this.cursor), this.s.durationTicks - 1);
    this.playing = true;
    this.testing = test;
    if (test) {
      this.root.hidden = true;
      document.querySelector("main")!.append(this.host.screen);
    }
    this.host.play(this.session, this.cursor, test);
  }
  reset(s: Session) {
    this.pause();
    clearTimeout(this.saveTimer);
    this.history = new History(s);
    this.cursor = 0;
    this.dirty = false;
    this.assetMode = false;
    this.sel = s.stage.events[0].id;
    this.$<HTMLInputElement>("looping").checked = false;
    this.$("timeline").scrollLeft = this.$("timeline").scrollTop = 0;
    this.paint();
  }
  change(edit: (s: Stage, session: Session) => void) {
    this.pause();
    try {
      this.history.change((v) => edit(v.stage, v));
      this.mark();
    } catch (e) {
      this.host.notify(e);
    }
    this.paint();
  }
  property(el: HTMLInputElement) {
    const k = el.dataset.prop ?? "bpm",
      scope = el.dataset.scope;
    const v =
      el.type === "checkbox"
        ? el.checked
        : el.type === "number"
          ? el.value === ""
            ? null
            : +el.value
          : ["notes", "forms"].includes(k)
            ? el.value.split(",").map(Number)
            : el.value;
    this.change((s, session) => {
      if (el.id === "bpm") {
        s.tempo[0].bpm = Number(v);
        return;
      }
      if (scope === "project") {
        if (k === "bars") {
          const end = Number(v) * BAR;
          s.durationTicks = end;
          s.events = s.events.filter((e) => e.tick < end);
          for (const e of s.events) {
            if (e.kind === "clip") e.length = Math.min(end - e.tick, e.length);
            if (e.kind === "boss") e.deadline = Math.min(end, e.deadline);
          }
          s.transitions = s.transitions.filter(
            (t) => s.events.some((e) => e.id === t.to) && s.events.some((e) => e.id === t.from),
          );
        } else Reflect.set(s, k, v);
        return;
      }
      if (scope === "rules") {
        Reflect.set(s.rules, k, v);
        return;
      }
      const cue = s.events.find((e) => e.id === this.sel);
      const obj =
        scope === "asset"
          ? s.assets.find((a) => a.id === this.sel)
          : scope === "track" && cue?.kind === "clip"
            ? s.tracks.find((t) => t.id === cue.track)
            : cue;
      if (!obj) return;
      if (k === "id") {
        const prev = obj.id;
        for (const e of s.events)
          if (e.kind === "clip") {
            if (e.asset === prev && scope === "asset") e.asset = String(v);
            if (e.track === prev && scope === "track") e.track = String(v);
          }
        if (scope === "cue")
          for (const t of s.transitions) {
            if (t.to === prev) t.to = String(v);
            if (t.from === prev) t.from = String(v);
          }
        if (scope !== "track") this.sel = String(v);
        else if (Object.hasOwn(session.mix, prev) && /^[a-zA-Z0-9][\w-]*$/.test(String(v))) {
          session.mix[String(v)] = session.mix[prev];
          delete session.mix[prev];
        }
      }
      if (scope === "track" && (k === "gain" || k === "send")) session.mix[obj.id][k] = Number(v);
      Reflect.set(obj, k, v);
    });
  }
  xTick(x: number) {
    const roll = this.$("timeline");
    const t = ((x - roll.getBoundingClientRect().left + roll.scrollLeft - labelWidth) / this.zoom) * BAR;
    return clamp(Math.round(t / this.snap) * this.snap, 0, this.s.durationTicks - this.snap);
  }
  drag(ev: PointerEvent) {
    if (ev.button !== 0 || !(ev.target instanceof Element)) return;
    const node = ev.target.closest<HTMLElement>("[data-id]");
    if (!node) {
      if (ev.target.closest(".roll") && !ev.target.closest("b")) this.seek(this.xTick(ev.clientX));
      return;
    }
    ev.preventDefault();
    this.pause();
    const trim = ev.target.tagName === "U";
    this.sel = node.dataset.id!;
    this.assetMode = false;
    const e = this.s.events.find((e) => e.id === this.sel)!;
    const x = ev.clientX,
      left = parseFloat(node.style.left),
      width = node.offsetWidth;
    node.setPointerCapture(ev.pointerId);
    const delta = (v: PointerEvent) =>
      Math.round((((v.clientX - x) / this.zoom) * BAR) / this.snap) * this.snap;
    node.onpointermove = (v) => {
      if (trim) node.style.width = Math.max(7, width + (delta(v) / BAR) * this.zoom) + "px";
      else node.style.left = left + (delta(v) / BAR) * this.zoom + "px";
    };
    node.onpointercancel = () => this.drawRoll();
    node.onpointerup = (v) => {
      const d = delta(v);
      const track = document.elementFromPoint(v.clientX, v.clientY)?.closest<HTMLElement>(".music")
        ?.dataset.lane;
      if (!d && (!track || e.kind !== "clip" || track === e.track)) {
        this.cursor = e.tick;
        this.details();
        this.drawRoll();
        this.previewFrame();
        return;
      }
      this.change((s) => {
        const item = s.events.find((f) => f.id === e.id)!;
        if (trim && item.kind === "clip")
          item.length = clamp(item.length + d, this.snap, s.durationTicks - item.tick);
        else {
          item.tick = clamp(
            item.tick + d,
            0,
            s.durationTicks - (item.kind === "clip" ? item.length : 1),
          );
          if (track && item.kind === "clip") item.track = track;
        }
        this.cursor = item.tick;
      });
    };
  }
  place(id: string, track?: string) {
    this.change((s) => {
      const a = s.assets.find((a) => a.id === id);
      if (!a) throw Error("素材なし");
      const lane = track || s.events.find((e) => e.kind === "clip" && e.asset === id);
      const t =
        typeof lane === "string"
          ? lane
          : lane?.kind === "clip"
            ? lane.track
            : (s.tracks[0]?.id ?? addTrack(s, id));
      const clip = makeClip(a, t, this.cursor, s);
      this.assetMode = false;
      this.sel = clip.id;
      s.events.push(clip);
    });
  }
  async listen(id: string) {
    this.silence();
    const count = this.serial;
    const c = this.host.audio();
    await c.resume();
    if (this.serial !== count) return;
    const a = this.s.assets.find((a) => a.id === id)!;
    this.bank = new Bank(c, this.session.files);
    const b = await this.bank.load(a);
    if (this.serial !== count) return;
    const src = c.createBufferSource();
    this.solo = src;
    const vol = c.createGain();
    vol.gain.value = 0.65 * a.gain;
    src.buffer = b;
    src.connect(vol).connect(c.destination);
    src.onended = () => {
      vol.disconnect();
      if (this.solo === src) this.silence();
    };
    src.start();
  }
  async import(files: File[], pkg: boolean) {
    const current = this.session;
    if (pkg) {
      const data = await unpack(files[0]);
      if (this.session === current) {
        if (this.dirty) await persist(this.session, "@auto");
        this.reset(data);
      }
      return;
    }
    const replace = this.replacement;
    if (
      files.length > 32 ||
      (replace && files.length !== 1) ||
      files.reduce((n, f) => n + f.size, 0) > 216 * 1024 ** 2
    )
      throw Error("最大32本 / 216 MiB、差し替えは1本");
    this.status("Decoding WAV…");
    const t = this.cursor,
      assets: Asset[] = [];
    for (const f of files) assets.push(await readWav(f, this.s.tempo[0].bpm, this.host.audio()));
    if (current !== this.session) throw Error("編集中にデータが変更されました。再度取り込んでください");
    this.change((s, session) => {
      for (const [i, a] of assets.entries()) {
        if (replace) {
          const old = s.assets.find((b) => b.id === replace)!;
          session.files.delete(old.path);
          a.id = old.id;
          a.kind = old.kind;
          a.root = old.root;
          s.assets = s.assets.filter((b) => b.id !== replace);
        } else {
          const id = addTrack(s, files[i].name.replace(/\.wav$/i, ""));
          s.events.push(makeClip(a, id, t, s));
        }
        session.files.set(a.path, files[i]);
        s.assets.push(a);
        this.sel = a.id;
        this.assetMode = true;
      }
    });
  }
  async action(code: string) {
    const [op, arg, param] = code.split(":");
    if (op === "home") this.host.home();
    if (op === "new" || op === "area" || op === "sample") {
      if (this.dirty) await persist(this.session, "@auto");
      this.reset(op === "area" ? fresh(this.host.original) : sample(this.host.original, op === "new"));
    }
    if (op === "undo" || op === "redo") {
      this.pause();
      this.history.undo(op === "redo");
      this.mark();
      this.paint();
    }
    if (op === "play" || op === "test") this.play(op === "test");
    if (op === "pause") this.pause();
    if (op === "stop") this.seek(0);
    if (op === "mix") {
      const m = this.$("meters");
      m.hidden = !m.hidden;
    }
    if (op === "listen") await this.listen(arg);
    if (op === "asset") {
      this.sel = arg;
      this.assetMode = true;
      this.details();
    }
    if (op === "place") this.place(arg);
    if (op === "wav" || op === "replace") {
      this.replacement = arg || "";
      this.$("wav").click();
    }
    if (op === "import") this.$("package").click();
    if (op === "add") {
      this.change((s) => {
        const type = param
          ? arg === "Rail"
            ? "camera"
            : arg === "Scene"
              ? "visual"
              : "spawn"
          : (arg as Exclude<Kind, "clip">);
        const e = createCue(s, type, this.cursor);
        if (e.kind === "spawn" && arg === "Enemy") {
          e.family = e.role = param as Family;
        }
        if (e.kind === "spawn" && arg === "Formation") Reflect.set(e, "path", param);
        if (e.kind === "visual" && param) Reflect.set(e, "scene", param);
        if (e.kind === "camera" && param) {
          e.roll = param === "Bank" ? 14 : 0;
          e.y += param === "Climb" ? 12 : 0;
          e.z -= 24;
        }
        s.events.push(e);
        this.sel = e.id;
        this.assetMode = false;
      });
    }
    if (op === "remove" || op === "duplicate") {
      if (this.assetMode) {
        if (op === "remove")
          this.change((s, session) => {
            if (lane(s, "clip").some((e) => e.asset === this.sel))
              throw Error("先に使用中のクリップを削除してください");
            const a = s.assets.find((a) => a.id === this.sel);
            if (a) {
              session.files.delete(a.path);
              s.assets = s.assets.filter((b) => b !== a);
            }
          });
        return;
      }
      this.change((s) => {
        const item = s.events.find((e) => e.id === this.sel);
        if (!item) return;
        if (op === "remove") {
          s.events = s.events.filter((e) => e !== item);
          s.transitions = s.transitions.filter((t) => t.from !== item.id && t.to !== item.id);
        } else {
          const d = structuredClone(item);
          d.id = uid(d.kind);
          d.tick += d.kind === "clip" ? d.length : this.snap;
          if (d.kind === "boss") d.deadline = Math.min(s.durationTicks, d.deadline + this.snap);
          s.events.push(d);
          this.sel = d.id;
        }
      });
    }
    if (op === "save") {
      const save = copy(this.session);
      await persist(save, "project:" + this.s.name);
      if (JSON.stringify(save.stage) === JSON.stringify(this.s)) {
        this.dirty = false;
        this.$("dirty").textContent = "Saved";
      }
      this.status("保存済み　/　" + save.stage.name + "　　消去に備え Export でバックアップ");
    }
    if (op === "load") {
      const keys = (await saved()) as string[];
      this.$("inspector").innerHTML =
        "<h3>Local projects</h3>" +
        keys
          .map((k, i) => btn("open:" + i, esc(k === "@auto" ? "Autosave" : k.slice(8)), "wide"))
          .join("") +
        btn("close", "Back");
      this.keys = keys;
    }
    if (op === "close") this.details();
    if (op === "open") {
      const v = (await saved(this.keys[+arg])) as Session;
      if (this.dirty && this.keys[+arg] !== "@auto") await persist(this.session, "@auto");
      this.reset({ ...v, stage: compile(v.stage) });
    }
    if (op === "export") {
      const v = copy(this.session);
      this.status("Packing stage & audio…");
      download(await pack(v), v.stage.name);
      this.status("Exported　/　" + v.stage.name + ".syncstage");
    }
  }
  keys: string[] = [];
}
