import { cpSync, copyFileSync } from "node:fs";
cpSync("node_modules/codec-parser", "dist/licenses/codec-parser-source", { recursive: true });
copyFileSync("CREDITS.md", "dist/CREDITS.md");
cpSync("docs/qa/m1/listen", "dist/listen", { recursive: true });
