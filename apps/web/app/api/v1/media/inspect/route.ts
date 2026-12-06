import { NextRequest } from 'next/server';
import { POST as probePost, GET as probeGet, OPTIONS as probeOptions } from '../../probe/route';

export const runtime = 'nodejs';
export const maxDuration = 15;

export async function OPTIONS() {
  return probeOptions();
}

export async function POST(req: NextRequest) {
  return probePost(req);
}

export async function GET(req: NextRequest) {
  return probeGet(req);
}
