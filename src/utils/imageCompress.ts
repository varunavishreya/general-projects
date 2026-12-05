export interface CompressedUploadImage {
  dataUrl: string;
  mimeType: string;
  sizeBytes: number;
}

const MAX_UPLOAD_BYTES = 3.6 * 1024 * 1024; // Comfortably below Vercel's 4.5 MB serverless body cap

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
    img.src = src;
  });
}

function estimateBase64Bytes(dataUrl: string): number {
  const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  return Math.floor((base64.length * 3) / 4);
}

/**
 * Resizes and JPEG-compresses uploaded photos in the browser before posting
 * to /api/inspect-photo so smartphone camera photos fit safely within Vercel's
 * 4.5 MB serverless payload limit and upload quickly on rural connections.
 */
export async function compressImageForUpload(
  file: File,
  maxDimension = 1280,
  quality = 0.82
): Promise<CompressedUploadImage> {
  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(rawDataUrl);

  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;
  if (!width || !height) {
    return {
      dataUrl: rawDataUrl,
      mimeType: file.type || 'image/jpeg',
      sizeBytes: file.size,
    };
  }

  const scale = Math.min(1, maxDimension / Math.max(width, height));
  const targetWidth = Math.max(1, Math.round(width * scale));
  const targetHeight = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      dataUrl: rawDataUrl,
      mimeType: file.type || 'image/jpeg',
      sizeBytes: file.size,
    };
  }

  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  let compressedUrl = canvas.toDataURL('image/jpeg', quality);
  let byteCount = estimateBase64Bytes(compressedUrl);

  if (byteCount > MAX_UPLOAD_BYTES) {
    compressedUrl = canvas.toDataURL('image/jpeg', 0.65);
    byteCount = estimateBase64Bytes(compressedUrl);
  }

  if (byteCount > MAX_UPLOAD_BYTES) {
    throw new Error('Image is still too large after compression. Please pick a smaller photo.');
  }

  return {
    dataUrl: compressedUrl,
    mimeType: 'image/jpeg',
    sizeBytes: byteCount,
  };
}
