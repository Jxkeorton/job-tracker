export const MAX_EDGE = 1600;
export const TARGET_BYTES = 500 * 1024;
const QUALITY_STEPS = [0.85, 0.75, 0.65, 0.55, 0.45];

/** Scales (w, h) down so the longer side is at most `max`; never scales up. */
export function fitWithin(width: number, height: number, max = MAX_EDGE) {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/**
 * Re-encodes a photo as JPEG with the longer side at most MAX_EDGE, lowering the quality
 * until it is about TARGET_BYTES. EXIF rotation is applied, so the result is upright
 * (the re-encode drops EXIF, including GPS, as a side effect).
 */
export async function compressImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not process the photo on this device');
    ctx.drawImage(bitmap, 0, 0, width, height);
    let blob: Blob | null = null;
    for (const quality of QUALITY_STEPS) {
      blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', quality),
      );
      if (blob && blob.size <= TARGET_BYTES) break;
    }
    if (!blob) throw new Error('Could not process the photo on this device');
    return blob;
  } finally {
    bitmap.close();
  }
}
