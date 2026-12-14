import { type Aim, Buttons, controls, point, stick, type Device } from "./aim";
export class Devices {
  buttons = new Buttons();
  active = -1;
  pad?: Gamepad;
  device: Device =
    typeof matchMedia === "function" && matchMedia("(pointer:coarse)").matches ? "touch" : "mouse";
  constructor(
    public canvas: HTMLCanvasElement,
    public aim: () => Aim | undefined,
    public pause: () => void,
    public drive: () => void,
    public menu: (cmd: string) => void,
    public notice: (s: string) => void,
    public syncInput: () => void,
  ) {
    const pointer = (e: PointerEvent, action: "aim" | "begin" | "end" | "cancel") => {
      const a = this.aim();
      if (!a) return;
      const key = "p" + e.pointerId,
        device = e.pointerType === "touch" ? "touch" : "mouse";
      if (action === "cancel") {
        if (key === a.owner) this.cancel();
        return;
      }
      if (e.button === 2 && action === "begin") {
        this.drive();
        return;
      }
      if ((action !== "aim" && e.button !== 0) || (a.owner && key !== a.owner)) return;
      if (action === "begin") {
        if (device === "touch" && !e.isPrimary) return;
        if (canvas.hasPointerCapture(e.pointerId) === false && e.isTrusted)
          canvas.setPointerCapture(e.pointerId);
      } else if (device === "touch" && a.owner !== key) return;
      if (action === "end" && a.owner !== key) return;
      if (action === "aim" && device === "mouse" && a.owner && !(e.buttons & 1)) {
        this.cancel();
        return;
      }
      this.device = device;
      // Account for time since the last rendered frame before starting or
      // releasing a dwell. Coalesced coordinates alone never advance the clock.
      if (a.owner || action === "begin") this.syncInput();
      const rect = canvas.getBoundingClientRect();
      const move = (v: PointerEvent, op: typeof action) =>
        a.act(
          op,
          device,
          key,
          point(v.clientX, v.clientY, rect, device === "touch" ? controls.offset : 0, controls[device]),
        );
      if (action === "aim") for (const v of e.getCoalescedEvents?.() ?? []) move(v, action);
      move(e, action);
    };
    // A touch ending over a newly displayed pause sheet must not click Retry.
    canvas.addEventListener(
      "touchend",
      (e) => {
        if (e.cancelable) e.preventDefault();
      },
      { passive: false },
    );
    canvas.onpointerdown = (e) => pointer(e, "begin");
    canvas.onpointermove = (e) => pointer(e, "aim");
    canvas.onpointerup = (e) => pointer(e, "end");
    canvas.onlostpointercapture = canvas.onpointercancel = (e) => pointer(e, "cancel");
    canvas.oncontextmenu = (e) => e.preventDefault();
    window.addEventListener("keydown", (e) => {
      if (e.repeat || !this.aim()) return;
      if (e.code === "Escape") {
        e.preventDefault();
        this.pause();
      }
      if (e.code === "Space") {
        e.preventDefault();
        this.drive();
      }
    });
    window.addEventListener("gamepaddisconnected", () => {
      if (this.device === "pad") this.device = "mouse";
      this.cancel();
      this.active = -1;
    });
    const leave = () => {
      const live = this.aim();
      this.cancel();
      if (live) this.pause();
    };
    window.addEventListener("blur", leave);
    window.addEventListener("orientationchange", leave);
    screen.orientation?.addEventListener("change", leave);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) leave();
    });
  }
  cancel() {
    this.aim()?.cancel();
    this.buttons.reset();
  }
  feedback(ms: number) {
    if (!controls.vibrate) return;
    if (this.device === "pad")
      this.pad?.vibrationActuator
        ?.playEffect?.("dual-rumble", { duration: ms * 2, strongMagnitude: 0.23, weakMagnitude: 0.39 })
        .catch(() => {});
    else if (this.device === "touch") navigator.vibrate?.(ms);
  }
  poll(dt: number) {
    let list: (Gamepad | null)[] = [];
    try {
      list = Array.from(navigator.getGamepads?.() ?? []);
    } catch {
      if (this.pad) this.cancel();
      this.pad = undefined;
      return;
    }
    const pad = list.find((p) => p?.mapping === "standard");
    const next = pad?.index ?? (list.some(Boolean) ? -2 : -1);
    if (next !== this.active) {
      this.cancel();
      this.active = next;
      if (next === -2) this.notice("非標準パッド • マウスを使用してください");
      if (!pad && this.device === "pad") this.device = "mouse";
    }
    if (!pad) return;
    this.pad = pad;
    const keys = this.buttons.poll(
      pad.buttons.map((b, i) => (i === 7 ? b.value : Math.max(b.value, b.pressed ? 0.6 : 0))),
    );
    if (!this.buttons.armed) return;
    const a = this.aim();
    if (keys.length) this.device = "pad";
    if (!a) {
      for (const cmd of keys) this.menu(cmd);
      return;
    }
    if (keys.includes("pause")) {
      this.pause();
      return;
    }
    if (keys.includes("drive")) this.drive();
    if (keys.includes("down")) a.act("begin", "pad", "pad");
    const p = stick(a.pos, pad.axes[0] || 0, pad.axes[1] || 0, dt);
    if (p !== a.pos && (!a.owner || a.owner === "pad")) {
      this.device = "pad";
      a.act("aim", "pad", "pad", p);
    }
    if (keys.includes("up")) a.act("end", "pad", "pad");
  }
}
