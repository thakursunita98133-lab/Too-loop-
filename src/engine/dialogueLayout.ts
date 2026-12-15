/**
 * Pure dialogue wrapping and pagination helpers ensuring long cartoon dialogues
 * are never truncated or left incomplete on screen during playback or video export.
 */

export interface DialoguePage {
  lines: string[];
  pageIndex: number;
  totalPages: number;
}

/**
 * Splits wrapped lines into balanced pages of at most `maxLinesPerPage` lines,
 * then picks the active page proportionally by character weight across scene `progress` (0..1)
 * so every word of long dialogue stays on screen for an appropriate reading duration.
 */
export function selectDialoguePage(
  allLines: string[],
  maxLinesPerPage: number,
  progress: number
): DialoguePage {
  const safeMax = Math.max(1, Math.floor(maxLinesPerPage));
  if (allLines.length === 0) {
    return { lines: [], pageIndex: 0, totalPages: 1 };
  }

  if (allLines.length <= safeMax) {
    return { lines: allLines, pageIndex: 0, totalPages: 1 };
  }

  const pages: string[][] = [];
  for (let i = 0; i < allLines.length; i += safeMax) {
    pages.push(allLines.slice(i, i + safeMax));
  }

  const weights = pages.map((page) =>
    Math.max(1, page.reduce((sum, line) => sum + line.trim().length, 0))
  );
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);

  const clampedProgress = Math.max(0, Math.min(0.999999, Number.isFinite(progress) ? progress : 0));
  const targetWeight = clampedProgress * totalWeight;

  let cumulative = 0;
  for (let idx = 0; idx < pages.length; idx += 1) {
    cumulative += weights[idx];
    if (targetWeight < cumulative || idx === pages.length - 1) {
      return {
        lines: pages[idx],
        pageIndex: idx,
        totalPages: pages.length,
      };
    }
  }

  return {
    lines: pages[pages.length - 1],
    pageIndex: pages.length - 1,
    totalPages: pages.length,
  };
}

/**
 * Estimates a safe minimum scene duration (seconds) so spoken dialogue has enough
 * time to finish completely without cutting off the final words.
 */
export function estimateMinimumDialogueDuration(
  dialogue: string,
  audioDurationSec?: number
): number {
  const words = dialogue.trim().split(/\s+/).filter(Boolean).length;
  const textBased = words > 0 ? Math.ceil((words / 2.2 + 1.2) * 2) / 2 : 0;
  const audioBased =
    typeof audioDurationSec === 'number' && Number.isFinite(audioDurationSec) && audioDurationSec > 0
      ? Math.ceil((audioDurationSec + 0.65) * 2) / 2
      : 0;
  return Math.max(textBased, audioBased);
}
