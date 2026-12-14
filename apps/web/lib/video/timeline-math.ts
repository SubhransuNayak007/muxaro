import type { TimelineClip, TimelineTrack } from '@/components/video-v2/types';

export const DEFAULT_TIMELINE_TRACKS: TimelineTrack[] = [
  { id: 'V1', label: 'Video 1 (Main)', kind: 'video', muted: false, locked: false, hidden: false },
  { id: 'V2', label: 'Video 2 (Overlay)', kind: 'video', muted: false, locked: false, hidden: false },
  { id: 'A1', label: 'Audio 1 (SFX / Voice)', kind: 'audio', muted: false, locked: false, hidden: false },
];

export function getClipDurationSec(clip: TimelineClip): number {
  const speed = Math.max(0.25, clip.speed || 1);
  return Math.max(0.1, (clip.endSec - clip.startSec) / speed);
}

/**
 * Formats seconds into broadcast SMPTE-style `MM:SS:FF` or `HH:MM:SS:FF` timecode.
 */
export function formatSmpteTimecode(sec: number, fps = 30): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const totalFrames = Math.round(safe * fps);
  const frames = totalFrames % fps;
  const totalSeconds = Math.floor(totalFrames / fps);
  const s = totalSeconds % 60;
  const m = Math.floor(totalSeconds / 60) % 60;
  const h = Math.floor(totalSeconds / 3600);
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}:${pad(frames)}` : `${pad(m)}:${pad(s)}:${pad(frames)}`;
}

/**
 * Normalizes `timelineStartSec` values for legacy sequential clips that didn't explicitly set it.
 */
export function ensureTimelinePlacements(clips: TimelineClip[]): TimelineClip[] {
  const cursors = new Map<string, number>();
  return clips.map((c) => {
    const tId = c.trackId || 'V1';
    if (typeof c.timelineStartSec === 'number' && Number.isFinite(c.timelineStartSec)) {
      const start = Math.max(0, Number(c.timelineStartSec.toFixed(2)));
      cursors.set(tId, Math.max(cursors.get(tId) || 0, start + getClipDurationSec(c)));
      return { ...c, trackId: tId, timelineStartSec: start };
    }
    const cursor = cursors.get(tId) || 0;
    const dur = getClipDurationSec(c);
    cursors.set(tId, Number((cursor + dur).toFixed(2)));
    return { ...c, trackId: tId, timelineStartSec: Number(cursor.toFixed(2)) };
  });
}

export function collectSnapTargets(
  clips: TimelineClip[],
  playheadSec: number,
  excludeClipId?: string
): number[] {
  const pts = new Set<number>([0, Number(playheadSec.toFixed(2))]);
  for (const c of ensureTimelinePlacements(clips)) {
    if (c.id === excludeClipId) continue;
    const tStart = c.timelineStartSec ?? 0;
    pts.add(Number(tStart.toFixed(2)));
    pts.add(Number((tStart + getClipDurationSec(c)).toFixed(2)));
  }
  return Array.from(pts).sort((a, b) => a - b);
}

export function snapTimelineValue(
  candidateSec: number,
  snapTargets: number[],
  thresholdSec = 0.22
): { snappedSec: number; snapGuideSec: number | null } {
  const clamped = Math.max(0, candidateSec);
  let best = clamped;
  let bestDist = thresholdSec;
  let matched: number | null = null;
  for (const target of snapTargets) {
    const d = Math.abs(clamped - target);
    if (d <= bestDist) {
      bestDist = d;
      best = target;
      matched = target;
    }
  }
  return { snappedSec: Number(best.toFixed(2)), snapGuideSec: matched };
}

export function moveClipOnTimeline(
  clips: TimelineClip[],
  clipId: string,
  newTimelineStartSec: number,
  targetTrackId?: string
): TimelineClip[] {
  const placed = ensureTimelinePlacements(clips);
  return placed.map((c) => {
    if (c.id !== clipId) return c;
    return {
      ...c,
      trackId: targetTrackId || c.trackId || 'V1',
      timelineStartSec: Math.max(0, Number(newTimelineStartSec.toFixed(2))),
    };
  });
}

export function trimClipEdgeOnTimeline(
  clips: TimelineClip[],
  clipId: string,
  edge: 'start' | 'end',
  deltaTimelineSec: number,
  sourceMaxSec: number
): TimelineClip[] {
  const placed = ensureTimelinePlacements(clips);
  const MIN_CLIP_DUR = 0.2;
  return placed.map((c) => {
    if (c.id !== clipId) return c;
    const speed = Math.max(0.25, c.speed || 1);
    const tStart = c.timelineStartSec ?? 0;
    const mediaSpan = c.endSec - c.startSec;

    if (edge === 'start') {
      const maxDeltaRight = mediaSpan / speed - MIN_CLIP_DUR;
      const minDeltaLeft = Math.max(-tStart, -c.startSec / speed);
      const clampedDelta = Math.max(minDeltaLeft, Math.min(maxDeltaRight, deltaTimelineSec));
      return {
        ...c,
        timelineStartSec: Number((tStart + clampedDelta).toFixed(2)),
        startSec: Number((c.startSec + clampedDelta * speed).toFixed(2)),
      };
    }

    const maxExtendSec = Math.max(0, sourceMaxSec - c.endSec) / speed;
    const minShrinkSec = -(mediaSpan / speed - MIN_CLIP_DUR);
    const clampedDelta = Math.max(minShrinkSec, Math.min(maxExtendSec, deltaTimelineSec));
    return {
      ...c,
      endSec: Number((c.endSec + clampedDelta * speed).toFixed(2)),
    };
  });
}

export function razorSplitClipAtTime(
  clips: TimelineClip[],
  clipId: string,
  timelineSec: number
): { nextClips: TimelineClip[]; selectedNewId: string | null } {
  const placed = ensureTimelinePlacements(clips);
  let selectedNewId: string | null = null;
  const nextClips: TimelineClip[] = [];

  for (const c of placed) {
    const tStart = c.timelineStartSec ?? 0;
    const speed = Math.max(0.25, c.speed || 1);
    const dur = getClipDurationSec(c);
    const tEnd = tStart + dur;

    if (c.id === clipId && timelineSec > tStart + 0.12 && timelineSec < tEnd - 0.12) {
      const localOffsetTimeline = timelineSec - tStart;
      const splitSourceSec = Number((c.startSec + localOffsetTimeline * speed).toFixed(2));
      const idA = `${c.id}-a-${Date.now()}`;
      const idB = `${c.id}-b-${Date.now()}`;
      nextClips.push({
        ...c,
        id: idA,
        label: `${c.label} A`,
        endSec: splitSourceSec,
      });
      nextClips.push({
        ...c,
        id: idB,
        label: `${c.label} B`,
        timelineStartSec: Number(timelineSec.toFixed(2)),
        startSec: splitSourceSec,
      });
      selectedNewId = idA;
    } else {
      nextClips.push(c);
    }
  }

  return { nextClips, selectedNewId };
}

export function rippleCloseTrackGaps(clips: TimelineClip[], trackId = 'V1'): TimelineClip[] {
  const placed = ensureTimelinePlacements(clips);
  const trackClips = placed
    .filter((c) => (c.trackId || 'V1') === trackId && c.keep)
    .sort((a, b) => (a.timelineStartSec ?? 0) - (b.timelineStartSec ?? 0));

  let cursor = 0;
  const updatedMap = new Map<string, TimelineClip>();
  for (const c of trackClips) {
    updatedMap.set(c.id, { ...c, timelineStartSec: Number(cursor.toFixed(2)) });
    cursor += getClipDurationSec(c);
  }

  return placed
    .filter((c) => (c.trackId || 'V1') !== trackId || c.keep)
    .map((c) => updatedMap.get(c.id) || c);
}

export function computeTimelineDurationSec(clips: TimelineClip[], minFloorSec = 8): number {
  const placed = ensureTimelinePlacements(clips);
  let maxEnd = minFloorSec;
  for (const c of placed) {
    const end = (c.timelineStartSec ?? 0) + getClipDurationSec(c);
    if (end > maxEnd) maxEnd = end;
  }
  return Number(maxEnd.toFixed(2));
}
