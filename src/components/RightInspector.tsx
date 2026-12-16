import { useEffect, useRef, useState } from 'react';
import {
  FlipHorizontal2,
  Loader2,
  Mic,
  Play,
  Square,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  ACCESSORY_OPTIONS,
  EXPRESSION_OPTIONS,
  HAIR_SWATCHES,
  OUTFIT_SWATCHES,
  POSE_OPTIONS,
  SKIN_SWATCHES,
} from '../data/presets';
import { estimateMinimumDialogueDuration } from '../engine/dialogueLayout';
import { sanitizeSceneDuration } from '../engine/timeline';
import { getDefaultVoiceStyleForArchetype } from '../engine/voiceProfiles';
import {
  getSceneVoiceProfile,
  hasCustomUploadedVoice,
  hasMatchingGeneratedVoice,
} from '../engine/voiceService';
import type {
  CameraMotion,
  CharacterAccessory,
  CharacterExpression,
  CharacterPose,
  Scene,
  SceneCharacter,
  SceneTransition,
  SubtitleMode,
  VoiceStyle,
} from '../types/studio';

export type InspectorTab = 'scene' | 'character';

interface RightInspectorProps {
  scene: Scene;
  selectedCharacter: SceneCharacter | null;
  inspectorTab: InspectorTab;
  isGeneratingVoice: boolean;
  voiceError: string | null;
  onChangeTab: (tab: InspectorTab) => void;
  onUpdateScene: (patch: Partial<Scene>) => void;
  onUpdateCharacter: (charId: string, patch: Partial<SceneCharacter>) => void;
  onGenerateSceneVoice: (force?: boolean) => void;
  onPlaySceneVoice: () => void;
  onClearSceneVoice: () => void;
  onAttachCustomVoiceover: (dataUrl: string, fileName: string) => void;
}

export function RightInspector({
  scene,
  selectedCharacter,
  inspectorTab,
  isGeneratingVoice,
  voiceError,
  onChangeTab,
  onUpdateScene,
  onUpdateCharacter,
  onGenerateSceneVoice,
  onPlaySceneVoice,
  onClearSceneVoice,
  onAttachCustomVoiceover,
}: RightInspectorProps) {
  const voiceProfile = getSceneVoiceProfile(scene);
  const customVoiceAttached = hasCustomUploadedVoice(scene);
  const aiVoiceReady = hasMatchingGeneratedVoice(scene);
  const hasPlayableVoice = customVoiceAttached || aiVoiceReady || Boolean(scene.audio?.voiceSignature);
  const canGenerateVoice = Boolean(scene.dialogue.trim()) && scene.voiceStyle !== 'none';

  const [voiceMode, setVoiceMode] = useState<'ai' | 'custom'>(
    customVoiceAttached ? 'custom' : 'ai'
  );
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<BlobPart[]>([]);
  const audioUploadRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setVoiceMode(customVoiceAttached ? 'custom' : 'ai');
    setMicError(null);
  }, [scene.id, customVoiceAttached]);

  useEffect(() => {
    if (!isRecording) {
      setRecordSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setRecordSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRecording]);

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore cleanup errors
        }
      }
    };
  }, []);

  const handleCustomAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMicError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onAttachCustomVoiceover(reader.result, file.name);
        setVoiceMode('custom');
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
      setMicError('Microphone recording is unavailable in this browser. You can upload an MP3/WAV file instead.');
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
            setVoiceMode('custom');
          }
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setMicError('Microphone permission denied. Allow mic access or upload an MP3/WAV voiceover.');
    }
  };

  const recommendedMinDuration = estimateMinimumDialogueDuration(
    scene.dialogue,
    scene.audio?.durationSec
  );
  const needsMoreTime = recommendedMinDuration > scene.duration + 0.1;

  return (
    <aside
      aria-label="Inspector properties"
      className="w-full lg:w-[308px] shrink-0 bg-[#101624] border-t lg:border-t-0 lg:border-l border-white/[0.08] flex flex-col overflow-hidden"
    >
      <div className="p-3 border-b border-white/[0.08]">
        <div
          role="tablist"
          aria-label="Inspector sections"
          className="grid grid-cols-2 gap-1 p-1 bg-[#090D16] rounded-lg border border-white/[0.06]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={inspectorTab === 'scene'}
            onClick={() => onChangeTab('scene')}
            className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              inspectorTab === 'scene'
                ? 'bg-[#1A243A] text-amber-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Scene Settings
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={inspectorTab === 'character'}
            onClick={() => onChangeTab('character')}
            className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              inspectorTab === 'character'
                ? 'bg-[#1A243A] text-amber-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Character
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {inspectorTab === 'scene' ? (
          <>
            <div>
              <label
                htmlFor="scene-title-input"
                className="block text-[11px] font-medium text-slate-400 mb-1"
              >
                Scene Title
              </label>
              <input
                id="scene-title-input"
                type="text"
                value={scene.title}
                onChange={(e) => onUpdateScene({ title: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="scene-duration-input"
                  className="text-[11px] font-medium text-slate-400"
                >
                  Duration (seconds)
                </label>
                <span className="text-[11px] text-slate-500">No upper limit</span>
              </div>
              <input
                id="scene-duration-input"
                type="number"
                min={0.5}
                step={0.5}
                value={scene.duration}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  if (!Number.isNaN(val)) {
                    onUpdateScene({ duration: sanitizeSceneDuration(val) });
                  }
                }}
                className="w-full px-3 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs font-mono-tabular text-slate-100 focus:outline-none focus:border-amber-500"
              />
              <div className="grid grid-cols-4 gap-1.5 mt-2">
                {[
                  { label: '5s', val: 5 },
                  { label: '15s', val: 15 },
                  { label: '60s', val: 60 },
                  { label: '5m', val: 300 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => onUpdateScene({ duration: preset.val })}
                    className={`py-1 text-[11px] font-mono-tabular rounded border transition-colors cursor-pointer ${
                      scene.duration === preset.val
                        ? 'bg-amber-500/15 border-amber-500 text-amber-300'
                        : 'bg-[#161F33] border-white/[0.06] text-slate-300 hover:border-white/[0.2]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-white/[0.08] space-y-3">
              <div>
                <label
                  htmlFor="scene-speaker-select"
                  className="block text-[11px] font-medium text-slate-400 mb-1"
                >
                  Speaking Character (Lip-Sync)
                </label>
                <select
                  id="scene-speaker-select"
                  value={scene.speakerId ?? ''}
                  onChange={(e) => {
                    const nextSpeakerId = e.target.value || null;
                    const nextSpeaker = scene.characters.find((c) => c.id === nextSpeakerId);
                    onUpdateScene({
                      speakerId: nextSpeakerId,
                      ...(nextSpeaker
                        ? { voiceStyle: getDefaultVoiceStyleForArchetype(nextSpeaker.archetype) }
                        : {}),
                    });
                  }}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100"
                >
                  <option value="">Narrator (No Lip-Sync)</option>
                  {scene.characters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="scene-dialogue-input"
                  className="block text-[11px] font-medium text-slate-400 mb-1"
                >
                  Dialogue / Caption (Hindi / English)
                </label>
                <textarea
                  id="scene-dialogue-input"
                  rows={3}
                  value={scene.dialogue}
                  onChange={(e) => onUpdateScene({ dialogue: e.target.value })}
                  placeholder="Write what the character says in this scene..."
                  className="w-full px-3 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100 leading-relaxed focus:outline-none focus:border-amber-500 resize-none"
                />
                {needsMoreTime && (
                  <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-amber-300">
                      Full dialogue needs ~{recommendedMinDuration.toFixed(1)}s
                    </span>
                    <button
                      type="button"
                      data-testid="autofit-duration-btn"
                      onClick={() => onUpdateScene({ duration: recommendedMinDuration })}
                      className="text-amber-400 hover:text-amber-300 font-semibold underline underline-offset-2 cursor-pointer"
                    >
                      Auto-Fit ({recommendedMinDuration.toFixed(1)}s)
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="scene-voice-style"
                  className="block text-[11px] font-medium text-slate-400 mb-1"
                >
                  Cartoon Voice
                </label>
                <select
                  id="scene-voice-style"
                  value={scene.voiceStyle}
                  onChange={(e) =>
                    onUpdateScene({ voiceStyle: e.target.value as VoiceStyle })
                  }
                  className="w-full px-2.5 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100"
                >
                  <option value="boy">Kid Boy</option>
                  <option value="girl">Kid Girl</option>
                  <option value="woman">Woman (Saas / Dadi / Bahu)</option>
                  <option value="man">Man (Sasur / Papa / Host)</option>
                  <option value="funny">Funny High</option>
                  <option value="deep">Deep Elder / Hero</option>
                  <option value="robot">Robot</option>
                  <option value="none">Silent</option>
                </select>
              </div>

              {/* Clean Voice Source Section (Flat Single Elevation, No Nested Cards) */}
              <div className="pt-3 border-t border-white/[0.08] space-y-2.5">
                <div
                  role="tablist"
                  aria-label="Scene voice source"
                  className="grid grid-cols-2 gap-1 p-0.5 bg-[#090D16] rounded-md border border-white/[0.06]"
                >
                  <button
                    type="button"
                    role="tab"
                    data-testid="voice-mode-ai"
                    aria-selected={voiceMode === 'ai'}
                    onClick={() => setVoiceMode('ai')}
                    className={`py-1.5 px-2 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                      voiceMode === 'ai'
                        ? 'bg-[#1A243A] text-amber-400'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    AI Voice
                  </button>
                  <button
                    type="button"
                    role="tab"
                    data-testid="voice-mode-custom"
                    aria-selected={voiceMode === 'custom'}
                    onClick={() => setVoiceMode('custom')}
                    className={`py-1.5 px-2 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                      voiceMode === 'custom'
                        ? 'bg-[#1A243A] text-amber-400'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    My Voiceover
                  </button>
                </div>

                {voiceMode === 'ai' ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-300 truncate">
                        <Volume2 className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          {voiceProfile ? voiceProfile.label : 'Voice Silent'}
                        </span>
                      </span>
                      {aiVoiceReady && (
                        <span className="font-mono-tabular text-emerald-400 shrink-0">
                          Ready{scene.audio?.durationSec ? ` · ${scene.audio.durationSec.toFixed(1)}s` : ''}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-testid="generate-voice-btn"
                        disabled={!canGenerateVoice || isGeneratingVoice}
                        onClick={() => onGenerateSceneVoice(aiVoiceReady || customVoiceAttached)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        {isGeneratingVoice ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                            <span>Generating Voice...</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {aiVoiceReady ? 'Regenerate AI Voice' : 'Generate AI Voice'}
                            </span>
                          </>
                        )}
                      </button>

                      {hasPlayableVoice && (
                        <button
                          type="button"
                          data-testid="play-voice-btn"
                          onClick={onPlaySceneVoice}
                          aria-label="Play character voice"
                          title="Play character voice"
                          className="p-2 rounded-lg bg-[#161F33] hover:bg-[#1D2942] border border-white/[0.08] text-amber-400 transition-colors cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}

                      {scene.audio && (
                        <button
                          type="button"
                          onClick={onClearSceneVoice}
                          aria-label="Clear scene voice"
                          title="Clear scene voice"
                          className="p-2 rounded-lg bg-[#161F33] hover:bg-rose-500/20 border border-white/[0.08] text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    {voiceError && (
                      <p role="alert" className="text-[11px] text-rose-400 leading-snug">
                        {voiceError}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        data-testid="record-voiceover-btn"
                        onClick={handleToggleMicRecord}
                        className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          isRecording
                            ? 'bg-rose-600 hover:bg-rose-500 text-white'
                            : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                        }`}
                      >
                        {isRecording ? (
                          <>
                            <Square className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Stop ({recordSeconds}s)</span>
                          </>
                        ) : (
                          <>
                            <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Record Mic</span>
                          </>
                        )}
                      </button>

                      <input
                        ref={audioUploadRef}
                        type="file"
                        accept="audio/*"
                        onChange={handleCustomAudioUpload}
                        className="hidden"
                        aria-label="Upload my voiceover audio"
                      />
                      <button
                        type="button"
                        data-testid="upload-voiceover-btn"
                        onClick={() => audioUploadRef.current?.click()}
                        className="inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg bg-[#161F33] hover:bg-[#1D2942] border border-white/[0.08] text-slate-100 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Upload Audio</span>
                      </button>
                    </div>

                    <p className="text-[11px] text-slate-400 leading-snug">
                      Auto-fits scene length so your voiceover never cuts off.
                    </p>

                    {micError && (
                      <p role="alert" className="text-[11px] text-rose-400 leading-snug">
                        {micError}
                      </p>
                    )}

                    {customVoiceAttached && scene.audio?.dataUrl && (
                      <div className="pt-2 border-t border-white/[0.08] space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-emerald-400 font-medium truncate">
                            {scene.audio.fileName || 'My Voiceover'}
                            {scene.audio.durationSec
                              ? ` · ${scene.audio.durationSec.toFixed(1)}s`
                              : ''}
                          </span>
                          <button
                            type="button"
                            onClick={onClearSceneVoice}
                            aria-label="Remove my voiceover"
                            className="text-slate-400 hover:text-rose-400 p-0.5 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                        <audio controls src={scene.audio.dataUrl} className="w-full h-7" />
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-white/[0.08] space-y-3">
              <div>
                <label
                  htmlFor="scene-subtitle-mode"
                  className="block text-[11px] font-medium text-slate-400 mb-1"
                >
                  Text Display
                </label>
                <select
                  id="scene-subtitle-mode"
                  value={scene.subtitleMode}
                  onChange={(e) =>
                    onUpdateScene({ subtitleMode: e.target.value as SubtitleMode })
                  }
                  className="w-full px-2.5 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100"
                >
                  <option value="bubble">Speech Bubble</option>
                  <option value="subtitle">Bottom Subtitle</option>
                  <option value="both">Bubble & Subtitle</option>
                  <option value="none">Hidden</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="scene-camera-select"
                    className="block text-[11px] font-medium text-slate-400 mb-1"
                  >
                    Camera Motion
                  </label>
                  <select
                    id="scene-camera-select"
                    value={scene.cameraMotion}
                    onChange={(e) =>
                      onUpdateScene({ cameraMotion: e.target.value as CameraMotion })
                    }
                    className="w-full px-2 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100"
                  >
                    <option value="static">Static</option>
                    <option value="zoom-in">Slow Zoom In</option>
                    <option value="zoom-out">Slow Zoom Out</option>
                    <option value="pan-right">Pan Right</option>
                    <option value="pan-left">Pan Left</option>
                    <option value="focus-speaker">Focus Speaker</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="scene-transition-select"
                    className="block text-[11px] font-medium text-slate-400 mb-1"
                  >
                    Transition In
                  </label>
                  <select
                    id="scene-transition-select"
                    value={scene.transition}
                    onChange={(e) =>
                      onUpdateScene({ transition: e.target.value as SceneTransition })
                    }
                    className="w-full px-2 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100"
                  >
                    <option value="cut">Cut</option>
                    <option value="fade">Crossfade</option>
                    <option value="slide">Slide</option>
                    <option value="iris">Cartoon Iris</option>
                  </select>
                </div>
              </div>
            </div>
          </>
        ) : !selectedCharacter ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-xs font-medium text-slate-300">No character selected</p>
            <p className="text-xs text-slate-400 leading-relaxed">
              Click any character on the canvas stage or in the Cast panel to customize their pose,
              expression, colors, and walking motion.
            </p>
          </div>
        ) : (
          <>
            <div>
              <label
                htmlFor="char-name-input"
                className="block text-[11px] font-medium text-slate-400 mb-1"
              >
                Character Name
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="char-name-input"
                  type="text"
                  value={selectedCharacter.name}
                  onChange={(e) =>
                    onUpdateCharacter(selectedCharacter.id, { name: e.target.value })
                  }
                  className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                />
                <button
                  type="button"
                  onClick={() =>
                    onUpdateCharacter(selectedCharacter.id, {
                      flipX: !selectedCharacter.flipX,
                    })
                  }
                  aria-label="Flip character direction"
                  title="Flip direction"
                  className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                    selectedCharacter.flipX
                      ? 'bg-amber-500/15 border-amber-500 text-amber-400'
                      : 'bg-[#090D16] border-white/[0.1] text-slate-300 hover:text-white'
                  }`}
                >
                  <FlipHorizontal2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="char-pose-select"
                  className="block text-[11px] font-medium text-slate-400 mb-1"
                >
                  Animation Pose
                </label>
                <select
                  id="char-pose-select"
                  value={selectedCharacter.pose}
                  onChange={(e) =>
                    onUpdateCharacter(selectedCharacter.id, {
                      pose: e.target.value as CharacterPose,
                    })
                  }
                  className="w-full px-2.5 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100"
                >
                  {POSE_OPTIONS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="char-expression-select"
                  className="block text-[11px] font-medium text-slate-400 mb-1"
                >
                  Expression
                </label>
                <select
                  id="char-expression-select"
                  value={selectedCharacter.expression}
                  onChange={(e) =>
                    onUpdateCharacter(selectedCharacter.id, {
                      expression: e.target.value as CharacterExpression,
                    })
                  }
                  className="w-full px-2.5 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100"
                >
                  {EXPRESSION_OPTIONS.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="char-accessory-select"
                className="block text-[11px] font-medium text-slate-400 mb-1"
              >
                Accessory
              </label>
              <select
                id="char-accessory-select"
                value={selectedCharacter.accessory}
                onChange={(e) =>
                  onUpdateCharacter(selectedCharacter.id, {
                    accessory: e.target.value as CharacterAccessory,
                  })
                }
                className="w-full px-2.5 py-2 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100"
              >
                {ACCESSORY_OPTIONS.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Color Swatches */}
            <div className="pt-4 border-t border-white/[0.08] space-y-3">
              <div>
                <span className="block text-[11px] font-medium text-slate-400 mb-1.5">
                  Outfit Color
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {OUTFIT_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Set outfit color ${hex}`}
                      onClick={() =>
                        onUpdateCharacter(selectedCharacter.id, { outfitColor: hex })
                      }
                      className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                        selectedCharacter.outfitColor === hex
                          ? 'border-amber-400 scale-110'
                          : 'border-[#090D16]'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-[11px] font-medium text-slate-400 mb-1.5">
                  Hair / Fur Color
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {HAIR_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Set hair color ${hex}`}
                      onClick={() =>
                        onUpdateCharacter(selectedCharacter.id, { hairColor: hex })
                      }
                      className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                        selectedCharacter.hairColor === hex
                          ? 'border-amber-400 scale-110'
                          : 'border-[#090D16]'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-[11px] font-medium text-slate-400 mb-1.5">
                  Skin Tone
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {SKIN_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Set skin tone ${hex}`}
                      onClick={() =>
                        onUpdateCharacter(selectedCharacter.id, { skinColor: hex })
                      }
                      className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                        selectedCharacter.skinColor === hex
                          ? 'border-amber-400 scale-110'
                          : 'border-[#090D16]'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Position, Scale & Walk Path */}
            <div className="pt-4 border-t border-white/[0.08] space-y-3">
              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                  <label htmlFor="char-scale-slider">Size Scale</label>
                  <span className="font-mono-tabular">
                    {Math.round(selectedCharacter.scale * 100)}%
                  </span>
                </div>
                <input
                  id="char-scale-slider"
                  type="range"
                  min={0.6}
                  max={1.45}
                  step={0.05}
                  value={selectedCharacter.scale}
                  onChange={(e) =>
                    onUpdateCharacter(selectedCharacter.id, {
                      scale: parseFloat(e.target.value),
                    })
                  }
                  className="w-full accent-amber-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                  <label htmlFor="char-start-x">Start Position X</label>
                  <span className="font-mono-tabular">{selectedCharacter.x}%</span>
                </div>
                <input
                  id="char-start-x"
                  type="range"
                  min={8}
                  max={92}
                  value={selectedCharacter.x}
                  onChange={(e) =>
                    onUpdateCharacter(selectedCharacter.id, {
                      x: parseInt(e.target.value, 10),
                    })
                  }
                  className="w-full accent-amber-500"
                />
              </div>

              <div className="space-y-2">
                <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                  <span>Move Across Scene</span>
                  <input
                    type="checkbox"
                    checked={typeof selectedCharacter.targetX === 'number'}
                    onChange={(e) =>
                      onUpdateCharacter(selectedCharacter.id, {
                        targetX: e.target.checked
                          ? Math.min(88, selectedCharacter.x + 25)
                          : undefined,
                      })
                    }
                    className="accent-amber-500 w-4 h-4"
                  />
                </label>
                {typeof selectedCharacter.targetX === 'number' && (
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                      <label htmlFor="char-end-x">End Position X</label>
                      <span className="font-mono-tabular">{selectedCharacter.targetX}%</span>
                    </div>
                    <input
                      id="char-end-x"
                      type="range"
                      min={8}
                      max={92}
                      value={selectedCharacter.targetX}
                      onChange={(e) =>
                        onUpdateCharacter(selectedCharacter.id, {
                          targetX: parseInt(e.target.value, 10),
                        })
                      }
                      className="w-full accent-amber-500"
                    />
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
