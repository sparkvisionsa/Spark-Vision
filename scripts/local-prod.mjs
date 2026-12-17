/**
 * Runs the frontend locally exactly as the server does: a production build
 * (`next build`) served by `next start`. Pages are precompiled and prefetched,
 * so navigation is instant — use it when using/testing the app rather than
 * editing the UI (for UI work, `npm run dev` gives hot reload).
 *
 * The build is skipped when nothing it depends on changed since the last one,
 * so restarting is immediate. Flags:
 *   --rebuild      force a new build
 *   --check        keep the TypeScript check during the build (slower; the
 *                  deployment build always runs it)
 *   PORT=3001      serve on another port (default 3000)
 */
import { spawn } from "node:child_process";
import { readdir, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { createRequire } from "node:module";
import net from "node:net";

const require = createRequire(import.meta.url);
const root = process.cwd();
const distDir = resolve(root, ".next-production");
const args = new Set(process.argv.slice(2));
const port = Number(process.env.PORT) || 3000;

const INPUTS = ["src", "public", "next.config.ts", "package-lock.json", "tailwind.config.ts", "postcss.config.mjs", ".env", ".env.production", ".env.local"];

async function newestMtime(path) {
  let info;
  try { info = await stat(path); } catch { return 0; }
  if (!info.isDirectory()) return info.mtimeMs;
  let newest = info.mtimeMs;
  for (const entry of await readdir(path, { withFileTypes: true })) {
    newest = Math.max(newest, await newestMtime(join(path, entry.name)));
  }
  return newest;
}

async function buildIsCurrent() {
  let built;
  try { built = (await stat(join(distDir, "BUILD_ID"))).mtimeMs; } catch { return false; }
  for (const input of INPUTS) {
    if ((await newestMtime(resolve(root, input))) > built) return false;
  }
  return true;
}

function portInUse(p) {
  return new Promise((done) => {
    const socket = net.createConnection({ port: p, host: "127.0.0.1" }, () => { socket.destroy(); done(true); });
    socket.once("error", () => done(false));
  });
}

function run(nextArgs, extraEnv = {}) {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [require.resolve("next/dist/bin/next"), ...nextArgs], {
      stdio: "inherit",
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", ...extraEnv },
    });
    for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => child.kill(signal));
    child.on("exit", (code) => (code === 0 ? done() : fail(new Error(`next ${nextArgs[0]} exited with ${code}`))));
  });
}

async function main() {
  if (await portInUse(port)) {
    console.error(`[frontend] port ${port} is busy (a dev server?). Stop it or run with PORT=3001.`);
    process.exit(1);
  }

  if (args.has("--rebuild") || !(await buildIsCurrent())) {
    const startedAt = Date.now();
    console.log(`[frontend] production build${args.has("--check") ? " (with type check)" : ""}…`);
    await run(["build"], {
      NODE_ENV: "production",
      ...(args.has("--check") ? {} : { SV_BUILD_SKIP_TYPECHECK: "1" }),
    });
    console.log(`[frontend] build ready in ${Math.round((Date.now() - startedAt) / 1000)}s`);
  } else {
    console.log("[frontend] build is up to date — starting directly (use --rebuild to force).");
  }

  console.log(`[frontend] serving the production build on http://localhost:${port}`);
  await run(["start", "-p", String(port)], { NODE_ENV: "production" });
}

main().catch((error) => {
  console.error(`[frontend] ${error.message}`);
  process.exit(1);
});
