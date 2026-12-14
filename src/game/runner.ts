import { Vector3, type Quaternion } from "three";
import { Space, type Flight } from "./space";
import { Route, type Gate } from "./route";
import { spawn } from "../content/project";
import { lane, type Stage, type Family, type Of } from "../content/schema";
import { active, grid, STEP, PPQ, Transport, clamp, random } from "../core/time";
import { Aim, ASPECT, available, lockLimit, MAX_LOCKS, type Target, type Point } from "../input/aim";

type Wave = Of<"spawn">;
export type Actor = Target & {
  wave: Wave;
  world: Vector3;
  path: Flight;
  size: number;
  i: number;
  family: Family;
  born: number;
  hit: number;
  shot: boolean;
  bolt?: Vector3;
  beam?: number;
  phase?: Of<"boss">;
  gate?: Gate;
};
export type Sound =
  | "lock"
  | "release"
  | "destroy"
  | "hurt"
  | "drive"
  | "formation"
  | "form"
  | "victory"
  | "phase"
  | "open"
  | "heal";
export type Response = (kind: Sound, actors: Actor[], value: number) => void;
export type Suspension = {
  time: number;
  until: number;
  lens: number;
  inverse: Quaternion;
  shattered: boolean;
};
export type Burst = {
  p: Point;
  impact?: Vector3;
  fan: number;
  time: number;
  kind: "ray" | "spark" | "ring" | "hurt";
};
const step = 1 / 120;
export class Runner {
  space: Space;
  clock: Transport;
  route: Route;
  playTick = 0;
  gate?: Gate;
  holding = false;
  get gateLocks() {
    if (!this.gate || this.gate.ready) return 0;
    const core = this.actors.find((a) => a.gate === this.gate);
    return core ? this.aim.count(core.id) : 0;
  }
  get railTick() {
    return this.holding && this.gate ? this.gate.section.tick - 1 : this.tick;
  }
  tick = 0;
  time = 0;
  frames = 0;
  cursor = 0;
  rng: () => number;
  actors: Actor[] = [];
  // The sampler publishes the exact note slots during the release callback.
  // A muted rehearsal can also run with the transport alone.
  onsets: number[] = [];
  frozen = new Map<Actor, Suspension>();
  fx: Burst[] = [];
  lives: number;
  immune = 0;
  score = 0;
  sync = 0;
  form = 0;
  charge = 0;
  driveUntil = 0;
  spawned = 0;
  kills = 0;
  combo = 0;
  maxCombo = 0;
  maxLocks = 0;
  volleys = 0;
  damages = 0;
  result: "" | "clear" | "lost" | "timeout" = "";
  victory = false;
  victoryTick = Infinity;
  aim: Aim;
  ship = { x: 0, y: -0.69 };
  section;
  visual;
  camera;
  chords;
  bosses: Of<"boss">[];
  phase?: Of<"boss">;
  cleared = new Set<string>();
  groups = new Map<string, number>();
  queue: { tick: number; run: () => void }[] = [];
  constructor(
    public stage: Stage,
    public respond: Response = () => {},
    public preview = false,
    start = 0,
  ) {
    this.rng = random(stage.seed);
    this.section = lane(stage, "section");
    this.route = new Route(this.section, stage.durationTicks, start, preview);
    this.playTick = start;
    this.visual = lane(stage, "visual");
    this.camera = lane(stage, "camera");
    this.space = new Space(this.camera);
    this.space.update(start, this.ship);
    this.chords = lane(stage, "harmony");
    this.bosses = lane(stage, "boss");
    this.lives = stage.rules.lives;
    this.clock = new Transport(stage.tempo[0].bpm);
    this.aim = new Aim(
      () => this.actors,
      (ids) => this.fire(ids),
      (id, n) => {
        this.maxLocks = Math.max(n, this.maxLocks);
        this.respond("lock", [this.actors.find((a) => a.id === id)!], n);
      },
    );
    this.aim.advance(start);
    for (const e of stage.events) {
      if (e.kind === "spawn")
        for (let i = 0; i < e.count; i++)
          this.queue.push({
            tick: e.tick + e.interval * i,
            run: () => {
              if (!this.victory) this.add(e, i);
            },
          });
      if (e.kind === "gameplay")
        this.queue.push({
          tick: e.tick,
          run: () => {
            if (e.action === "heal") {
              this.lives = Math.min(stage.rules.lives, this.lives + e.amount);
              this.respond("heal", [], e.amount);
            }
            if (e.action === "charge") this.charge = clamp(this.charge + e.amount, 0, 100);
          },
        });
    }
    this.queue.sort((a, b) => a.tick - b.tick);
    this.frames = Math.floor(this.clock.seconds(start) / step);
    this.time = this.frames * step;
    this.tick = start;
    // A seek restores still-travelling formations with full HP. Old attacks do not follow the player.
    if (start > 0)
      for (const wave of lane(stage, "spawn")) {
        for (let i = 0; i < wave.count; i++) {
          const born = wave.tick + wave.interval * i;
          if (born < start && start - born < wave.duration) {
            const a = this.add(wave, i);
            a.shot = start - born >= wave.duration * 0.55;
          }
        }
      }
    while (this.queue[this.cursor]?.tick < start) this.cursor++;
    for (const boss of this.bosses)
      if (boss.deadline <= start || this.bosses.some((b) => b.tick <= start && b.tick > boss.tick))
        this.cleared.add(boss.id);
    this.events();
  }
  get song() {
    return active(this.section, this.tick);
  }
  get sky() {
    return active(this.visual, this.tick);
  }
  get driving() {
    return this.driveUntil > this.time;
  }
  add(wave: Wave, i: number, phase?: Of<"boss">) {
    const family =
      wave.path === "Mixed" ? (["Pulse", "Shard", "Echo", "Orbit"] as const)[i % 4] : wave.family;
    const a: Actor = {
      id: wave.id + "-" + i,
      world: new Vector3(),
      path: this.space.path(wave.tick + i * wave.interval, wave.duration),
      size: family === "Shard" ? 2.02 : family === "Prism" ? 2.35 : 2.16,
      wave,
      i,
      family,
      x: 0,
      y: 0,
      depth: wave.z,
      radius: 0.055,
      valid: wave.target,
      born: wave.tick + i * wave.interval,
      hp: wave.hp,
      hit: -1,
      shot: false,
      phase,
    };
    this.move(a);
    this.actors.push(a);
    this.spawned++;
    return a;
  }
  get threats() {
    return this.actors.filter((a) => a.hp > 0 && (a.bolt || a.beam !== undefined));
  }
  move(a: Actor) {
    const w = a.wave,
      age = (this.tick - a.born) / w.duration;
    if (a.gate) {
      const progress = clamp((this.railTick - a.gate.start) / (16 * PPQ));
      a.depth = 20 + 38 * (1 - progress) ** 3;
      a.radius = clamp(5.6 / a.depth, 0.13, 0.25);
      a.x = 0;
      a.y = 0.08;
      a.valid = !a.gate.ready;
      return;
    }
    if (a.phase) {
      const p = a.phase;
      const theta = (a.i / p.parts) * 2 * Math.PI + this.time * (p.phase === 2 ? -0.61 : 0.37);
      const radius = p.phase === 1 ? 1 : 0.6;
      a.size = p.parts === 1 ? 3.5 : 1.84;
      const center = this.space.center;
      a.world.set(
        center.x + (p.parts === 1 ? Math.sin(theta) * 3.5 : Math.cos(theta) * 15 * radius),
        center.y + 1.5 + (p.parts === 1 ? 0 : Math.sin(theta) * 10.5 * radius),
        center.z - 31 + Math.sin(theta) * 6 * radius,
      );
      this.space.project(a);
      a.valid = (this.tick - a.born) % p.period < p.period * p.open || p.deadline - this.tick < 4 * PPQ;
      return;
    }
    if (a.bolt) {
      this.space.at(this.ship, 5, a.world).lerp(a.bolt, 1 - age);
      this.space.project(a);
      return;
    }
    const f = w.count > 1 ? (a.i / (w.count - 1)) * 2 - 1 : 0,
      side = a.i % 2 ? 1 : -1,
      t = age * Math.PI * 2,
      angle = (2 * Math.PI * a.i) / w.count + t * 0.36;
    let x = f,
      y = 0,
      z = 0;
    switch (w.path) {
      case "Return":
        // The rightmost key arrives first. Leave the return stroke nearly
        // straight, then fan the two ends away from the player.
        x = -f;
        y = (0.065 + 0.24 * age * age) * (1 - 2 * f * f);
        z = 4 * (1 - f * f);
        break;
      case "Crescent": {
        const sweep = f * 1.33;
        x = Math.sin(sweep) * 0.96;
        y = (Math.cos(sweep) - 0.61) * 1.24 + f * 0.16 * Math.sin(t);
        z = 7 * Math.cos(sweep);
        break;
      }
      case "Relay": {
        // Two short strokes separated by a diagonal move to the other tier.
        const tier = f < 0 ? -1 : 1;
        x = f * 0.81 + tier * 0.13;
        y = (0.33 + 0.12 * Math.sin(t)) * tier - 0.23 * (f * 2 - tier);
        z = 5 * tier;
        break;
      }
      case "Wave":
        y = 0.35 * Math.sin(5 * f + t);
        break;
      case "Helix":
        x = Math.cos(angle) * (0.46 + 0.48 * age);
        y = Math.sin(angle) * 0.73;
        z = f * 6;
        break;
      case "Cross":
        x = f * Math.cos(t * 0.5);
        y = f * 0.55 * side + 0.3 * Math.cos(t);
        break;
      case "Ring":
        x = 0.72 * Math.cos(angle);
        y = 0.93 * Math.sin(angle);
        break;
      case "Trail":
        x = Math.sin(t - f);
        y = 0.48 * Math.cos(t - f * 2);
        break;
      case "Fork":
        x = f * 0.45 + side * age * 0.52;
        y = f * 0.55;
        break;
      case "Surge":
        z = 9 * Math.sin(f * 3 + t);
        y = 0.38 * Math.sin(f * 3 + t);
        break;
      case "Mirror":
        x = side * (0.22 + 0.65 * Math.sin(t * 0.5));
        y = 0.81 * f;
        break;
      case "Answer":
        x = f;
        y = side * 0.52 * Math.cos(t);
        break;
      case "Mixed":
        y = 0.46 * Math.sin(4 * f + t);
        z = f * 8;
        break;
      case "Escort":
        x = Math.cos(angle) * 1.14;
        y = Math.sin(angle) * 0.88;
        break;
    }
    if (a.family === "Shard") x += 0.16 * Math.sin(2 * t + f);
    if (a.family === "Orbit") y += 0.18 * Math.cos(t + f);
    if (a.family === "Echo") y += 0.12 * Math.sin(2 * t - f * 2);
    if (a.family === "Anomaly") x += 0.06 * Math.sin(3 * t + a.i);
    if (a.family === "Prism") x += side * 0.17 * Math.sin(t * 0.5);
    this.space.fly(a, x, y, z, age, f);
  }
  attack(a: Actor, attack: Wave["attack"]) {
    if (attack === "none") return;
    const bolt = attack === "bolt";
    const life = clamp(4 / this.stage.difficulty, 2, 6) * PPQ;
    const b: Actor = {
      ...a,
      id: a.id + "@" + this.frames,
      wave: { ...a.wave, duration: life },
      hp: 1,
      phase: undefined,
      shot: true,
      born: this.tick,
      valid: bolt,
      bolt: bolt ? a.world.clone() : undefined,
      size: 0.85,
      world: a.world.clone(),
      beam: bolt ? undefined : this.aim.pos.x,
      hit: -1,
    };
    this.actors.push(b);
  }
  updateSync(delta: number) {
    this.sync = clamp(this.sync + delta, 0, 100);
    const [a, b] = this.stage.rules.forms,
      prev = this.form;
    this.form =
      this.sync >= b || (prev === 2 && this.sync >= b - 8)
        ? 2
        : this.sync >= a || (prev > 0 && this.sync >= a - 8)
          ? 1
          : 0;
    if (this.form > prev) this.respond("form", [], this.form);
  }
  hurt() {
    if (this.immune > this.time || this.driving || this.preview) return;
    this.immune = this.time + this.stage.rules.invincible;
    this.damages++;
    this.lives--;
    this.combo = 0;
    this.updateSync(-24);
    this.respond("hurt", [], 0);
    this.effect(this.ship, "hurt");
    if (this.lives <= 0) this.result = "lost";
  }
  effect(p: Point & { depth?: number }, kind: Burst["kind"], fan = 0) {
    const impact = kind === "ray" ? this.space.at(p, p.depth ?? 20, new Vector3()) : undefined;
    this.fx.push({ impact, p: { x: p.x, y: p.y }, kind, time: this.time, fan });
  }
  fire(ids: string[]) {
    const hit: Actor[] = [];
    const counts = new Map<Actor, number>();
    for (const id of ids) {
      const a = this.actors.find((a) => a.id === id && available(a));
      if (!a) continue;
      const n = counts.get(a) ?? 0;
      if (n >= lockLimit(a)) continue;
      counts.set(a, n + 1);
      hit.push(a);
      if (hit.length === MAX_LOCKS) break;
    }
    if (!hit.length || this.result) return;
    this.volleys++;
    this.onsets = [];
    this.respond("release", hit, hit.length);
    const fallback = grid(this.playTick + this.clock.ticks(0.008));
    for (const [i, a] of hit.entries()) {
      if (a.hp <= 0) continue;
      const total = counts.get(a)!;
      const rank = hit.slice(0, i).filter((t) => t === a).length;
      this.effect(a, "ray", (rank - (total - 1) / 2) / Math.sqrt(total));
      if (!a.gate) {
        // Repeated hits crack one shell. Only the last reserved note can
        // break it. Clamp extra hits in sparse Studio scores to the last note.
        const at = this.onsets[i] ?? this.onsets.at(-1) ?? fallback + i * STEP;
        const existing = this.frozen.get(a);
        if (existing) existing.until = at;
        else
          this.frozen.set(a, {
            time: this.time,
            until: at,
            lens: this.space.k,
            inverse: this.space.inverse.clone(),
            shattered: false,
          });
      }
      this.damage(a, 1, hit.length);
    }
    this.updateSync(hit.length * 0.52 + Math.max(0, hit.length - 2) * 0.6);
  }
  damage(a: Actor, power: number, count: number) {
    if (a.hp <= 0) return;
    if (a.gate) {
      const gate = a.gate;
      if (power !== 1 || gate.ready) return;
      gate.hits++;
      a.hp = gate.remaining;
      gate.lastHit = a.hit = this.time;
      this.effect(a, "spark");
      if (gate.ready) {
        gate.opened = this.playTick;
        a.valid = false;
        this.score += 800;
        this.effect(a, "ring");
        this.respond("open", [a], gate.hits);
      }
      return;
    }
    a.hp -= power;
    a.hit = this.time;
    if (!this.frozen.has(a)) this.effect(a, "spark");
    if (a.hp > 0) return;
    a.valid = false;
    this.respond("destroy", [a], count);
    if (a.bolt || a.beam !== undefined) {
      this.score += 50;
      return;
    }
    this.kills++;
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.score += Math.round(
      1e-8 + a.wave.score * (1 + 0.12 * (count - 1) + Math.min(50, this.combo) * this.stage.rules.combo),
    );
    if (!this.driving) this.charge = Math.min(100, this.charge + 3);
    const n = (this.groups.get(a.wave.id) ?? 0) + 1;
    this.groups.set(a.wave.id, n);
    if (a.phase && n >= a.phase.required && !this.cleared.has(a.phase.id)) {
      this.cleared.add(a.phase.id);
      for (const b of this.actors)
        if (b.phase === a.phase) {
          b.hp = 0;
          b.valid = false;
        }
      this.effect({ x: 0, y: 0 }, "ring");
      this.phase = undefined;
      this.victory = this.cleared.size === this.bosses.length;
      if (this.victory) this.victoryTick = this.playTick;
      this.respond(this.victory ? "victory" : "phase", [a], a.phase.phase);
      if (this.victory)
        for (const b of this.actors) {
          b.hp = 0;
          b.valid = false;
        }
    }
    if (n === a.wave.count) {
      this.score += 500;
      this.updateSync(3);
      this.respond("formation", [a], n);
    }
  }
  drive() {
    if (this.charge < 100 || this.driving || this.result) return false;
    this.charge = 0;
    this.driveUntil = this.time + this.stage.rules.drive;
    this.respond("drive", [], 0);
    this.effect(this.ship, "ring");
    for (const a of this.actors)
      if (!a.gate && (a.valid || a.beam !== undefined)) this.damage(a, a.phase ? 2 : 9, 1);
    this.aim.cancel();
    return true;
  }
  nextAttack = 0;
  events() {
    const span = this.route.span(this.playTick);
    if (this.gate && span.exit !== this.gate) this.gate = undefined;
    if (!this.gate && span.exit && this.tick >= span.exit.start) {
      const gate = (this.gate = span.exit);
      const wave = {
        ...spawn(gate.start, "Prism"),
        id: "@" + gate.section.id,
        hp: gate.remaining,
        count: 1,
        attack: "none" as const,
        duration: 16 * PPQ,
      };
      const a = this.add(wave, 0);
      this.spawned--;
      a.gate = gate;
      this.move(a);
    }
    if (span.hold) return;
    if (!this.victory && this.bosses.length) {
      const p = this.bosses.find((b) => !this.cleared.has(b.id));
      if (p && this.tick >= p.tick) {
        if (this.tick >= p.deadline) {
          if (this.preview) {
            this.cleared.add(p.id);
            this.phase = undefined;
          } else this.result = "timeout";
          return;
        }
        if (!this.phase) {
          this.phase = p;
          this.nextAttack = this.tick + p.period;
          const wave = {
            ...spawn(this.tick, "Guardian"),
            id: p.id,
            count: p.parts,
            hp: p.hp,
            duration: p.deadline - this.tick,
            attack: "none" as const,
            score: 1400,
          };
          for (let i = 0; i < p.parts; i++) this.add(wave, i, p);
        }
        if (this.tick >= this.nextAttack) {
          const alive = this.actors.filter((a) => a.phase === p && a.hp > 0 && !this.frozen.has(a));
          if (alive.length) this.attack(alive[Math.floor(this.rng() * alive.length)], p.attack);
          this.nextAttack += p.period;
        }
      }
    }
    while (this.queue[this.cursor]?.tick <= this.tick) this.queue[this.cursor++].run();
  }
  advance(tick: number) {
    const target = Math.floor(this.clock.seconds(tick) / step + 1e-7);
    while (this.frames < target && !this.result) {
      this.time = ++this.frames * step;
      this.playTick = this.clock.ticks(this.time);
      this.route.plan(this.playTick);
      if (this.playTick >= this.route.failedAt) {
        this.result = "lost";
        break;
      }
      if (this.playTick >= this.route.end) {
        this.tick = this.stage.durationTicks;
        this.result = "clear";
        break;
      }
      this.tick = this.route.chart(this.playTick);
      const hold = this.route.span(this.playTick).hold;
      if (hold && !this.holding) {
        // The reprise is for the gate only. No repeated heals, score or projectiles.
        this.actors = this.actors.filter((a) => a.gate);
        this.frozen.clear();
      }
      this.holding = hold;
      this.ship.x += (this.aim.pos.x * 0.28 - this.ship.x) * 0.09;
      this.ship.y += (-0.69 + this.aim.pos.y * 0.12 - this.ship.y) * 0.09;
      this.space.update(this.railTick, this.ship);
      // Damage, rewards and removal from play are immediate. This clock
      // survives phrase interruption, audio voice stealing and pause/resume.
      for (const [a, ice] of this.frozen) {
        if (this.playTick < ice.until) {
          this.space.at(a, a.depth, a.world);
          continue;
        }
        if (!ice.shattered) {
          this.effect(a, "spark");
          ice.shattered = true;
        }
        if (a.hp > 0 || this.playTick - ice.until >= 0.75 * PPQ) this.frozen.delete(a);
      }
      this.events();
      for (const a of this.actors) {
        if (a.hp <= 0 || this.frozen.has(a)) continue;
        if (a.gate) {
          if (a.gate === this.gate) this.move(a);
          else a.hp = 0;
          continue;
        }
        const age = (this.tick - a.born) / a.wave.duration;
        if (age >= 1) {
          if (a.bolt || (a.beam !== undefined && Math.abs(this.aim.pos.x - a.beam) < 0.23)) this.hurt();
          else if (a.beam === undefined) {
            this.combo = Math.floor(this.combo * 0.7);
            this.updateSync(-1.2);
          }
          a.hp = 0;
          a.valid = false;
          continue;
        }
        if (a.beam !== undefined) continue;
        this.move(a);
        if (!a.shot && age >= 0.55 && a.i === Math.floor(a.wave.count / 2)) {
          a.shot = true;
          this.attack(a, a.wave.attack);
        }
        if (this.driving && a.valid && !a.phase) this.damage(a, 5, 1);
      }
      this.actors = this.actors.filter((a) => a.hp > 0);
      this.aim.advance(this.playTick);
      if (this.fx.length) this.fx = this.fx.filter((f) => this.time - f.time < 0.52);
    }
    if (!this.result && tick >= this.route.end) this.result = "clear";
    if (this.result) this.frozen.clear();
    // Resolve a sixteenth falling between simulation steps, even on a quick release.
    if (!this.result) this.aim.advance(tick);
  }
}
export const screenDistance = (a: Point, b: Point) => Math.hypot((a.x - b.x) * ASPECT, a.y - b.y);
