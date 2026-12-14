import { NextRequest } from 'next/server';
import { POST as probePost, GET as probeGet, OPTIONS as probeOptions } from '../../probe/route';

export const runtime = 'nodejs';
export const maxDuration = 25;

export async function OPTIONS(req: NextRequest) {
  return probeOptions(req);
}

export async function POST(req: NextRequest) {
  return probePost(req);
}

export async function GET(req: NextRequest) {
  return probeGet(req);
}
