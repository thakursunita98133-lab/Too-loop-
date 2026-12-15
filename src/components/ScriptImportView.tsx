import { useMemo, useState } from 'react';
import { FileText, Wand2 } from 'lucide-react';
import { SAMPLE_LONG_SCRIPT } from '../data/presets';
import { formatTimecode, getTotalDuration, parseScriptToScenes } from '../engine/timeline';
import type { Scene } from '../types/studio';

interface ScriptImportViewProps {
  onImportScenes: (scenes: Scene[], mode: 'append' | 'replace') => void;
  onCancel: () => void;
}

export function ScriptImportView({ onImportScenes, onCancel }: ScriptImportViewProps) {
  const [scriptText, setScriptText] = useState(SAMPLE_LONG_SCRIPT);
  const [mode, setMode] = useState<'append' | 'replace'>('replace');
  const [pace, setPace] = useState(2.3);
  const [error, setError] = useState<string | null>(null);

  const previewScenes = useMemo(
    () => parseScriptToScenes(scriptText, { wordsPerSecond: pace }),
    [scriptText, pace]
  );

  const previewTotalSec = useMemo(() => getTotalDuration(previewScenes), [previewScenes]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scriptText.trim()) {
      setError('Please enter at least one dialogue line before generating scenes.');
      return;
    }
    const generated = parseScriptToScenes(scriptText, { wordsPerSecond: pace });
    if (generated.length === 0) {
      setError('Could not detect any dialogue lines. Use "Speaker: Dialogue" format.');
      return;
    }
    setError(null);
    onImportScenes(generated, mode);
  };

  return (
    <main className="flex-1 overflow-y-auto bg-[#0B1120] p-6 md:p-10">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-slate-800">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold text-slate-50 tracking-tight">
              Long Script to Cartoon Storyboard
            </h1>
            <p className="text-sm text-slate-400 max-w-2xl">
              Paste an entire cartoon episode of any length. Use{' '}
              <code className="font-mono text-amber-400">[village]</code>,{' '}
              <code className="font-mono text-amber-400">[forest]</code>,{' '}
              <code className="font-mono text-amber-400">[classroom]</code>,{' '}
              <code className="font-mono text-amber-400">[rooftop]</code>, or{' '}
              <code className="font-mono text-amber-400">[beach]</code> to change locations and{' '}
              <code className="font-mono text-slate-200">Name: Dialogue</code> on each line.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setScriptText(SAMPLE_LONG_SCRIPT);
              setError(null);
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#162036] hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
          >
            <FileText className="w-4 h-4 text-amber-400" aria-hidden="true" />
            <span>Load Sample Story</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-2">
            <label htmlFor="long-script-textarea" className="block text-xs font-semibold text-slate-300">
              Episode Script (Unlimited Lines)
            </label>
            <textarea
              id="long-script-textarea"
              rows={16}
              value={scriptText}
              onChange={(e) => {
                setScriptText(e.target.value);
                if (error) setError(null);
              }}
              placeholder={`[village]\nRaju: Hello friends!\nChinki: Let's start our long cartoon story!`}
              className="w-full p-4 rounded-xl bg-[#11192B] border border-slate-700 text-sm text-slate-100 leading-relaxed font-mono focus:outline-none focus:border-amber-500"
            />
            {error && (
              <p role="alert" className="text-xs font-medium text-rose-400">
                {error}
              </p>
            )}
          </div>

          <div className="space-y-5 bg-[#11192B] border border-slate-800 rounded-xl p-5 h-fit">
            <div>
              <h2 className="text-sm font-semibold text-slate-100 mb-1">Build Summary</h2>
              <p className="text-xs text-slate-400 font-mono-tabular">
                {previewScenes.length} scenes · {formatTimecode(previewTotalSec, false)} estimated
              </p>
            </div>

            <div className="pt-4 border-t border-slate-800 space-y-3">
              <span className="block text-xs font-medium text-slate-300">Import Mode</span>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#0B1120] border border-slate-800">
                <button
                  type="button"
                  onClick={() => setMode('replace')}
                  className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    mode === 'replace'
                      ? 'bg-slate-800 text-amber-400'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Replace Episode
                </button>
                <button
                  type="button"
                  onClick={() => setMode('append')}
                  className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    mode === 'append'
                      ? 'bg-slate-800 text-amber-400'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Append Scenes
                </button>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs text-slate-300 mb-1.5">
                <label htmlFor="script-pace-slider">Speaking Pace</label>
                <span className="font-mono-tabular text-slate-400">{pace.toFixed(1)} words/s</span>
              </div>
              <input
                id="script-pace-slider"
                type="range"
                min={1.4}
                max={3.5}
                step={0.1}
                value={pace}
                onChange={(e) => setPace(parseFloat(e.target.value))}
                className="w-full accent-amber-500"
              />
            </div>

            <div className="pt-4 border-t border-slate-800 space-y-2">
              <div className="text-xs font-medium text-slate-300">Detected Cast</div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Built-in cast names (Raju, Chinki, Chintu, Dada Ji, Sheru, Bolt) auto-match their
                cartoon characters; any custom name automatically receives a consistent character rig.
              </p>
            </div>

            <div className="pt-2 flex flex-col gap-2">
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-semibold transition-colors cursor-pointer"
              >
                <Wand2 className="w-4 h-4" aria-hidden="true" />
                <span>Generate {previewScenes.length} Scenes</span>
              </button>
              <button
                type="button"
                onClick={onCancel}
                className="w-full py-2 px-4 rounded-lg text-xs font-medium text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Back to Studio
              </button>
            </div>
          </div>
        </form>
      </div>
    </main>
  );
}
