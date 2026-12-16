import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Crown, Download, Film, Lock, LogIn, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { StudioAudioEngine } from '../engine/audioEngine';
import { formatTimecode, getTotalDuration } from '../engine/timeline';
import {
  exportProjectToVideo,
  type ExportProgress,
  type ExportResult,
} from '../engine/videoExporter';
import type { CartoonProject, ExportSettings } from '../types/studio';

interface ExportModalProps {
  project: CartoonProject;
  onClose: () => void;
  onOpenPlans: () => void;
}

export function ExportModal({ project, onClose, onOpenPlans }: ExportModalProps) {
  const {
    authReady,
    user,
    account,
    config,
    eligibility,
    authError,
    openAuthModal,
    recordVideoExportUsage,
  } = useAuth();

  const [settings, setSettings] = useState<ExportSettings>({
    resolution: '720p',
    fps: project.fps,
    includeBgm: false,
    includeVoiceAudio: true,
    speedMultiplier: 1,
  });
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const totalDuration = getTotalDuration(project.scenes);
  const isRendering =
    progress?.status === 'preparing_voices' ||
    progress?.status === 'rendering' ||
    progress?.status === 'finalizing';

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (result?.url) {
        URL.revokeObjectURL(result.url);
      }
    };
  }, [result]);

  const handleStartExport = async () => {
    if (!user || !account || !eligibility.allowed) return;
    setErrorMsg(null);
    if (result?.url) {
      URL.revokeObjectURL(result.url);
      setResult(null);
    }

    // Synchronously unlock Web Audio inside the click gesture before async TTS generation
    const exportAudioEngine = new StudioAudioEngine();
    exportAudioEngine.unlock();

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const exported = await exportProjectToVideo(
        project,
        settings,
        (prog) => setProgress(prog),
        controller.signal,
        exportAudioEngine
      );
      await recordVideoExportUsage();
      setResult(exported);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Export failed.';
      if (msg !== 'Export cancelled') {
        setErrorMsg(msg);
      }
      setProgress(null);
    }
  };

  const handleCancelRender = () => {
    abortRef.current?.abort();
    setProgress(null);
  };

  const handleDownload = () => {
    if (!result) return;
    const a = document.createElement('a');
    a.href = result.url;
    a.download = result.fileName;
    a.click();
  };

  const quotaSummary =
    eligibility.mode === 'unlimited'
      ? `${eligibility.activePlanName} · Unlimited exports active`
      : eligibility.mode === 'paid'
        ? `${eligibility.activePlanName} · ${eligibility.remainingPaid} paid export${eligibility.remainingPaid === 1 ? '' : 's'} remaining`
        : `${eligibility.activePlanName} · ${eligibility.remainingFree} of ${config.freeVideoLimit} free export${config.freeVideoLimit === 1 ? '' : 's'} remaining`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#101624] border border-white/[0.12] shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <div>
            <h2
              id="export-modal-title"
              className="font-display text-base font-bold text-slate-50"
            >
              Export Cartoon Video
            </h2>
            <p className="text-xs text-slate-400 font-mono-tabular mt-0.5">
              {project.scenes.length} scenes · {formatTimecode(totalDuration, false)} ·{' '}
              {project.aspectRatio} · Unlimited duration
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              abortRef.current?.abort();
              onClose();
            }}
            aria-label="Close export modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#161F33] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {!isRendering && !result && !authReady && (
            <p className="text-sm text-slate-400 py-6 text-center">
              Checking account status...
            </p>
          )}

          {!isRendering && !result && authReady && !user && (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#090D16] border border-white/[0.08] p-4 space-y-2">
                <p className="font-display text-sm font-semibold text-slate-50">
                  Sign in to export your cartoon video
                </p>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Every creator gets{' '}
                  <span className="text-amber-400 font-semibold font-mono-tabular">
                    {config.freeVideoLimit} free video exports
                  </span>{' '}
                  with no time limit per video. After your free quota, unlock affordable plans
                  starting at <span className="text-slate-200 font-mono-tabular">₹99</span>.
                </p>
              </div>

              {authError && (
                <p role="alert" className="text-xs font-medium text-rose-400">
                  {authError}
                </p>
              )}

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onOpenPlans}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-200 bg-[#161F33] hover:bg-[#1D2942] border border-white/[0.08] transition-colors cursor-pointer"
                >
                  View Plans (₹99–₹849)
                </button>
                <button
                  type="button"
                  onClick={openAuthModal}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                  <span>Sign In (Email / Phone / Google)</span>
                </button>
              </div>
            </div>
          )}

          {!isRendering && !result && authReady && user && !account && (
            <p className="text-sm text-slate-400 py-6 text-center">
              Loading your video export quota...
            </p>
          )}

          {!isRendering && !result && authReady && user && account && !eligibility.allowed && (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#090D16] border border-amber-500/30 p-4 space-y-2">
                <div className="flex items-center gap-2 text-amber-400">
                  <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <p className="font-display text-sm font-semibold text-slate-50">
                    {eligibility.isExpiredPaid
                      ? 'Your Subscription Plan Has Expired'
                      : 'Free Video Limit Reached'}
                  </p>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {eligibility.isExpiredPaid
                    ? 'Your previous plan validity has ended. Renew or pick a new plan to continue exporting unlimited-length cartoon videos.'
                    : `You have used all ${config.freeVideoLimit} free video exports on ${account.email || account.phoneNumber || account.displayName}. Upgrade to a subscription plan starting at ₹99 to keep exporting.`}
                </p>
                <p className="text-xs text-slate-300 font-mono-tabular pt-1">
                  Available plans: ₹99 · ₹199 · ₹299 · ₹350 · ₹849
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-300 hover:bg-[#161F33] transition-colors cursor-pointer"
                >
                  Later
                </button>
                <button
                  type="button"
                  onClick={onOpenPlans}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Crown className="w-4 h-4" aria-hidden="true" />
                  <span>Upgrade Plan (₹99+)</span>
                </button>
              </div>
            </div>
          )}

          {!isRendering && !result && authReady && user && account && eligibility.allowed && (
            <>
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/[0.08] text-xs">
                <span className="text-slate-300 font-mono-tabular">{quotaSummary}</span>
                <button
                  type="button"
                  onClick={onOpenPlans}
                  className="text-amber-400 hover:text-amber-300 font-medium whitespace-nowrap cursor-pointer"
                >
                  View Plans
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="export-resolution"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Resolution
                  </label>
                  <select
                    id="export-resolution"
                    value={settings.resolution}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        resolution: e.target.value as ExportSettings['resolution'],
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100"
                  >
                    <option value="720p">720p HD (Fast)</option>
                    <option value="1080p">1080p Full HD</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="export-fps"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Frame Rate
                  </label>
                  <select
                    id="export-fps"
                    value={settings.fps}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        fps: Number(e.target.value) as 24 | 30,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100"
                  >
                    <option value={24}>24 fps (Classic Cartoon)</option>
                    <option value={30}>30 fps (Smooth)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-white/[0.08]">
                <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                  <span>Include Background Music</span>
                  <input
                    type="checkbox"
                    checked={settings.includeBgm}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, includeBgm: e.target.checked }))
                    }
                    className="accent-amber-500 w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                  <span>Include AI Character Voices & Voiceovers</span>
                  <input
                    type="checkbox"
                    checked={settings.includeVoiceAudio}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, includeVoiceAudio: e.target.checked }))
                    }
                    className="accent-amber-500 w-4 h-4"
                  />
                </label>
              </div>

              {errorMsg && (
                <p role="alert" className="text-xs font-medium text-rose-400">
                  {errorMsg}
                </p>
              )}

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-300 hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleStartExport}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Film className="w-4 h-4" aria-hidden="true" />
                  <span>Start Rendering WebM</span>
                </button>
              </div>
            </>
          )}

          {isRendering && progress && (
            <div className="space-y-4 py-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-100">
                  {progress.status === 'preparing_voices'
                    ? `Generating character voice ${progress.voicePrepCurrent ?? 1} of ${progress.voicePrepTotal ?? progress.sceneCount}...`
                    : progress.status === 'finalizing'
                      ? 'Finalizing video file...'
                      : `Rendering Scene ${progress.sceneIndex + 1} of ${progress.sceneCount}`}
                </span>
                <span className="font-mono-tabular text-amber-400 font-semibold">
                  {progress.percent}%
                </span>
              </div>

              <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-amber-500 transition-[width] duration-150"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-xs text-slate-400 font-mono-tabular">
                <span>
                  {formatTimecode(progress.currentTime)} / {formatTimecode(progress.totalDuration)}
                </span>
                <button
                  type="button"
                  onClick={handleCancelRender}
                  className="text-rose-400 hover:text-rose-300 font-sans font-medium cursor-pointer"
                >
                  Cancel Render
                </button>
              </div>
            </div>
          )}

          {result && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-emerald-400 text-sm font-semibold">
                <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                <span>Video Ready to Download</span>
              </div>

              <video
                controls
                src={result.url}
                className="w-full max-h-[260px] rounded-xl bg-slate-950 border border-slate-800"
              />

              <div className="flex items-center justify-between gap-3 pt-1">
                <span className="text-xs text-slate-400 font-mono-tabular truncate">
                  {result.fileName} · {(result.blob.size / (1024 * 1024)).toFixed(2)} MB
                </span>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Download WebM</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
