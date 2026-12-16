import { useRef, useState } from 'react';
import { Mic, Plus, Sparkles, Square, Trash2, Upload, Volume2 } from 'lucide-react';
import { BACKDROPS, CHARACTER_PRESETS } from '../data/presets';
import type { BackdropId, CartoonProject, CharacterPreset, Scene } from '../types/studio';
import { CharacterAvatarBadge } from './CharacterAvatarBadge';

export type LeftTab = 'cast' | 'backdrop' | 'audio';

interface LeftPanelProps {
  project: CartoonProject;
  scene: Scene;
  selectedCharacterId: string | null;
  onAddCharacter: (preset: CharacterPreset, customName?: string) => void;
  onSelectCharacter: (charId: string) => void;
  onRemoveCharacter: (charId: string) => void;
  onSetSpeaker: (charId: string | null) => void;
  onChangeBackdrop: (backdrop: BackdropId) => void;
  onUploadBackdrop: (dataUrl: string) => void;
  onClearCustomBackdrop: () => void;
  onUpdateProjectAudio: (patch: Partial<CartoonProject>) => void;
  onUpdateSceneAudio: (audio: Scene['audio']) => void;
  onAttachCustomVoiceover: (dataUrl: string, fileName: string) => void;
  onOpenScriptImport: () => void;
}

export function LeftPanel({
  project,
  scene,
  selectedCharacterId,
  onAddCharacter,
  onSelectCharacter,
  onRemoveCharacter,
  onSetSpeaker,
  onChangeBackdrop,
  onUploadBackdrop,
  onClearCustomBackdrop,
  onUpdateProjectAudio,
  onUpdateSceneAudio,
  onAttachCustomVoiceover,
  onOpenScriptImport,
}: LeftPanelProps) {
  const [tab, setTab] = useState<LeftTab>('cast');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customPresetId, setCustomPresetId] = useState(CHARACTER_PRESETS[3]?.id ?? 'saas');
  const [isRecording, setIsRecording] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<BlobPart[]>([]);
  const bgFileRef = useRef<HTMLInputElement>(null);
  const audioFileRef = useRef<HTMLInputElement>(null);

  const handleAddCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const chosen =
      CHARACTER_PRESETS.find((p) => p.id === customPresetId) ?? CHARACTER_PRESETS[0];
    onAddCharacter(chosen, customName.trim() || chosen.defaultName);
    setCustomName('');
    setShowCustomForm(false);
  };

  const handleBackdropUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUploadBackdrop(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onAttachCustomVoiceover(reader.result, file.name);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleToggleMicRecord = async () => {
    setMicError(null);
    if (isRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError('Microphone recording is unavailable in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recordedChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordedChunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            onAttachCustomVoiceover(reader.result, `My Voiceover (${scene.title})`);
          }
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setMicError('Could not access microphone. Please allow mic permission or upload an audio file.');
    }
  };

  return (
    <aside
      aria-label="Studio assets"
      className="w-full lg:w-[276px] shrink-0 bg-[#101624] border-b lg:border-b-0 lg:border-r border-white/[0.08] flex flex-col overflow-hidden"
    >
      {/* Segmented Tool Switcher */}
      <div className="p-3 border-b border-white/[0.08]">
        <div
          role="tablist"
          aria-label="Asset categories"
          className="grid grid-cols-3 gap-1 p-1 bg-[#090D16] rounded-lg border border-white/[0.06]"
        >
          {(
            [
              { id: 'cast', label: 'Cast' },
              { id: 'backdrop', label: 'Scenes' },
              { id: 'audio', label: 'Audio' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                tab === item.id
                  ? 'bg-[#1A243A] text-amber-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {tab === 'cast' && (
          <>
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-xs font-semibold text-slate-200">
                  Add Cast (Family & Ad)
                </h2>
                <button
                  type="button"
                  onClick={() => setShowCustomForm((v) => !v)}
                  className="text-[11px] font-semibold text-amber-400 hover:text-amber-300 transition-colors cursor-pointer"
                >
                  {showCustomForm ? 'Close' : '+ Custom'}
                </button>
              </div>

              {showCustomForm && (
                <form
                  onSubmit={handleAddCustomSubmit}
                  className="mb-3.5 p-3 rounded-lg bg-[#090D16] border border-white/[0.1] space-y-2.5"
                >
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Name (e.g. Saas, Sasur, Doctor)"
                    aria-label="Custom character name"
                    className="w-full px-2.5 py-2 rounded-md bg-[#161F33] border border-white/[0.08] text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                  <select
                    value={customPresetId}
                    onChange={(e) => setCustomPresetId(e.target.value)}
                    aria-label="Custom character role look"
                    className="w-full px-2.5 py-2 rounded-md bg-[#161F33] border border-white/[0.08] text-xs text-slate-100"
                  >
                    {CHARACTER_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label} ({p.role})
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="w-full py-2 px-3 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer transition-colors"
                  >
                    Add Custom Character
                  </button>
                </form>
              )}

              <div className="grid grid-cols-2 gap-2">
                {CHARACTER_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onAddCharacter(preset)}
                    className="group text-left p-2.5 rounded-lg bg-[#161F33] hover:bg-[#1D2942] border border-white/[0.06] hover:border-amber-500/50 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <CharacterAvatarBadge
                        archetype={preset.archetype}
                        skinColor={preset.skinColor}
                        hairColor={preset.hairColor}
                        outfitColor={preset.outfitColor}
                        accessory={preset.accessory}
                        size={34}
                      />
                      <Plus
                        className="w-3.5 h-3.5 text-slate-500 group-hover:text-amber-400 transition-colors"
                        aria-hidden="true"
                      />
                    </div>
                    <div className="text-xs font-semibold text-slate-100 truncate">
                      {preset.label}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">{preset.role}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-white/[0.08]">
              <div className="flex items-center justify-between mb-2.5">
                <h2 className="text-xs font-semibold text-slate-200">On Stage</h2>
                <span className="text-[11px] text-slate-400 font-mono-tabular">
                  {scene.characters.length} cast
                </span>
              </div>

              {scene.characters.length === 0 ? (
                <p className="text-xs text-slate-400 leading-relaxed">
                  No characters in this scene yet. Tap any character card above to add them on stage.
                </p>
              ) : (
                <ul className="space-y-2">
                  {scene.characters.map((char) => {
                    const isSelected = char.id === selectedCharacterId;
                    const isSpeaker = scene.speakerId === char.id;
                    return (
                      <li
                        key={char.id}
                        className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border transition-colors ${
                          isSelected
                            ? 'bg-amber-500/10 border-amber-500/60'
                            : 'bg-[#161F33] border-white/[0.06] hover:border-white/[0.15]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectCharacter(char.id)}
                          className="flex-1 min-w-0 text-left flex items-center gap-2.5 cursor-pointer"
                        >
                          <CharacterAvatarBadge
                            archetype={char.archetype}
                            skinColor={char.skinColor}
                            hairColor={char.hairColor}
                            outfitColor={char.outfitColor}
                            accessory={char.accessory}
                            size={30}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-100 truncate">
                              {char.name}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {isSpeaker ? 'Speaking · ' : ''}
                              {char.pose} · {char.expression}
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onSetSpeaker(isSpeaker ? null : char.id)}
                            aria-label={
                              isSpeaker
                                ? `Mute speaker ${char.name}`
                                : `Set ${char.name} as speaker`
                            }
                            title={isSpeaker ? 'Active speaker' : 'Set as speaker'}
                            className={`p-1.5 rounded text-xs transition-colors cursor-pointer ${
                              isSpeaker
                                ? 'bg-amber-500 text-slate-950'
                                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
                            }`}
                          >
                            <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveCharacter(char.id)}
                            aria-label={`Remove ${char.name} from scene`}
                            className="p-1.5 rounded text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="pt-4 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={onOpenScriptImport}
                className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-[#161F33] hover:bg-[#1D2942] border border-white/[0.08] text-xs font-semibold text-amber-300 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Paste Full Ad / Story Script</span>
              </button>
            </div>
          </>
        )}

        {tab === 'backdrop' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-xs font-semibold text-slate-200 mb-2.5">
                Animated Cartoon Backdrops
              </h2>
              <div className="grid grid-cols-2 gap-2">
                {BACKDROPS.map((bg) => {
                  const active = !scene.customBackdropDataUrl && scene.backdrop === bg.id;
                  return (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => onChangeBackdrop(bg.id)}
                      className={`text-left rounded-lg overflow-hidden border transition-colors cursor-pointer ${
                        active
                          ? 'border-amber-500 ring-1 ring-amber-500/40'
                          : 'border-white/[0.08] hover:border-white/[0.2]'
                      }`}
                    >
                      <div
                        className="h-12 w-full"
                        style={{
                          background: `linear-gradient(180deg, ${bg.previewTop} 0%, ${bg.previewTop} 62%, ${bg.previewBottom} 62%, ${bg.previewBottom} 100%)`,
                        }}
                      />
                      <div className="px-2 py-1.5 bg-[#161F33] text-[11px] font-medium text-slate-200 truncate">
                        {bg.name}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-white/[0.08] space-y-2">
              <h2 className="text-xs font-semibold text-slate-200">Custom Backdrop Image</h2>
              <input
                ref={bgFileRef}
                type="file"
                accept="image/*"
                onChange={handleBackdropUpload}
                className="hidden"
                aria-label="Upload custom backdrop image"
              />
              <button
                type="button"
                onClick={() => bgFileRef.current?.click()}
                className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-[#161F33] hover:bg-[#1D2942] border border-white/[0.08] text-xs font-medium text-slate-200 transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Upload Image</span>
              </button>
              {scene.customBackdropDataUrl && (
                <button
                  type="button"
                  onClick={onClearCustomBackdrop}
                  className="w-full py-1.5 px-3 rounded-lg text-xs text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                >
                  Remove Custom Backdrop
                </button>
              )}
            </div>
          </div>
        )}

        {tab === 'audio' && (
          <div className="space-y-5">
            <div className="space-y-3">
              <h2 className="text-xs font-semibold text-slate-200">Scene Voiceover</h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Record your own voice or upload MP3/WAV for this scene. Voiceovers mix directly into
                your exported video.
              </p>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleToggleMicRecord}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    isRecording
                      ? 'bg-rose-600 hover:bg-rose-500 text-white'
                      : 'bg-[#161F33] hover:bg-[#1D2942] border border-white/[0.08] text-slate-100'
                  }`}
                >
                  {isRecording ? (
                    <>
                      <Square className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Stop</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Record</span>
                    </>
                  )}
                </button>

                <input
                  ref={audioFileRef}
                  type="file"
                  accept="audio/*"
                  onChange={handleAudioUpload}
                  className="hidden"
                  aria-label="Upload scene voiceover audio"
                />
                <button
                  type="button"
                  onClick={() => audioFileRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg bg-[#161F33] hover:bg-[#1D2942] border border-white/[0.08] text-xs font-semibold text-slate-100 transition-colors cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Upload</span>
                </button>
              </div>

              {micError && (
                <p role="alert" className="text-xs text-rose-400">
                  {micError}
                </p>
              )}

              {scene.audio?.dataUrl && (
                <div className="pt-2 space-y-2 border-t border-white/[0.08]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-200 truncate">
                      {scene.audio.fileName || 'Custom Voiceover'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateSceneAudio(undefined)}
                      aria-label="Remove scene voiceover"
                      className="text-slate-400 hover:text-rose-400 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <audio controls src={scene.audio.dataUrl} className="w-full h-8" />
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-white/[0.08] space-y-3">
              <h2 className="text-xs font-semibold text-slate-200">Episode Sound Mix</h2>

              <label className="flex items-center justify-between gap-3 text-xs text-slate-200 cursor-pointer">
                <span>AI Character Voices</span>
                <input
                  type="checkbox"
                  checked={project.voiceSynthEnabled}
                  onChange={(e) => onUpdateProjectAudio({ voiceSynthEnabled: e.target.checked })}
                  className="accent-amber-500 w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between gap-3 text-xs text-slate-200 cursor-pointer">
                <span>Background Melody</span>
                <input
                  type="checkbox"
                  checked={project.bgmEnabled}
                  onChange={(e) => onUpdateProjectAudio({ bgmEnabled: e.target.checked })}
                  className="accent-amber-500 w-4 h-4"
                />
              </label>

              <div>
                <label
                  htmlFor="bgm-mood-select"
                  className="block text-[11px] font-medium text-slate-400 mb-1"
                >
                  Music Mood
                </label>
                <select
                  id="bgm-mood-select"
                  value={project.bgmMood}
                  onChange={(e) =>
                    onUpdateProjectAudio({
                      bgmMood: e.target.value as CartoonProject['bgmMood'],
                    })
                  }
                  className="w-full px-2.5 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100"
                >
                  <option value="playful">Playful Cartoon</option>
                  <option value="adventure">Jungle Adventure</option>
                  <option value="calm">Bedtime Story</option>
                  <option value="mystery">Mystery Quest</option>
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                  <label htmlFor="bgm-volume">Music Volume</label>
                  <span className="font-mono-tabular">
                    {Math.round(project.bgmVolume * 100)}%
                  </span>
                </div>
                <input
                  id="bgm-volume"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={project.bgmVolume}
                  onChange={(e) =>
                    onUpdateProjectAudio({ bgmVolume: parseFloat(e.target.value) })
                  }
                  className="w-full accent-amber-500"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
