import { UTApi } from 'uploadthing/server';

const MIME_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

export interface UploadThingStoredFile {
  key: string;
  url: string;
}

function buildFilename(contentType: string, rawName?: string): string {
  const cleaned = rawName?.trim().replace(/[^a-zA-Z0-9._-]/g, '_');
  if (cleaned && /\.[a-zA-Z0-9]{2,5}$/.test(cleaned)) {
    return cleaned;
  }
  const ext = MIME_EXT[contentType.toLowerCase()] ?? 'png';
  return `smarttingo-${crypto.randomUUID().slice(0, 8)}.${ext}`;
}

export async function uploadImageToUploadThing(
  token: string | undefined,
  bytes: Uint8Array,
  contentType: string,
  filename?: string,
): Promise<UploadThingStoredFile> {
  const cleanToken = token?.trim();
  if (!cleanToken) {
    throw new Error('UPLOADTHING_TOKEN secret is not configured.');
  }

  const utapi = new UTApi({
    token: cleanToken,
    fetch: (input, init) => globalThis.fetch(input, init),
  });

  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const utFile = new File([copy], buildFilename(contentType, filename), {
    type: contentType,
  });

  const result = await utapi.uploadFiles(utFile);
  if (result.error || !result.data) {
    const msg = result.error?.message || 'UploadThing upload failed.';
    throw new Error(msg);
  }

  const url = result.data.ufsUrl || result.data.url;
  return {
    key: result.data.key,
    url,
  };
}

export async function deleteFilesFromUploadThing(
  token: string | undefined,
  keys: string[],
): Promise<void> {
  const cleanToken = token?.trim();
  const cleanKeys = keys.map((k) => k.trim()).filter(Boolean);
  if (!cleanToken || cleanKeys.length === 0) return;

  const utapi = new UTApi({
    token: cleanToken,
    fetch: (input, init) => globalThis.fetch(input, init),
  });
  await utapi.deleteFiles(cleanKeys);
}
