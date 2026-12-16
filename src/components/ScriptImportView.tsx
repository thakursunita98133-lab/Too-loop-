import { useMemo, useState } from 'react';
import { FileText, Users, Wand2 } from 'lucide-react';
import {
  CHARACTER_PRESETS,
  SAMPLE_AD_FAMILY_SCRIPT,
  SAMPLE_LONG_SCRIPT,
} from '../data/presets';
import {
  extractScriptSpeakers,
  formatTimecode,
  getTotalDuration,
  parseScriptToScenes,
} from '../engine/timeline';
import type { Scene } from '../types/studio';
import { CharacterAvatarBadge } from './CharacterAvatarBadge';

interface ScriptImportViewProps {
  onImportScenes: (scenes: Scene[], mode: 'append' | 'replace') => void;
  onCancel: () => void;
}

export function ScriptImportView({ onImportScenes, onCancel }: ScriptImportViewProps) {
  const [scriptText, setScriptText] = useState(SAMPLE_LONG_SCRIPT);
  const [mode, setMode] = useState<'append' | 'replace'>('replace');
  const [pace, setPace] = useState(2.3);
  const [characterOverrides, setCharacterOverrides] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const detectedSpeakers = useMemo(
    () => extractScriptSpeakers(scriptText, characterOverrides),
    [scriptText, characterOverrides]
  );

  const previewScenes = useMemo(
    () => parseScriptToScenes(scriptText, { wordsPerSecond: pace, characterOverrides }),
    [scriptText, pace, characterOverrides]
  );

  const previewTotalSec = useMemo(() => getTotalDuration(previewScenes), [previewScenes]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scriptText.trim()) {
      setError('Please enter at least one dialogue line before generating scenes.');
      return;
    }
    const generated = parseScriptToScenes(scriptText, {
      wordsPerSecond: pace,
      characterOverrides,
    });
    if (generated.length === 0) {
      setError('Could not detect any dialogue lines. Use "Speaker: Dialogue" format.');
      return;
    }
    setError(null);
    onImportScenes(generated, mode);
  };

  return (
    <main className="flex-1 overflow-y-auto bg-[#090D16] p-6 md:p-10">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-white/[0.08]">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold text-slate-50 tracking-tight text-balance">
              Ad & Story Script to Cartoon
            </h1>
            <p className="text-sm text-slate-400 max-w-2xl">
              Paste your Ad or Family Story script (Saas, Sasur, Dada, Dadi, Bahu, Bachhe, etc.). Use{' '}
              <code className="font-mono text-amber-400">[livingroom]</code>,{' '}
              <code className="font-mono text-amber-400">[village]</code>,{' '}
              <code className="font-mono text-amber-400">[forest]</code>,{' '}
              <code className="font-mono text-amber-400">[classroom]</code>, or{' '}
              <code className="font-mono text-amber-400">[beach]</code> and{' '}
              <code className="font-mono text-slate-200">Character: Dialogue</code> on each line.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setScriptText(SAMPLE_AD_FAMILY_SCRIPT);
                setCharacterOverrides({});
                setError(null);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-xs font-semibold text-amber-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Users className="w-4 h-4 text-amber-400" aria-hidden="true" />
              <span>Load Family / Ad Script</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setScriptText(SAMPLE_LONG_SCRIPT);
                setCharacterOverrides({});
                setError(null);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#161F33] hover:bg-[#1D2942] border border-white/[0.08] text-xs font-semibold text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileText className="w-4 h-4 text-amber-400" aria-hidden="true" />
              <span>Load Jungle Story</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-2">
            <label htmlFor="long-script-textarea" className="block text-xs font-semibold text-slate-300">
              Ad / Episode Script (Unlimited Lines)
            </label>
            <textarea
              id="long-script-textarea"
              rows={18}
              value={scriptText}
              onChange={(e) => {
                setScriptText(e.target.value);
                if (error) setError(null);
              }}
              placeholder={`[livingroom]\nSaas Maa: Bahu, chai ban gayi kya?\nBahu: Ji Saas Maa, abhi laayi!\nBachhe: Hooray!`}
              className="w-full p-4 rounded-xl bg-[#101624] border border-white/[0.1] text-sm text-slate-100 leading-relaxed font-mono focus:outline-none focus:border-amber-500"
            />
            {error && (
              <p role="alert" className="text-xs font-medium text-rose-400">
                {error}
              </p>
            )}
          </div>

          <div className="space-y-5 bg-[#101624] border border-white/[0.08] rounded-xl p-5 h-fit">
            <div>
              <h2 className="text-sm font-semibold text-slate-100 mb-1">Build Summary</h2>
              <p className="text-xs text-slate-400 font-mono-tabular">
                {previewScenes.length} scenes · {formatTimecode(previewTotalSec, false)} estimated
              </p>
            </div>

            <div className="pt-4 border-t border-white/[0.08] space-y-3">
              <span className="block text-xs font-medium text-slate-300">Import Mode</span>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#090D16] border border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setMode('replace')}
                  className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    mode === 'replace'
                      ? 'bg-[#1D2842] text-amber-400'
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
                      ? 'bg-[#1D2842] text-amber-400'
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

            <div className="pt-4 border-t border-white/[0.08] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">
                  Script Cast & Character Look
                </span>
                <span className="text-[11px] text-slate-400 font-mono-tabular">
                  {detectedSpeakers.length} cast
                </span>
              </div>
              {detectedSpeakers.length === 0 ? (
                <p className="text-xs text-slate-400 leading-relaxed">
                  Type <code className="text-amber-400">Name: Dialogue</code> lines to assign characters automatically.
                </p>
              ) : (
                <div className="divide-y divide-white/[0.06] max-h-56 overflow-y-auto pr-1">
                  {detectedSpeakers.map((sp) => (
                    <div
                      key={sp.key}
                      className="flex items-center justify-between gap-2 py-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <CharacterAvatarBadge
                          archetype={sp.preset.archetype}
                          skinColor={sp.preset.skinColor}
                          hairColor={sp.preset.hairColor}
                          outfitColor={sp.preset.outfitColor}
                          accessory={sp.preset.accessory}
                          size={28}
                        />
                        <span className="text-xs font-semibold text-slate-100 truncate max-w-[82px]">
                          {sp.name}
                        </span>
                      </div>
                      <select
                        aria-label={`Character look for ${sp.name}`}
                        value={sp.preset.id}
                        onChange={(e) =>
                          setCharacterOverrides((prev) => ({
                            ...prev,
                            [sp.key]: e.target.value,
                          }))
                        }
                        className="flex-1 min-w-0 px-2 py-1.5 rounded bg-[#090D16] border border-white/[0.1] text-[11px] text-slate-100"
                      >
                        {CHARACTER_PRESETS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label} ({p.role})
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              )}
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
                className="w-full py-2 px-4 rounded-lg text-xs font-medium text-slate-400 hover:text-slate-100 hover:bg-[#161F33] transition-colors cursor-pointer"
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
