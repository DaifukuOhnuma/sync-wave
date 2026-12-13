import type { Of } from "../content/schema";
import { BAR } from "../core/time";

export const EXTRA_BARS = 4;
export class Gate {
  hits = 0;
  repeats = 0;
  lastHit = -1;
  opened = -1;
  constructor(public section: Of<"section">) {}
  get remaining() {
    return this.section.gateHits - this.hits;
  }
  get ready() {
    return this.remaining <= 0;
  }
  get start() {
    return this.section.tick - 4 * BAR;
  }
}

// Transport time is monotone. Only score time can repeat, and only in the
// outgoing bar. A decision made on the scheduler's horizon is immutable.
export type Span = { from: number; to: number; shift: number; hold: boolean; exit?: Gate };
export class Route {
  spans: Span[] = [];
  gates: Gate[];
  failedAt = Infinity;
  constructor(
    sections: Of<"section">[],
    public duration: number,
    start: number,
    preview: boolean,
  ) {
    this.gates = preview
      ? []
      : sections.filter((s) => s.gateHits && s.tick > start).map((s) => new Gate(s));
    const exit = this.gates[0];
    this.spans.push({ from: 0, to: exit?.section.tick ?? duration, shift: 0, hold: false, exit });
  }
  plan(through: number, current = through) {
    const span = this.spans.at(-1)!;
    const gate = span.exit;
    if (!gate || this.failedAt < Infinity) return;
    const cut = span.to + span.shift;
    if (gate.ready) {
      const exit = this.gates[this.gates.indexOf(gate) + 1];
      this.spans.push({
        from: span.to,
        to: exit?.section.tick ?? this.duration,
        shift: span.shift,
        hold: false,
        exit,
      });
    } else if (through >= cut) {
      if (gate.repeats >= EXTRA_BARS) {
        if (current >= cut) this.failedAt = cut;
        return;
      }
      gate.repeats++;
      this.spans.push({
        from: span.to - BAR,
        to: span.to,
        shift: span.shift + BAR,
        hold: true,
        exit: gate,
      });
    }
  }
  // The first span carries all earlier holds. Include even a reprise
  // already booked by the scheduler but not yet heard by the renderer.
  arrival(gate: Gate) {
    const first = this.spans.find((s) => s.exit === gate);
    return first ? gate.section.tick + first.shift + gate.repeats * BAR : Infinity;
  }
  span(t: number) {
    for (let i = this.spans.length - 1; i > 0; i--) {
      const s = this.spans[i];
      if (t >= s.from + s.shift) return s;
    }
    return this.spans[0];
  }
  chart(t: number) {
    const s = this.span(t);
    return Math.min(t - s.shift, s.to - 1e-6);
  }
  get end() {
    return this.duration + this.spans.at(-1)!.shift;
  }
}
