/**
 * Resolve extensionless relative imports to `.ts` for plain `node`.
 *
 * `lib/media/*` and `lib/media-paths.ts` import each other as `./detect` and
 * `../media-paths` — fine for Next and Vitest, which both try extensions, but
 * Node's ESM resolver demands a real path. A one-day migration script should not
 * re-implement the derivative pipeline just to avoid that, so it runs under
 * `node --experimental-strip-types` with this resolver registered:
 *
 *   node --experimental-strip-types --import ./scripts/ts-register.mjs scripts/migrate-media.ts
 */

import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const EXTENSIONS = [".ts", ".tsx", "/index.ts"];

export async function resolve(specifier, context, next) {
  const relative = specifier.startsWith("./") || specifier.startsWith("../");
  const hasExtension = /\.[cm]?[jt]sx?$/i.test(specifier);

  if (relative && !hasExtension && context.parentURL) {
    for (const extension of EXTENSIONS) {
      const candidate = new URL(specifier + extension, context.parentURL);
      if (existsSync(fileURLToPath(candidate))) {
        return next(specifier + extension, context);
      }
    }
  }

  return next(specifier, context);
}
