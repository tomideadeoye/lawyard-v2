/**
 * The smallest S3 client that does the job: HEAD and PUT against a Cloudflare R2
 * bucket, signed with AWS Signature V4.
 *
 * Deliberately hand-rolled rather than pulling `@aws-sdk/client-s3` (several MB
 * and a dozen transitive packages for two verbs) or `aws4fetch` (a dependency
 * we would have to keep patched). The algorithm is fixed and well specified, the
 * surface here is two functions, and `scripts/` uses rclone for bulk work, so
 * nothing needs a general-purpose client.
 *
 * R2 specifics that matter: the region string is `auto`, the service is `s3`,
 * and the endpoint is `<account>.r2.cloudflarestorage.com`.
 */

import crypto from "node:crypto";

export interface R2Config {
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}

export interface ObjectHead {
  exists: boolean;
  size?: number;
  contentType?: string;
}

const EMPTY_SHA256 = crypto.createHash("sha256").update("").digest("hex");

function config(): R2Config {
  const endpoint =
    process.env.R2_ENDPOINT ??
    (process.env.R2_ACCOUNT_ID ? `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com` : undefined);
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucket = process.env.R2_BUCKET;

  if (!endpoint || !accessKeyId || !secretAccessKey || !bucket) {
    throw new Error(
      "R2 is not configured: R2_ENDPOINT (or R2_ACCOUNT_ID), R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET are required"
    );
  }
  return { endpoint: endpoint.replace(/\/+$/, ""), accessKeyId, secretAccessKey, bucket };
}

/** RFC3986 encoding, per segment, so slashes stay slashes. */
function encodeKeyPath(key: string): string {
  return key
    .replace(/^\/+/, "")
    .split("/")
    .map((segment) =>
      encodeURIComponent(segment).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)
    )
    .join("/");
}

function hmac(key: crypto.BinaryLike | crypto.KeyObject, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data).digest();
}

function sha256Hex(data: string | Buffer): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

interface SignedRequest {
  url: string;
  headers: Record<string, string>;
}

function sign(method: "GET" | "HEAD" | "PUT", key: string, body: Buffer | null, contentType?: string): SignedRequest {
  const cfg = config();
  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const region = "auto";
  const service = "s3";

  const host = new URL(cfg.endpoint).host;
  const canonicalUri = `/${cfg.bucket}/${encodeKeyPath(key)}`;
  const payloadHash = body ? sha256Hex(body) : EMPTY_SHA256;

  const canonicalHeaders = `host:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = "host;x-amz-content-sha256;x-amz-date";
  const canonicalRequest = [method, canonicalUri, "", canonicalHeaders, signedHeaders, payloadHash].join("\n");

  const scope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256Hex(canonicalRequest)].join("\n");

  const signingKey = hmac(hmac(hmac(hmac(`AWS4${cfg.secretAccessKey}`, dateStamp), region), service), "aws4_request");
  const signature = crypto.createHmac("sha256", signingKey).update(stringToSign).digest("hex");

  const headers: Record<string, string> = {
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
    authorization: `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
  if (contentType) headers["content-type"] = contentType;
  if (body) headers["content-length"] = String(body.length);

  return { url: `${cfg.endpoint}${canonicalUri}`, headers };
}

/**
 * How long a request may take before it is abandoned.
 *
 * A fixed 30 seconds is right for a 200 KB cover and wrong for an 18 MB scanned
 * judgment, which is a real file in this archive: the migration uploaded it at
 * roughly 600 KB/s, so the write needed about 32 seconds and failed on the clock
 * rather than on the network. The budget grows with the body and never shrinks
 * below the old floor.
 */
function transferTimeout(bytes: number): number {
  const floor = 30_000;
  const growth = Math.ceil(bytes / 250_000) * 1_000;
  return Math.min(floor + growth, 10 * 60_000);
}

/** Does an object already sit at this key? Dedupe depends on this being exact. */
export async function headObject(key: string): Promise<ObjectHead> {
  const { url, headers } = sign("HEAD", key, null);
  const res = await fetch(url, { method: "HEAD", headers, signal: AbortSignal.timeout(30_000) });
  if (res.status === 404) return { exists: false };
  if (!res.ok) throw new Error(`R2 HEAD ${key} failed: ${res.status} ${res.statusText}`);
  return {
    exists: true,
    size: Number(res.headers.get("content-length")) || undefined,
    contentType: res.headers.get("content-type") ?? undefined,
  };
}

/** Write an object. Idempotent by content — the caller decides whether to skip. */
export async function putObject(key: string, body: Buffer, contentType: string): Promise<void> {
  const { url, headers } = sign("PUT", key, body, contentType);
  const res = await fetch(url, {
    method: "PUT",
    headers,
    body: new Uint8Array(body),
    signal: AbortSignal.timeout(transferTimeout(body.length)),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`R2 PUT ${key} failed: ${res.status} ${res.statusText}${detail ? ` — ${detail.slice(0, 200)}` : ""}`);
  }
  // Drain the body. An unconsumed response keeps its socket checked out of the
  // pool; a few hundred of those and the next request waits on a connection that
  // will never be released.
  await res.arrayBuffer();
}

/** True when the bucket credentials are present — lets a caller fail early with a clear message. */
export function isConfigured(): boolean {
  return Boolean(
    (process.env.R2_ENDPOINT || process.env.R2_ACCOUNT_ID) &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET
  );
}
