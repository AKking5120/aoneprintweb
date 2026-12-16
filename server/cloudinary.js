import { createHash } from 'node:crypto';
import { check } from './workflow-core.js';

export function cloudEnabled() {
  return Boolean(
    process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET &&
      /^[a-z0-9_-]+$/i.test(process.env.CLOUDINARY_CLOUD_NAME || ''),
  );
}

// Only files selected by the owner are sent to Cloudinary.
export async function uploadImage(photo) {
  check(cloudEnabled(), 'Cloudinary is not configured.');
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHash('sha256')
    .update('timestamp=' + timestamp + process.env.CLOUDINARY_API_SECRET)
    .digest('hex');
  const data = new FormData();
  data.set('file', new Blob([Buffer.from(photo.data, 'base64')], { type: photo.mime }), photo.id);
  data.set('timestamp', String(timestamp));
  data.set('signature', signature);
  data.set('api_key', process.env.CLOUDINARY_API_KEY);
  const result = await fetch(
    'https://api.cloudinary.com/v1_1/' + process.env.CLOUDINARY_CLOUD_NAME + '/image/upload',
    {
      method: 'POST',
      body: data,
      signal: AbortSignal.timeout(15000),
      redirect: 'error',
    },
  );
  check(result.ok, 'Cloudinary upload failed. Check your configuration.');
  return (await result.json()).secure_url;
}
