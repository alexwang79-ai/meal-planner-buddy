import { NextResponse } from 'next/server';
import { readUploadedFile } from '@/lib/uploads';

export async function GET(
  _request: Request,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  const file = readUploadedFile(filename);
  if (!file) {
    return new NextResponse('Not found', { status: 404 });
  }
  return new NextResponse(new Uint8Array(file.buffer), {
    headers: {
      'Content-Type': file.mimeType,
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
