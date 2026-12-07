import { Injectable } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { cloudinaryEnabled, env } from '../../configuration/env';
import { BadRequest } from '../../common/errors';

export const UPLOAD_DIR = join(process.cwd(), 'uploads');
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** Stores images in Cloudinary when configured, otherwise on the API server's disk. */
@Injectable()
export class ImageStorageService {
  async store(file: { buffer: Buffer; mimetype: string }): Promise<string> {
    const ext = EXT[file.mimetype];
    if (!ext) throw BadRequest('UNSUPPORTED_IMAGE', 'Only JPG, PNG or WebP images are allowed');
    if (cloudinaryEnabled) return this.toCloudinary(file);
    await mkdir(UPLOAD_DIR, { recursive: true });
    const name = `${randomUUID()}.${ext}`;
    await writeFile(join(UPLOAD_DIR, name), file.buffer);
    return `/api/uploads/${name}`;
  }

  private async toCloudinary(file: { buffer: Buffer; mimetype: string }) {
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const folder = 'careshelf';
    const signature = createHash('sha1').update(`folder=${folder}&timestamp=${timestamp}${env.CLOUDINARY_API_SECRET}`).digest('hex');
    const form = new FormData();
    form.append('file', `data:${file.mimetype};base64,${file.buffer.toString('base64')}`);
    form.append('api_key', env.CLOUDINARY_API_KEY);
    form.append('timestamp', timestamp);
    form.append('folder', folder);
    form.append('signature', signature);
    const res = await fetch(`https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`, { method: 'POST', body: form });
    const data: any = await res.json();
    if (!res.ok) throw BadRequest('UPLOAD_FAILED', data?.error?.message ?? 'Image upload failed');
    return (data.secure_url as string).replace('/upload/', '/upload/f_auto,q_auto,w_1200/');
  }
}
