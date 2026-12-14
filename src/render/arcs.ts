import * as T from "three";
import type { Runner } from "../game/runner";
import { clamp } from "../core/time";

// Reuse a single draw for the curved flight paths. The event is immediate.
// Their afterglow follows the impact in space as the camera passes by.
export class Arcs extends T.InstancedMesh {
  start = new T.Vector3();
  end = new T.Vector3();
  prev = new T.Vector3();
  p = new T.Vector3();
  mid = new T.Vector3();
  dir = new T.Vector3();
  up = new T.Vector3(0, 1, 0);
  obj = new T.Object3D();
  shade = new T.Color();
  constructor() {
    super(
      new T.CylinderGeometry(0.96, 1, 1, 5),
      new T.MeshBasicMaterial({
        blending: T.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        fog: false,
      }),
      768,
    );
    this.frustumCulled = false;
    this.instanceMatrix.setUsage(T.DynamicDrawUsage);
  }
  draw(g: Runner, light: boolean, trails: boolean) {
    this.count = 0;
    const { start, end, prev, p, mid, obj, dir, shade } = this;
    const n = trails ? 16 : 6;
    for (const f of g.fx) {
      if (f.kind !== "ray" || !f.impact || this.count + n > 768) continue;
      const t = clamp((g.time - f.time) / (trails ? 0.43 : 0.18));
      if (t >= 1) continue;
      g.space.at(g.ship, 6, start);
      end.copy(f.impact);
      const dist = end.distanceTo(start);
      if (dist < 0.5) continue;
      g.space.at(
        {
          x: g.ship.x * 0.6 + f.p.x * 0.58 + (f.p.x < 0 ? -0.11 : 0.11) + f.fan * 0.28,
          y: g.ship.y * 0.72 + f.p.y * 0.32 + 0.07 * Math.cos(f.p.x * 17) + f.fan ** 2 * 0.19,
        },
        6 + dist * 0.32,
        mid,
      );
      const first = t ** 2;
      for (let j = 0; j <= n; j++) {
        const u = first + ((1 - first) * j) / n;
        p.copy(start)
          .multiplyScalar((1 - u) ** 2)
          .addScaledVector(mid, 2 * u * (1 - u))
          .addScaledVector(end, u * u);
        if (j) {
          dir.copy(p).sub(prev);
          const len = dir.length();
          obj.quaternion.setFromUnitVectors(this.up, dir.normalize());
          obj.position.copy(prev).lerp(p, 0.5);
          const stroke = (0.023 + u * dist * 0.0028) * (1 - 0.74 * t);
          obj.scale.set(stroke, len + stroke * 0.39, stroke);
          obj.updateMatrix();
          this.setMatrixAt(this.count, obj.matrix);
          shade.set(g.form === 2 ? 0xffcb77 : 0x72faff).multiplyScalar((1 - t) * (light ? 1.1 : 0.65));
          this.setColorAt(this.count++, shade);
        }
        prev.copy(p);
      }
    }
    this.visible = this.count > 0;
    this.instanceMatrix.needsUpdate = true;
    if (this.instanceColor) this.instanceColor.needsUpdate = true;
  }
}
