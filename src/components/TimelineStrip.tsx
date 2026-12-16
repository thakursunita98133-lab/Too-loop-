import { ArrowLeft, ArrowRight, Copy, Loader2, Plus, Trash2, Volume2 } from 'lucide-react';
import { BACKDROPS } from '../data/presets';
import { formatTimecode, getSceneStartTimes, getTotalDuration } from '../engine/timeline';
import { hasCustomUploadedVoice, hasMatchingGeneratedVoice } from '../engine/voiceService';
import type { Scene } from '../types/studio';

interface TimelineStripProps {
  projectTitle: string;
  scenes: Scene[];
  activeSceneIndex: number;
  currentTime: number;
  voiceAllProgress: { current: number; total: number } | null;
  onRenameProject: (title: string) => void;
  onSelectScene: (index: number) => void;
  onSeekGlobalTime: (time: number) => void;
  onAddScene: () => void;
  onDuplicateScene: () => void;
  onDeleteScene: () => void;
  onMoveScene: (fromIndex: number, toIndex: number) => void;
  onGenerateAllVoices: () => void;
}

export function TimelineStrip({
  projectTitle,
  scenes,
  activeSceneIndex,
  currentTime,
  voiceAllProgress,
  onRenameProject,
  onSelectScene,
  onSeekGlobalTime,
  onAddScene,
  onDuplicateScene,
  onDeleteScene,
  onMoveScene,
  onGenerateAllVoices,
}: TimelineStripProps) {
  const totalDuration = getTotalDuration(scenes);
  const sceneStarts = getSceneStartTimes(scenes);
  const progressPct = totalDuration > 0 ? Math.min(100, (currentTime / totalDuration) * 100) : 0;

  return (
    <section
      aria-label="Unlimited scene timeline"
      className="h-[196px] shrink-0 bg-[#101624] border-t border-white/[0.08] flex flex-col"
    >
      {/* Timeline Toolbar */}
      <div className="px-4 py-2 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <input
            type="text"
            aria-label="Episode title"
            value={projectTitle}
            onChange={(e) => onRenameProject(e.target.value)}
            className="bg-transparent text-xs md:text-sm font-semibold text-slate-100 border-b border-transparent hover:border-white/[0.15] focus:border-amber-500 focus:outline-none px-1 py-0.5 max-w-[220px] md:max-w-[300px] truncate"
          />
          <span
            data-testid="timeline-summary"
            className="text-xs text-slate-400 font-mono-tabular whitespace-nowrap hidden sm:inline"
          >
            {scenes.length} {scenes.length === 1 ? 'scene' : 'scenes'} ·{' '}
            {formatTimecode(totalDuration, false)} total · Unlimited length
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="voice-all-btn"
            disabled={voiceAllProgress !== null}
            onClick={onGenerateAllVoices}
            title="Generate AI character voices for all scenes"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 disabled:opacity-60 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            {voiceAllProgress ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span>
                  Voicing {voiceAllProgress.current}/{voiceAllProgress.total}
                </span>
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Voice All</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onAddScene}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1A243A] hover:bg-[#23304D] text-slate-100 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
            <span>Add Scene</span>
          </button>
          <button
            type="button"
            onClick={onDuplicateScene}
            aria-label="Duplicate selected scene"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#161F33] hover:bg-[#1D2942] border border-white/[0.06] text-slate-300 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Duplicate</span>
          </button>
          <button
            type="button"
            onClick={onDeleteScene}
            disabled={scenes.length <= 1}
            aria-label="Delete selected scene"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#161F33] hover:bg-rose-500/15 border border-white/[0.06] text-slate-300 hover:text-rose-400 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Delete</span>
          </button>
        </div>
      </div>

      {/* Global Scrubber */}
      <div className="px-4 py-1.5 bg-[#090D16] border-b border-white/[0.06] flex items-center gap-3">
        <span className="text-[11px] font-mono-tabular text-slate-400 shrink-0 w-12">
          {formatTimecode(currentTime, false)}
        </span>
        <div className="relative flex-1 flex items-center">
          <input
            type="range"
            aria-label="Timeline playhead"
            min={0}
            max={Math.max(0.5, totalDuration)}
            step={0.1}
            value={Math.min(currentTime, totalDuration)}
            onChange={(e) => onSeekGlobalTime(parseFloat(e.target.value))}
            className="w-full accent-amber-500 cursor-pointer h-1.5"
          />
        </div>
        <span className="text-[11px] font-mono-tabular text-slate-400 shrink-0 w-14 text-right">
          {formatTimecode(totalDuration, false)}
        </span>
        <span className="sr-only">{Math.round(progressPct)}% playback progress</span>
      </div>

      {/* Horizontal Unlimited Scene Track */}
      <div
        data-testid="scene-track-list"
        className="flex-1 overflow-x-auto overflow-y-hidden px-4 py-2.5 flex items-stretch gap-2.5"
      >
        {scenes.map((scene, idx) => {
          const isActive = idx === activeSceneIndex;
          const bgMeta = BACKDROPS.find((b) => b.id === scene.backdrop) ?? BACKDROPS[0];
          const startTime = sceneStarts[idx] ?? 0;
          const voiceReady =
            hasMatchingGeneratedVoice(scene) ||
            hasCustomUploadedVoice(scene) ||
            Boolean(scene.audio?.voiceSignature);

          return (
            <div
              key={scene.id}
              className={`w-[192px] shrink-0 rounded-lg border flex flex-col justify-between overflow-hidden transition-colors ${
                isActive
                  ? 'bg-[#19233B] border-amber-500'
                  : 'bg-[#141C2E] border-white/[0.07] hover:border-white/[0.2]'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectScene(idx)}
                className="flex-1 text-left p-2.5 flex flex-col justify-between gap-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      aria-hidden="true"
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{
                        background: `linear-gradient(180deg, ${bgMeta.previewTop} 50%, ${bgMeta.previewBottom} 50%)`,
                      }}
                    />
                    <span className="text-xs font-semibold text-slate-100 truncate">
                      {idx + 1}. {scene.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {voiceReady && (
                      <Volume2
                        className="w-3 h-3 text-emerald-400"
                        aria-label="Character voice ready"
                      />
                    )}
                    <span className="text-[11px] font-mono-tabular text-amber-400">
                      {scene.duration}s
                    </span>
                  </div>
                </div>

                <p className="text-[11px] text-slate-400 line-clamp-2 leading-snug">
                  {scene.dialogue || 'No dialogue'}
                </p>
              </button>

              <div className="px-2 py-1 bg-[#0D1320] border-t border-white/[0.06] flex items-center justify-between text-[10px] text-slate-500 font-mono-tabular">
                <span>@{formatTimecode(startTime, false)}</span>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMoveScene(idx, idx - 1)}
                    aria-label={`Move scene ${idx + 1} earlier`}
                    className="p-0.5 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-100 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowLeft className="w-3 h-3" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === scenes.length - 1}
                    onClick={() => onMoveScene(idx, idx + 1)}
                    aria-label={`Move scene ${idx + 1} later`}
                    className="p-0.5 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-100 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        {/* Trailing Quick Add Scene Card */}
        <button
          type="button"
          onClick={onAddScene}
          aria-label="Append another scene to timeline"
          className="w-[104px] shrink-0 rounded-lg border border-dashed border-white/[0.14] hover:border-amber-500/70 bg-[#0D1320] hover:bg-[#161F33] flex flex-col items-center justify-center gap-1.5 text-slate-400 hover:text-amber-400 transition-colors cursor-pointer"
        >
          <Plus className="w-5 h-5" aria-hidden="true" />
          <span className="text-xs font-medium">Add Scene</span>
        </button>
      </div>
    </section>
  );
}
