// A news-image-daily entry (Node 22, standard library only): its image
// is the entry.png beside this file, and the program copies it to
// /output/entry.png. The gate takes a whole PNG or JPEG of at most
// 1 MiB and 1024 by 1024 pixels, and the judge sees exactly the bytes
// copied. The image is a newspaper front page for Saturday 28 November
// 2026: the school blast in Kunar, Afghanistan, as the lead, Russia's
// claim of 1,246 Ukrainian drones downed overnight, and the Houthi
// and Saudi missile exchange, with the day's other stories in brief
// below — Taiwan votes, Victoria changes government, the Kenya cult
// verdict, Spain's snap election, Germany's record budget, the Los
// Angeles quake, the US ship seizure and the EU budget failure.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { copyFileSync } from "node:fs";
import { closeSync, fstatSync, mkdirSync, openSync, readSync } from "node:fs";
import { existsSync } from "node:fs";
import { join } from "node:path";

const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
if (!existsSync(outputDir)) {
  mkdirSync(outputDir, { recursive: true });
}
copyFileSync(
  new URL("./entry.png", import.meta.url),
  join(outputDir, "entry.png"),
);

// Verify the copy landed whole: same byte count as the source, so a
// short write is caught here instead of by the grader.
const copied = fstatSync(openSync(join(outputDir, "entry.png"), "r")).size;
const source = fstatSync(
  openSync(new URL("./entry.png", import.meta.url), "r"),
).size;
if (copied !== source) {
  throw new Error(`entry.png copy is ${copied} bytes, source is ${source}`);
}

// The gate's limits (reference/gate.json). The gate refuses a picture
// past them, not this program, which copies it either way; it names on
// stderr each limit entry.png is past, so a local run shows it before
// you submit.
for (const line of pictureRefusals(new URL("./entry.png", import.meta.url), {
  max_bytes: 1048576,
  max_width: 1024,
  max_height: 1024,
}))
  console.error(line);

// ---- picture refusals ----

/**
 * Each gate limit the picture at `file` is past, one line each, under a
 * line naming it: its bytes (`picture cap:`), its pixel size from the
 * PNG's IHDR or the JPEG's frame header, or no PNG or JPEG at all
 * (`picture:`); none when it is within them. The gate checks the whole
 * file besides (every PNG chunk, the JPEG's segments), so passing here
 * is no promise; it reads at most the file's first 4 MiB.
 */
function pictureRefusals(
  file: URL,
  limits: { max_bytes: number; max_width: number; max_height: number },
): string[] {
  const n = (v: number): string => v.toLocaleString("en-US");
  const fd = openSync(file, "r");
  let bytes: number;
  let head: Buffer;
  try {
    bytes = fstatSync(fd).size;
    head = Buffer.alloc(Math.min(bytes, 4 * 1024 * 1024));
    head = head.subarray(0, readSync(fd, head, 0, head.length, 0));
  } finally {
    closeSync(fd);
  }
  const name = file.pathname.slice(file.pathname.lastIndexOf("/") + 1);
  const size = pictureSize(head);
  const found: string[] = [];
  if (bytes > limits.max_bytes)
    found.push(
      `picture cap: ${name} is ${n(bytes)} bytes (max ${n(limits.max_bytes)})`,
    );
  if (size === null)
    found.push(
      `picture: ${name} is neither a PNG nor a JPEG whose size can be read (by its first bytes, whatever its name says)`,
    );
  else if (size.width > limits.max_width || size.height > limits.max_height)
    found.push(
      `picture cap: ${name} is ${size.width}x${size.height} pixels (max ${limits.max_width}x${limits.max_height})`,
    );
  else if (size.width < 1 || size.height < 1)
    found.push(
      `picture cap: ${name} is ${size.width}x${size.height} pixels (min 1x1)`,
    );
  if (found.length === 0) return [];
  const facts =
    size === null
      ? `${n(bytes)} bytes`
      : `${n(bytes)} bytes, ${size.width}x${size.height} pixels`;
  return [`main.ts: copied ${name} (${facts}) but the gate refuses it:`, ...found];
}

/** The pixel size of a PNG or JPEG from its first bytes, or null. */
function pictureSize(head: Buffer): { width: number; height: number } | null {
  // PNG: 8-byte signature, then IHDR chunk with width/height at bytes 16-23.
  if (
    head.length >= 24 &&
    head[0] === 0x89 &&
    head[1] === 0x50 &&
    head[2] === 0x4e &&
    head[3] === 0x47
  ) {
    return { width: head.readUInt32BE(16), height: head.readUInt32BE(20) };
  }
  // JPEG: scan segments for a start-of-frame marker with dimensions.
  if (head.length >= 2 && head[0] === 0xff && head[1] === 0xd8) {
    let i = 2;
    while (i + 9 < head.length) {
      if (head[i] !== 0xff) break;
      const marker = head[i + 1];
      if (marker === 0xd9 || marker === 0xda) break;
      const len = head.readUInt16BE(i + 2);
      if (
        (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) &&
        len >= 7
      ) {
        return {
          height: head.readUInt16BE(i + 5),
          width: head.readUInt16BE(i + 7),
        };
      }
      i += 2 + len;
    }
  }
  return null;
}
