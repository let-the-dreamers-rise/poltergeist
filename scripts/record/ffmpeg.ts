// Encodes a stream of JPEG frames into a VP8 webm with the ffmpeg build that Playwright installs for its own video recording.
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

const BINARY: Partial<Record<NodeJS.Platform, string>> = { win32: "ffmpeg-win64.exe", darwin: "ffmpeg-mac", linux: "ffmpeg-linux" };

/** Where Playwright keeps its downloads, following its own lookup order. */
export function playwrightCache(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): string {
  if (env.PLAYWRIGHT_BROWSERS_PATH && env.PLAYWRIGHT_BROWSERS_PATH !== "0") return env.PLAYWRIGHT_BROWSERS_PATH;
  if (platform === "win32") return path.join(env.LOCALAPPDATA ?? path.join(homedir(), "AppData", "Local"), "ms-playwright");
  if (platform === "darwin") return path.join(homedir(), "Library", "Caches", "ms-playwright");
  return path.join(env.XDG_CACHE_HOME ?? path.join(homedir(), ".cache"), "ms-playwright");
}

/** The newest `ffmpeg-<revision>` directory name, or undefined. */
export function newestFfmpegDir(names: string[]): string | undefined {
  const revision = (n: string) => Number(/^ffmpeg-(\d+)$/.exec(n)?.[1] ?? -1);
  return names.filter((n) => revision(n) >= 0).sort((a, b) => revision(b) - revision(a))[0];
}

export function findFfmpeg(): string {
  const cache = playwrightCache();
  const name = BINARY[process.platform];
  const dir = existsSync(cache) ? newestFfmpegDir(readdirSync(cache)) : undefined;
  const exe = dir && name ? path.join(cache, dir, name) : undefined;
  if (!exe || !existsSync(exe)) throw new Error(`Playwright's ffmpeg was not found under ${cache}. Install it with: npx playwright install ffmpeg`);
  return exe;
}

/** ffmpeg arguments: JPEG frames on stdin at `fps`, VP8 out at a capped bitrate so clips stay small. */
export const encoderArgs = (fps: number, kbps: number, out: string): string[] => [
  "-loglevel", "error", "-y",
  "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(fps), "-i", "pipe:0",
  "-c:v", "vp8", "-b:v", `${kbps}k`, "-maxrate", `${kbps}k`, "-bufsize", `${kbps * 2}k`,
  "-crf", "10", "-qmin", "0", "-qmax", "45", "-deadline", "good", "-cpu-used", "4", "-auto-alt-ref", "0",
  "-pix_fmt", "yuv420p", "-r", String(fps), out,
];

export interface Encoder { write(jpeg: Buffer): Promise<void>; finish(): Promise<void> }

export function startEncoder(ffmpeg: string, fps: number, kbps: number, out: string): Encoder {
  const child: ChildProcess = spawn(ffmpeg, encoderArgs(fps, kbps, out), { stdio: ["pipe", "ignore", "pipe"], windowsHide: true });
  let stderr = "";
  child.stderr!.on("data", (c: Buffer) => { stderr += c.toString(); });
  const done = new Promise<void>((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with code ${code} while writing ${out}: ${stderr.trim()}`))));
  });
  done.catch(() => undefined);   // surfaced by finish(); avoids an unhandled rejection while frames are still being written
  const stdin = child.stdin!;
  return {
    write: (jpeg) => new Promise((resolve, reject) => { stdin.write(jpeg, (err) => (err ? reject(err) : resolve())); }),
    finish: () => { stdin.end(); return done; },
  };
}
