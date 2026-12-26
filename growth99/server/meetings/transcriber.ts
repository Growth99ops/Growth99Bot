// One local speech-to-text process shared by every meeting on this server: free, no key, and no audio leaves the machine.
import type { ChildProcess } from "node:child_process";
import type { HeardWord } from "../../../server/meetings/speech.ts";

interface Job {
  id: number;
  audio: string;
  tries: number;
  done(words: HeardWord[]): void;
  failed(error: Error): void;
}

export interface TranscriberDeps {
  spawn(): ChildProcess;
  log(line: string): void;
  /** With more utterances than this waiting, the quicker model takes them until the queue is short again. */
  quickAbove?: number;
  /** The model leaves memory after this long with nothing to transcribe. */
  idleMs?: number;
}

const MAX_TRIES = 2;

export function createTranscriber(deps: TranscriberDeps) {
  const quickAbove = deps.quickAbove ?? 6;
  const idleMs = deps.idleMs ?? 10 * 60_000;
  let worker: ChildProcess | null = null;
  let running: Job | null = null;
  let idle: NodeJS.Timeout | undefined;
  let next = 0;
  const waiting: Job[] = [];

  function stopped(from: ChildProcess, why: string): void {
    if (worker !== from) return;
    worker = null;
    const job = running;
    running = null;
    if (job) {
      deps.log(`[growth99] meeting transcription stopped (${why})${job.tries < MAX_TRIES ? "; starting it again" : ""}`);
      if (job.tries < MAX_TRIES) waiting.unshift(job);
      else job.failed(new Error("Transcription on this server stopped unexpectedly."));
    }
    pump();
  }

  function answered(line: string): void {
    let answer: { id?: number; words?: HeardWord[]; error?: string };
    try {
      answer = JSON.parse(line);
    } catch {
      return deps.log(`[growth99] meeting transcription said: ${line.slice(0, 200)}`);
    }
    if (!running || answer.id !== running.id) return;
    const job = running;
    running = null;
    if (Array.isArray(answer.words)) job.done(answer.words);
    else job.failed(new Error(`Transcription on this server failed: ${answer.error ?? "no answer"}`));
    pump();
  }

  function start(): ChildProcess {
    const child = deps.spawn();
    let pending = "";
    child.stdout?.setEncoding("utf8");
    child.stdout?.on("data", (data: string) => {
      pending += data;
      for (let i = pending.indexOf("\n"); i >= 0; i = pending.indexOf("\n")) {
        const line = pending.slice(0, i);
        pending = pending.slice(i + 1);
        if (line.trim()) answered(line);
      }
    });
    child.stdin?.on("error", () => {});
    child.on("error", (error) => stopped(child, error.message));
    child.on("exit", (code, signal) => stopped(child, signal ?? `exit ${code}`));
    return child;
  }

  function pump(): void {
    clearTimeout(idle);
    if (running) return;
    const job = waiting.shift();
    if (!job) {
      idle = setTimeout(() => { const child = worker; worker = null; child?.kill(); }, idleMs);
      idle.unref();
      return;
    }
    running = job;
    job.tries += 1;
    worker ??= start();
    worker.stdin?.write(`${JSON.stringify({ id: job.id, b64: job.audio, fast: waiting.length > quickAbove })}\n`);
  }

  return {
    transcribe: (audio: Buffer): Promise<HeardWord[]> => new Promise((done, failed) => {
      waiting.push({ id: ++next, audio: audio.toString("base64"), tries: 0, done, failed });
      pump();
    }),
    close(): void {
      clearTimeout(idle);
      const child = worker;
      worker = null;
      child?.kill();
    },
  };
}

export type Transcriber = ReturnType<typeof createTranscriber>;
