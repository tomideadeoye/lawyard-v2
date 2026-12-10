/**
 * `/product/<slug>` — the old legislation shop.
 *
 * Before the rebuild the site sold statutes through WooCommerce, so every act
 * had two addresses: a WordPress product page and, since the migration, a
 * legislation page. The products are gone; the statutes remain. 167 of the 170
 * product slugs are the same string as the legislation slug, so the redirect is
 * usually a straight translation.
 *
 * The three that do not match (an `ammendment` typo, mostly) still resolve —
 * they fall back to the legislation index rather than a 404, because someone
 * following a five-year-old link to "Court of Appeal (Amendment) Act" wants the
 * statute, and the index is one click from it.
 */

import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const wanted = decodeURIComponent(slug || "").trim().replace(/^\/+|\/+$/g, "");
  if (!wanted) return NextResponse.redirect(new URL("/legislations", request.url), 301);

  const supabase = await createClient();
  const { data } = await supabase.from("legislations").select("slug").eq("slug", wanted).maybeSingle();

  const target = data?.slug ? `/legislations/${encodeURIComponent(data.slug)}` : "/legislations";
  return NextResponse.redirect(new URL(target, request.url), 301);
}
