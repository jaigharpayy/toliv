import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { buildThumbnail, THUMBNAIL_MAX_PX } from "../src/services/thumbnail.js";

async function photo(id: string, order: number, width: number, height: number) {
  const png = await sharp({
    create: { width, height, channels: 3, background: { r: 200, g: 100, b: 50 } },
  })
    .png()
    .toBuffer();
  return { id, data: `data:image/png;base64,${png.toString("base64")}`, url: null, alt: id, order };
}

describe("buildThumbnail", () => {
  it("shrinks the photo in spot 1 (lowest order), whatever its array position", async () => {
    const thumb = await buildThumbnail([
      await photo("second", 1, 100, 100),
      await photo("cover", 0, 2000, 1000),
    ]);
    expect(thumb).toMatchObject({ id: "cover", alt: "cover", url: null, order: 0 });
    const meta = await sharp(Buffer.from(thumb!.data.split(",")[1]!, "base64")).metadata();
    expect(meta.format).toBe("jpeg");
    expect(meta.width).toBe(THUMBNAIL_MAX_PX);
    expect(meta.height).toBe(THUMBNAIL_MAX_PX / 2);
  });

  it("follows a reorder: moving another photo to spot 1 changes the thumbnail", async () => {
    const a = await photo("a", 0, 50, 50);
    const b = await photo("b", 1, 50, 50);
    expect((await buildThumbnail([a, b]))?.id).toBe("a");
    expect((await buildThumbnail([{ ...a, order: 1 }, { ...b, order: 0 }]))?.id).toBe("b");
  });

  it("returns null without photos or for a file-pointer cover", async () => {
    expect(await buildThumbnail([])).toBeNull();
    expect(
      await buildThumbnail([{ id: "x", data: "", url: "/images/x.jpg", alt: "x", order: 0 }]),
    ).toBeNull();
  });
});
