import { FlipHorizontal2 } from 'lucide-react';
import {
  ACCESSORY_OPTIONS,
  EXPRESSION_OPTIONS,
  HAIR_SWATCHES,
  OUTFIT_SWATCHES,
  POSE_OPTIONS,
  SKIN_SWATCHES,
} from '../data/presets';
import { sanitizeSceneDuration } from '../engine/timeline';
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
  onChangeTab: (tab: InspectorTab) => void;
  onUpdateScene: (patch: Partial<Scene>) => void;
  onUpdateCharacter: (charId: string, patch: Partial<SceneCharacter>) => void;
}

export function RightInspector({
  scene,
  selectedCharacter,
  inspectorTab,
  onChangeTab,
  onUpdateScene,
  onUpdateCharacter,
}: RightInspectorProps) {
  return (
    <aside
      aria-label="Inspector properties"
      className="w-full lg:w-[300px] shrink-0 bg-[#11192B] border-t lg:border-t-0 lg:border-l border-slate-800 flex flex-col overflow-hidden"
    >
      <div className="p-3 border-b border-slate-800">
        <div
          role="tablist"
          aria-label="Inspector sections"
          className="grid grid-cols-2 gap-1 p-1 bg-[#0B1120] rounded-lg border border-slate-800/80"
        >
          <button
            type="button"
            role="tab"
            aria-selected={inspectorTab === 'scene'}
            onClick={() => onChangeTab('scene')}
            className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              inspectorTab === 'scene'
                ? 'bg-slate-800 text-amber-400'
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
                ? 'bg-slate-800 text-amber-400'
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
                className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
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
                className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs font-mono-tabular text-slate-100 focus:outline-none focus:border-amber-500"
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
                        : 'bg-[#162036] border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800 space-y-3">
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
                  onChange={(e) => onUpdateScene({ speakerId: e.target.value || null })}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-slate-100"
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
                  className="w-full px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-slate-100 leading-relaxed focus:outline-none focus:border-amber-500 resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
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
                    className="w-full px-2 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-slate-100"
                  >
                    <option value="bubble">Bubble</option>
                    <option value="subtitle">Subtitle</option>
                    <option value="both">Both</option>
                    <option value="none">Hidden</option>
                  </select>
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
                    className="w-full px-2 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-slate-100"
                  >
                    <option value="boy">Kid Boy</option>
                    <option value="girl">Kid Girl</option>
                    <option value="funny">Funny High</option>
                    <option value="deep">Deep Hero</option>
                    <option value="robot">Robot</option>
                    <option value="none">Silent</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800 grid grid-cols-2 gap-2">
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
                  className="w-full px-2 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-slate-100"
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
                  className="w-full px-2 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-slate-100"
                >
                  <option value="cut">Cut</option>
                  <option value="fade">Crossfade</option>
                  <option value="slide">Slide</option>
                  <option value="iris">Cartoon Iris</option>
                </select>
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
                  className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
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
                      : 'bg-[#0B1120] border-slate-700 text-slate-300 hover:text-white'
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
                  className="w-full px-2.5 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-slate-100"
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
                  className="w-full px-2.5 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-slate-100"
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
                className="w-full px-2.5 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-slate-100"
              >
                {ACCESSORY_OPTIONS.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Color Swatches */}
            <div className="pt-3 border-t border-slate-800 space-y-3">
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
                          : 'border-slate-900'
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
                          : 'border-slate-900'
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
                          : 'border-slate-900'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Position, Scale & Walk Path */}
            <div className="pt-3 border-t border-slate-800 space-y-3">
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
