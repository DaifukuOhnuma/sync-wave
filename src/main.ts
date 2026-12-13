import { project, spawn } from "./content/project";
import { compile } from "./content/schema";
import { Runner } from "./game/runner";
import { Devices } from "./input/devices";
import { BAR } from "./core/time";
import { View } from "./render/view";
const root = document.querySelector("main")!;
root.innerHTML = `<style>canvas{position:absolute;inset:0;margin:auto;width:min(100vw,177.777dvh);aspect-ratio:16/9;touch-action:none}#hud{pointer-events:none}button{position:relative;padding:1rem}</style><canvas></canvas><canvas id="hud"></canvas><button>Start</button><button>Drive</button>`;
const canvas = root.querySelector("canvas")!,
  buttons = root.querySelectorAll("button");
const view = new View(canvas, root.querySelector("#hud")!);
import { Score, withMusic } from "./audio/score";
let score: Score;
const stage = withMusic(project("CP2", 176), await (await fetch("./session.json")).json());
for (let i = 0; i < 5; i++) stage.events.push(spawn(i * BAR * 2));
const sound = new AudioContext();
let game = new Runner(compile(stage)),
  live = false,
  last = 0;
function toggle() {
  if (live) {
    controls.cancel();
    score.stop();
    live = false;
    buttons[0].textContent = "Resume";
    return;
  }
  if (game.result) game = new Runner(compile(stage));
  sound.resume().then(async () => {
    score = new Score(sound, game);
    game.respond = score.respond;
    await score.start(game.tick);
    Object.assign(window, { score });
    live = true;
    buttons[0].textContent = "Pause";
  });
}
const controls = new Devices(
  canvas,
  () => (live ? game.aim : undefined),
  toggle,
  () => game.drive(),
  (k) => {
    if (k === "ok") toggle();
  },
  alert,
);
buttons[0].onclick = toggle;
buttons[1].onclick = () => game.drive();
window.onresize = () => view.resize();
Object.assign(window, { read: () => game });
function frame(now: number) {
  controls.poll((now - last) / 1000);
  last = now;
  if (live) {
    game.advance(score.visual());
    view.draw(game);
    if (game.result) {
      score.stop();
      live = false;
      buttons[0].textContent = game.result + " Retry";
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
