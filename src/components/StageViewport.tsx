import { useEffect, useRef } from 'react';
import {
  Loader2,
  Music,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  SkipBack,
  SkipForward,
  VolumeX,
} from 'lucide-react';
import { computeCharacterX } from '../engine/animation';
import { formatTimecode, getTotalDuration, resolveTimeToScene } from '../engine/timeline';
import { renderTimelineFrame } from '../renderer/stageRenderer';
import type { AspectRatio, CartoonProject, RenderStyle } from '../types/studio';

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
  onChangeRenderStyle: (style: RenderStyle) => void;
  onToggleBgm: () => void;
  onSelectCharacter: (charId: string | null) => void;
  onDragCharacter: (charId: string, x: number, y: number) => void;
}

const STYLE_OPTIONS: { id: RenderStyle; label: string }[] = [
  { id: 'ghibli', label: 'Ghibli' },
  { id: '3d', label: '3D' },
  { id: '2d', label: '2D' },
];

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
  onChangeRenderStyle,
  onToggleBgm,
  onSelectCharacter,
  onDragCharacter,
}: StageViewportProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const customImagesRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const draggingCharRef = useRef<string | null>(null);

  const renderStyle: RenderStyle = project.renderStyle ?? 'ghibli';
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

  // Render active frame whenever state/time/style changes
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
      renderStyle,
    });
  }, [lookup, canvasWidth, canvasHeight, selectedCharacterId, isPlaying, project.scenes, renderStyle]);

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
      className="flex-1 min-w-0 bg-[#090D16] flex flex-col items-center justify-between p-3 md:p-5 overflow-hidden"
    >
      {/* Stage Canvas Container */}
      <div className="flex-1 w-full min-h-0 flex items-center justify-center">
        <div
          className={`relative bg-black rounded-xl overflow-hidden border border-white/[0.1] shadow-2xl ${
            isVertical
              ? 'h-full max-h-[540px] aspect-[9/16]'
              : 'w-full max-w-[920px] aspect-[16/9]'
          }`}
        >
          <canvas
            ref={canvasRef}
            width={canvasWidth}
            height={canvasHeight}
            data-testid="cartoon-stage-canvas"
            data-playing={isPlaying ? 'true' : 'false'}
            data-scene-index={lookup?.sceneIndex ?? 0}
            data-render-style={renderStyle}
            data-bgm-enabled={project.bgmEnabled ? 'true' : 'false'}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            className={`w-full h-full block ${isPlaying ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'}`}
          />
        </div>
      </div>

      {/* Single-Row Desktop Transport & Visual Controls Bar */}
      <div className="w-full max-w-[920px] mt-3 pt-3 border-t border-white/[0.08] flex flex-wrap lg:flex-nowrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onRestart}
            aria-label="Restart from beginning"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-[#161F33] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onPrevScene}
            aria-label="Previous scene"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-[#161F33] transition-colors cursor-pointer"
          >
            <SkipBack className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            disabled={isPreparingVoice}
            aria-label={isPlaying ? 'Pause video' : 'Play video'}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-75 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-[#161F33] transition-colors cursor-pointer"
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
                ? 'bg-[#161F33] text-amber-400'
                : 'text-slate-400 hover:text-slate-200 hover:bg-[#161F33]'
            }`}
          >
            <Repeat className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div
          data-testid="stage-timecode"
          className="font-mono-tabular text-xs text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <span className="text-amber-400 font-semibold">{formatTimecode(currentTime)}</span>
          <span className="text-slate-500">/</span>
          <span className="text-slate-400">{formatTimecode(totalDuration)}</span>
          <span className="text-slate-600 hidden sm:inline">·</span>
          <span className="text-slate-400 hidden sm:inline">
            Scene {(lookup?.sceneIndex ?? 0) + 1}/{project.scenes.length}
          </span>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 shrink-0">
          <div
            role="group"
            aria-label="Animation style"
            className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[#101624] border border-white/[0.08]"
          >
            {STYLE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeRenderStyle(opt.id)}
                aria-pressed={renderStyle === opt.id}
                className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  renderStyle === opt.id
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleBgm}
            aria-pressed={project.bgmEnabled}
            aria-label={project.bgmEnabled ? 'Turn background music off' : 'Turn background music on'}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              project.bgmEnabled
                ? 'bg-[#161F33] border-amber-500/60 text-amber-300'
                : 'bg-[#101624] border-white/[0.08] text-slate-400 hover:text-slate-200'
            }`}
          >
            {project.bgmEnabled ? (
              <Music className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{project.bgmEnabled ? 'Music On' : 'Music Off'}</span>
          </button>

          <div
            role="group"
            aria-label="Video aspect ratio"
            className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[#101624] border border-white/[0.08]"
          >
            {(['16:9', '9:16'] as const).map((ratio) => (
              <button
                key={ratio}
                type="button"
                onClick={() => onChangeAspectRatio(ratio)}
                aria-pressed={project.aspectRatio === ratio}
                className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  project.aspectRatio === ratio
                    ? 'bg-[#1A243A] text-slate-50'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {ratio}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
