// Child process of the engine pool: keeps one Vitest instance per project root warm and runs one job at a time.
import { EngineUnavailableError, runInEngine } from "./engine.js";
import type { EngineJob, EngineReply } from "./pool.js";

const send = (reply: EngineReply) => process.send?.(reply);

process.on("message", async (job: EngineJob) => {
  try {
    send({ id: job.id, tests: await runInEngine(job.root, job.file, job.vector, job.timeoutMs) });
  } catch (err) {
    send({ id: job.id, error: err instanceof Error ? err.message : String(err), unavailable: err instanceof EngineUnavailableError });
  }
});

// The parent closing the IPC channel means it is done (or gone): exit without waiting for Vite servers to close.
process.on("disconnect", () => process.exit(0));
