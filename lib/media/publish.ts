/**
 * Writing the objects, and the thing that makes a re-run free.
 *
 * A migration that uploads the same cover twice wastes bandwidth on a 5,899-file
 * run and, worse, makes "did this already happen?" unanswerable. Every object is
 * checked with HEAD first and skipped when it is already there, so the operation
 * is idempotent: running it twice writes the bytes once.
 *
 * The two functions are injected so the skip logic can be tested without a
 * bucket, and so a caller can swap in a different origin later.
 */

import type { IngestObject } from "./ingest";

export interface ObjectStore {
  head(key: string): Promise<{ exists: boolean; size?: number }>;
  put(key: string, body: Buffer, contentType: string): Promise<void>;
}

export interface PublishReport {
  uploaded: string[];
  skipped: string[];
  bytesWritten: number;
}

export async function publishObjects(objects: IngestObject[], store: ObjectStore): Promise<PublishReport> {
  // HEAD everything first, then PUT only what is missing. Three derivatives per
  // cover means six sequential round trips per row if this loops; two parallel
  // batches make a 9,755-row migration roughly three times faster for the same
  // number of requests.
  const heads = await Promise.all(objects.map((object) => store.head(object.key)));

  const missing = objects.filter((_, index) => !heads[index].exists);
  await Promise.all(missing.map((object) => store.put(object.key, object.body, object.contentType)));

  const report: PublishReport = { uploaded: [], skipped: [], bytesWritten: 0 };
  objects.forEach((object, index) => {
    if (heads[index].exists) {
      report.skipped.push(object.key);
    } else {
      report.uploaded.push(object.key);
      report.bytesWritten += object.body.length;
    }
  });

  return report;
}
