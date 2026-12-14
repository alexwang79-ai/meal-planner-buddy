import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export function getUploadDir(): string {
  const dir = path.resolve(process.cwd(), process.env.UPLOAD_DIR || './data/uploads');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export async function saveUploadedFile(file: File): Promise<{ filename: string; mimeType: string; base64: string }> {
  const bytes = Buffer.from(await file.arrayBuffer());
  const mimeType = file.type || 'image/jpeg';
  const extMap: Record<string, string> = {
    'image/jpeg': '.jpg',
    'image/jpg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/heic': '.heic',
  };
  const ext = extMap[mimeType.toLowerCase()] || '.jpg';
  const filename = `rcp-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
  const fullPath = path.join(getUploadDir(), filename);
  fs.writeFileSync(fullPath, bytes);
  return {
    filename,
    mimeType,
    base64: bytes.toString('base64'),
  };
}

export function readUploadedFile(filename: string): { buffer: Buffer; mimeType: string } | null {
  const safeName = path.basename(filename);
  if (!safeName || safeName !== filename) return null;
  const fullPath = path.join(getUploadDir(), safeName);
  if (!fs.existsSync(fullPath)) return null;
  const ext = path.extname(safeName).toLowerCase();
  const mimeMap: Record<string, string> = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.heic': 'image/heic',
  };
  return {
    buffer: fs.readFileSync(fullPath),
    mimeType: mimeMap[ext] || 'image/jpeg',
  };
}
