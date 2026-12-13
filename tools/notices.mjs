import { cpSync, copyFileSync } from "node:fs";
cpSync("node_modules/codec-parser", "dist/licenses/codec-parser-source", { recursive: true });
copyFileSync("CREDITS.md", "dist/CREDITS.md");
copyFileSync("docs/qa/m1/flight.mp4", "dist/flight.mp4");
copyFileSync("docs/qa/m1/reel.mp4", "dist/reel.mp4");
copyFileSync("docs/qa/m1/crossings.mp4", "dist/crossings.mp4");
copyFileSync("docs/qa/m1/locks.mp4", "dist/locks.mp4");
copyFileSync("docs/qa/m1/gate-lock.mp4", "dist/gate-lock.mp4");
cpSync("docs/qa/m1/listen", "dist/listen", { recursive: true });
