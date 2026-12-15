import { useEffect, useRef } from 'react';
import {
  Loader2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { computeCharacterX } from '../engine/animation';
import { formatTimecode, getTotalDuration, resolveTimeToScene } from '../engine/timeline';
import { renderTimelineFrame } from '../renderer/stageRenderer';
import type { AspectRatio, CartoonProject } from '../types/studio';

interface StageViewportProps {
  project: CartoonProject;
  currentTime: number;
  isPlaying: boolean;
  isPreparingVoice?: boolean;
  loopEnabled: boolean;
  selectedCharacterId: string | null;
  onTogglePlay: () => void;
  onRestart: () => void;
  onPrevScene: () => void;
  onNextScene: () => void;
  onToggleLoop: () => void;
  onChangeAspectRatio: (ratio: AspectRatio) => void;
  onSelectCharacter: (charId: string | null) => void;
  onDragCharacter: (charId: string, x: number, y: number) => void;
}

export function StageViewport({
  project,
  currentTime,
  isPlaying,
  isPreparingVoice = false,
  loopEnabled,
  selectedCharacterId,
  onTogglePlay,
  onRestart,
  onPrevScene,
  onNextScene,
  onToggleLoop,
  onChangeAspectRatio,
  onSelectCharacter,
  onDragCharacter,
}: StageViewportProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const customImagesRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const draggingCharRef = useRef<string | null>(null);

  const isVertical = project.aspectRatio === '9:16';
  const canvasWidth = isVertical ? 720 : 1280;
  const canvasHeight = isVertical ? 1280 : 720;
  const totalDuration = getTotalDuration(project.scenes);
  const lookup = resolveTimeToScene(project.scenes, currentTime);

  // Preload any custom backdrop data URLs into cache
  useEffect(() => {
    project.scenes.forEach((s) => {
      if (s.customBackdropDataUrl && !customImagesRef.current.has(s.customBackdropDataUrl)) {
        const img = new Image();
        img.src = s.customBackdropDataUrl;
        customImagesRef.current.set(s.customBackdropDataUrl, img);
      }
    });
  }, [project.scenes]);

  // Render active frame whenever state/time changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !lookup) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    renderTimelineFrame(ctx, lookup, canvasWidth, canvasHeight, {
      selectedCharacterId,
      isPlaying,
      customImages: customImagesRef.current,
      showSelectionRings: !isPlaying,
    });
  }, [lookup, canvasWidth, canvasHeight, selectedCharacterId, isPlaying, project.scenes]);

  const getStagePercent = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 50, y: 84 };
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(6, Math.min(94, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(58, Math.min(94, ((e.clientY - rect.top) / rect.height) * 100));
    return { x: Math.round(x), y: Math.round(y) };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!lookup || isPlaying) return;
    const pos = getStagePercent(e);
    // Hit test characters from front (highest y) to back
    const sorted = [...lookup.scene.characters].sort((a, b) => b.y - a.y);
    for (const char of sorted) {
      const cx = computeCharacterX(char, lookup.progress);
      const dx = Math.abs(pos.x - cx);
      const dyTop = char.y - 34 * char.scale;
      const dyBottom = char.y + 4;
      if (dx <= 10 * char.scale && pos.y >= dyTop && pos.y <= dyBottom) {
        draggingCharRef.current = char.id;
        onSelectCharacter(char.id);
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }
    onSelectCharacter(null);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingCharRef.current) return;
    const pos = getStagePercent(e);
    onDragCharacter(draggingCharRef.current, pos.x, pos.y);
  };

  const handlePointerUp = () => {
    draggingCharRef.current = null;
  };

  return (
    <section
      aria-label="Cartoon stage preview"
      className="flex-1 min-w-0 bg-[#0B1120] flex flex-col items-center justify-between p-3 md:p-5 overflow-hidden"
    >
      {/* Stage Canvas Container */}
      <div className="flex-1 w-full min-h-0 flex items-center justify-center">
        <div
          className={`relative bg-slate-950 rounded-xl overflow-hidden border border-slate-800 shadow-2xl ${
            isVertical
              ? 'h-full max-h-[540px] aspect-[9/16]'
              : 'w-full max-w-[880px] aspect-[16/9]'
          }`}
        >
          <canvas
            ref={canvasRef}
            width={canvasWidth}
            height={canvasHeight}
            data-testid="cartoon-stage-canvas"
            data-playing={isPlaying ? 'true' : 'false'}
            data-scene-index={lookup?.sceneIndex ?? 0}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            className={`w-full h-full block ${isPlaying ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'}`}
          />
        </div>
      </div>

      {/* Transport Controls Bar */}
      <div className="w-full max-w-[880px] mt-3 pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onRestart}
            aria-label="Restart from beginning"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onPrevScene}
            aria-label="Previous scene"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <SkipBack className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            disabled={isPreparingVoice}
            aria-label={isPlaying ? 'Pause video' : 'Play video'}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-75 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isPreparingVoice ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Loading Voice...</span>
              </>
            ) : isPlaying ? (
              <>
                <Pause className="w-4 h-4" aria-hidden="true" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4" aria-hidden="true" />
                <span>Play</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onNextScene}
            aria-label="Next scene"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <SkipForward className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onToggleLoop}
            aria-label="Toggle loop playback"
            aria-pressed={loopEnabled}
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              loopEnabled
                ? 'bg-slate-800 text-amber-400'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
          >
            <Repeat className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div
          data-testid="stage-timecode"
          className="font-mono-tabular text-xs md:text-sm text-slate-200 flex items-center gap-2"
        >
          <span className="text-amber-400 font-semibold">{formatTimecode(currentTime)}</span>
          <span className="text-slate-500">/</span>
          <span className="text-slate-400">{formatTimecode(totalDuration)}</span>
          <span className="text-slate-600 hidden sm:inline">·</span>
          <span className="text-slate-400 hidden sm:inline">
            Scene {(lookup?.sceneIndex ?? 0) + 1}/{project.scenes.length}
          </span>
        </div>

        <div
          role="group"
          aria-label="Video aspect ratio"
          className="flex items-center gap-1 p-1 rounded-lg bg-[#11192B] border border-slate-800"
        >
          {(['16:9', '9:16'] as const).map((ratio) => (
            <button
              key={ratio}
              type="button"
              onClick={() => onChangeAspectRatio(ratio)}
              aria-pressed={project.aspectRatio === ratio}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                project.aspectRatio === ratio
                  ? 'bg-slate-800 text-slate-50'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {ratio}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
