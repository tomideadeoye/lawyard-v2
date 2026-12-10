/**
 * Fetching the old site's files, once, without hammering it.
 *
 * Both bulk migrations (`migrate-media`, `migrate-body`) read from the same host,
 * which resets connections when it is asked for too much: the cover run at 5
 * requests a second logged 962 failures, and every one that was re-checked came
 * back 200. So the two things that matter here are a ceiling on request *starts*
 * and a retry that treats a short body as a failed transfer rather than a
 * corrupt file.
 *
 * The hard timeout is a wall-clock race, not only an abort signal: one stalled
 * connection sat inside `await` for seven minutes with the signal already fired.
 */

export const REMOTE_USER_AGENT = "LawyardMediaMigration/1.0 (+https://lawyard.org; media@lawyard.org)";

const ATTEMPT_TIMEOUT_MS = 45_000;

export interface RemoteSuccess {
  ok: true;
  bytes: Buffer;
  contentType: string | null;
}

export interface RemoteFailure {
  ok: false;
  kind: string;
  detail: string;
}

export type RemoteResult = RemoteSuccess | RemoteFailure;

export const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** A gate that guarantees at most `rate` request starts per second. */
export function createThrottle(rate: number): () => Promise<void> {
  const interval = 1000 / rate;
  let next = 0;
  return async () => {
    const now = Date.now();
    const wait = Math.max(0, next - now);
    next = Math.max(now, next) + interval;
    if (wait > 0) await sleep(wait);
  };
}

async function attempt(url: string, signal: AbortSignal, cap: number): Promise<RemoteResult> {
  const response = await fetch(url, {
    redirect: "follow",
    signal,
    headers: { "user-agent": REMOTE_USER_AGENT, accept: "image/*,*/*;q=0.8" },
  });

  if (!response.ok) {
    return { ok: false, kind: `http-${response.status}`, detail: response.statusText || "no status text" };
  }

  const declared = response.headers.get("content-length");
  if (declared && Number(declared) > cap) {
    return { ok: false, kind: "too-large", detail: `${declared} bytes, cap is ${cap}` };
  }

  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > cap) {
    return { ok: false, kind: "too-large", detail: `${bytes.length} bytes, cap is ${cap}` };
  }

  // A body that ends early is a truncated transfer, not a corrupt source file.
  // Without this the short bytes reach the decoder and surface as "premature end
  // of JPEG image", which reads like the file was always broken and is not retried.
  if (declared && Number(declared) !== bytes.length) {
    return { ok: false, kind: "truncated", detail: `expected ${declared} bytes, received ${bytes.length}` };
  }

  return { ok: true, bytes, contentType: response.headers.get("content-type") };
}

/** Download with a per-request cap, a hard timeout and three attempts. */
export async function downloadRemote(
  url: string,
  options: { gate?: () => Promise<void>; cap: number; attempts?: number; label?: string } = { cap: 10 * 1024 * 1024 }
): Promise<RemoteResult> {
  const { gate, cap } = options;
  const attempts = options.attempts ?? 3;
  const label = options.label ?? url.split("/").pop();
  let last: RemoteResult = { ok: false, kind: "network", detail: "never attempted" };

  for (let attemptNumber = 1; attemptNumber <= attempts; attemptNumber += 1) {
    if (gate) await gate();

    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    try {
      const hardStop = new Promise<RemoteResult>((done) => {
        timer = setTimeout(
          () => done({ ok: false, kind: "timeout", detail: `no complete response in ${ATTEMPT_TIMEOUT_MS}ms` }),
          ATTEMPT_TIMEOUT_MS
        );
        timer.unref?.();
      });

      const result = await Promise.race([attempt(url, controller.signal, cap), hardStop]);
      if (result.ok) return result;

      last = result;
      // A 4xx other than the transient ones is permanent; retrying only annoys the host.
      if (
        result.kind.startsWith("http-") &&
        !["http-429", "http-500", "http-502", "http-503", "http-504"].includes(result.kind)
      ) {
        return last;
      }
      console.error(`      retry ${attemptNumber}/${attempts}  ${result.kind}  ${label}`);
      await sleep(1000 * 3 ** (attemptNumber - 1));
    } catch (error) {
      last = { ok: false, kind: "network", detail: error instanceof Error ? error.message : String(error) };
      console.error(`      retry ${attemptNumber}/${attempts}  ${last.detail}`);
      await sleep(1000 * 3 ** (attemptNumber - 1));
    } finally {
      controller.abort();
      if (timer) clearTimeout(timer);
    }
  }

  return last;
}
