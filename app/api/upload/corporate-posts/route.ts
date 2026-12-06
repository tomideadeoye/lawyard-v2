/**
 * Upload one image and publish it as WebP derivatives on the media origin.
 *
 * The old version of this route trusted `file.type`, capped at 500KB, and wrote
 * the original under a random UUID — no format check, no metadata strip, no
 * derivatives, and a bucket name that made "what is this file?" unanswerable.
 *
 * This version is the ingest pipeline: magic-byte validation, EXIF strip, WebP
 * derivatives under the documented path, content-hash dedupe, and a manifest
 * back to the caller instead of a bare URL. `url` is still returned as the
 * primary variant so existing forms keep working.
 */

import { NextRequest, NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { IngestError, ingestImage, type IngestTarget } from "@/lib/media/ingest";
import { publishObjects, type ObjectStore } from "@/lib/media/publish";
import { headObject, putObject, isConfigured } from "@/lib/media/r2";

export const runtime = "nodejs";

const store: ObjectStore = { head: headObject, put: putObject };

function targetFrom(form: FormData): IngestTarget | string {
  const kind = String(form.get("kind") ?? "").trim();
  const required = (name: string): string | null => {
    const value = form.get(name);
    return typeof value === "string" && value.trim() ? value.trim() : null;
  };

  switch (kind) {
    case "article-cover": {
      const slug = required("slug");
      return slug ? { kind, slug } : "an article slug is required for an article cover";
    }
    case "article-inline": {
      const slug = required("slug");
      return slug ? { kind, slug } : "an article slug is required for an inline image";
    }
    case "ad-creative": {
      const adId = required("adId");
      return adId ? { kind, adId } : "an ad id is required for an ad creative";
    }
    case "profile-avatar": {
      const userId = required("userId");
      return userId ? { kind, userId } : "a user id is required for an avatar";
    }
    case "firm-gallery": {
      const firmId = required("firmId");
      return firmId ? { kind, firmId } : "a firm id is required for a gallery image";
    }
    default:
      return "kind must be one of article-cover, article-inline, ad-creative, profile-avatar, firm-gallery";
  }
}

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  if (!isConfigured()) {
    return NextResponse.json({ error: "Media storage is not configured on this environment" }, { status: 503 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart form data" }, { status: 400 });
  }

  const file = form.get("image");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }

  const target = targetFrom(form);
  if (typeof target === "string") return NextResponse.json({ error: target }, { status: 400 });

  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    const result = await ingestImage({
      bytes,
      declaredType: file.type,
      alt: String(form.get("alt") ?? ""),
      target,
    });

    const report = await publishObjects(result.objects, store);

    // `url` is the largest variant, so existing callers get the best version.
    const primary = result.manifest.variants[0];

    return NextResponse.json({
      success: true,
      url: primary.url,
      manifest: result.manifest,
      uploaded: report.uploaded,
      skipped: report.skipped,
      bytesWritten: report.bytesWritten,
    });
  } catch (error) {
    if (error instanceof IngestError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    }
    console.error("media ingest failed", error);
    return NextResponse.json({ error: "Could not store the image" }, { status: 500 });
  }
}
