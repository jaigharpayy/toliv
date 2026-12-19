import sharp from "sharp";

export interface StoredPhoto {
  id: string;
  data: string;
  url: string | null;
  alt: string;
  order: number;
}

const DATA_URL = /^data:image\/(?:png|jpeg|webp);base64,(.+)$/;
export const THUMBNAIL_MAX_PX = 640;

/**
 * Builds the small cover image that public list and search responses carry instead of the
 * full photos. The cover is the photo with the lowest `order` (spot 1). It must be recomputed
 * whenever a property's photos are saved, so reordering or replacing photos updates it too.
 * Returns null when there is no inline cover to shrink.
 */
export async function buildThumbnail(photos: readonly StoredPhoto[]): Promise<StoredPhoto | null> {
  const cover = [...photos].sort((a, b) => a.order - b.order)[0];
  const base64 = cover ? DATA_URL.exec(cover.data)?.[1] : undefined;
  if (!cover || !base64) return null;
  const bytes = await sharp(Buffer.from(base64, "base64"))
    .rotate() // apply EXIF orientation before the metadata is dropped
    .resize(THUMBNAIL_MAX_PX, THUMBNAIL_MAX_PX, { fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 72, mozjpeg: true })
    .toBuffer();
  return {
    id: cover.id,
    data: `data:image/jpeg;base64,${bytes.toString("base64")}`,
    url: null,
    alt: cover.alt,
    order: 0,
  };
}

/** Longest edge of a stored gallery photo. Larger uploads are shrunk on save. */
export const PHOTO_MAX_PX = 1600;
/** Already-small photos within the size limit are kept untouched, so re-saves never re-encode. */
const PHOTO_KEEP_BYTES = 450 * 1024;

/**
 * Shrinks one inline photo to at most PHOTO_MAX_PX on its longest edge as WebP. Photos that are
 * already within both limits, or that are not inline data, are returned unchanged.
 */
export async function optimizePhoto(photo: StoredPhoto): Promise<StoredPhoto> {
  const base64 = DATA_URL.exec(photo.data)?.[1];
  if (!base64) return photo;
  const input = Buffer.from(base64, "base64");
  const meta = await sharp(input).metadata();
  const longest = Math.max(meta.width ?? 0, meta.height ?? 0);
  if (longest <= PHOTO_MAX_PX && input.length <= PHOTO_KEEP_BYTES) return photo;
  const bytes = await sharp(input)
    .rotate()
    .resize(PHOTO_MAX_PX, PHOTO_MAX_PX, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 78 })
    .toBuffer();
  if (bytes.length >= input.length) return photo;
  return { ...photo, data: `data:image/webp;base64,${bytes.toString("base64")}` };
}

export async function optimizePhotos(photos: readonly StoredPhoto[]): Promise<StoredPhoto[]> {
  return Promise.all(photos.map(optimizePhoto));
}

/** Decodes an inline photo for serving as a plain image response. */
export function decodePhoto(data: string): { contentType: string; bytes: Buffer } | null {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(data);
  if (!match) return null;
  return { contentType: match[1]!, bytes: Buffer.from(match[2]!, "base64") };
}
