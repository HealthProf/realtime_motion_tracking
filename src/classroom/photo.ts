// Challenge photos: taken or chosen on the device, shrunk, and kept on the device only.

/** Downscales an image file to at most `max` pixels on the long side, as JPEG. */
export async function shrinkPhoto(file: Blob, max = 1280, quality = 0.85): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not read the photo.'))), 'image/jpeg', quality));
}

export function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });
}

export async function imageSize(b: Blob): Promise<{ w: number; h: number }> {
  const bmp = await createImageBitmap(b);
  const out = { w: bmp.width, h: bmp.height };
  bmp.close();
  return out;
}
