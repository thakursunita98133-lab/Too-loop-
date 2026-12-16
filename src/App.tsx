import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminDashboardView } from './components/AdminDashboardView';
import { AuthModal } from './components/AuthModal';
import { ExportModal } from './components/ExportModal';
import { LeftPanel } from './components/LeftPanel';
import { PlansView } from './components/PlansView';
import { ProjectsView } from './components/ProjectsView';
import { RightInspector, type InspectorTab } from './components/RightInspector';
import { ScriptImportView } from './components/ScriptImportView';
import { StageViewport } from './components/StageViewport';
import { TimelineStrip } from './components/TimelineStrip';
import { TopBar, type StudioView } from './components/TopBar';
import { useAuth } from './context/AuthContext';
import {
  createCharacterFromPreset,
  makeId,
} from './data/presets';
import { measureAudioDataUrlDuration } from './engine/audioDuration';
import { StudioAudioEngine } from './engine/audioEngine';
import {
  loadActiveProjectId,
  loadSavedProjects,
  saveActiveProjectId,
  saveAllProjects,
} from './engine/storage';
import {
  createBlankScene,
  deleteSceneAt,
  duplicateSceneAt,
  getSceneStartTimes,
  getTotalDuration,
  reorderScene,
  resolveTimeToScene,
} from './engine/timeline';
import {
  computeAutoFitDuration,
  getDefaultVoiceStyleForArchetype,
} from './engine/voiceProfiles';
import {
  buildSceneAudioFromClip,
  generateSceneVoice,
  getCachedSceneVoice,
  hasCustomUploadedVoice,
  sceneNeedsVoiceGeneration,
  type GeneratedVoiceClip,
} from './engine/voiceService';
import type {
  AspectRatio,
  BackdropId,
  CartoonProject,
  CharacterPreset,
  RenderStyle,
  Scene,
  SceneCharacter,
} from './types/studio';

export default function App() {
  const { isAdmin } = useAuth();
  const [projects, setProjects] = useState<CartoonProject[]>(() => loadSavedProjects());
  const [activeProjectId, setActiveProjectId] = useState<string>(() =>
    loadActiveProjectId(loadSavedProjects())
  );
  const [activeView, setActiveView] = useState<StudioView>('studio');
  const [isExportOpen, setIsExportOpen] = useState(false);

  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPreparingPlaybackVoice, setIsPreparingPlaybackVoice] = useState(false);
  const [loopEnabled, setLoopEnabled] = useState(true);
  const [selectedCharacterId, setSelectedCharacterId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('scene');
  const [generatingVoiceSceneId, setGeneratingVoiceSceneId] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceAllProgress, setVoiceAllProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);

  const audioEngineRef = useRef<StudioAudioEngine | null>(null);
  const lastPlayedSceneIdRef = useRef<string | null>(null);
  const totalDurationRef = useRef<number>(0);
  const loopEnabledRef = useRef<boolean>(true);
  const projectRef = useRef<CartoonProject | null>(null);

  const project = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0],
    [projects, activeProjectId]
  );

  // Persist projects to localStorage automatically
  useEffect(() => {
    saveAllProjects(projects);
  }, [projects]);

  useEffect(() => {
    saveActiveProjectId(project.id);
  }, [project.id]);

  const totalDuration = useMemo(() => getTotalDuration(project.scenes), [project.scenes]);
  const sceneStarts = useMemo(() => getSceneStartTimes(project.scenes), [project.scenes]);
  const lookup = useMemo(
    () => resolveTimeToScene(project.scenes, currentTime),
    [project.scenes, currentTime]
  );

  totalDurationRef.current = totalDuration;
  loopEnabledRef.current = loopEnabled;
  projectRef.current = project;

  const activeSceneIndex = lookup?.sceneIndex ?? 0;
  const activeScene = project.scenes[activeSceneIndex] ?? project.scenes[0];

  const selectedCharacter = useMemo(
    () => activeScene.characters.find((c) => c.id === selectedCharacterId) ?? null,
    [activeScene.characters, selectedCharacterId]
  );

  const updateActiveProject = useCallback(
    (updater: (prev: CartoonProject) => CartoonProject) => {
      setProjects((prevList) =>
        prevList.map((p) =>
          p.id === project.id ? { ...updater(p), updatedAt: Date.now() } : p
        )
      );
    },
    [project.id]
  );

  const updateActiveScene = useCallback(
    (patch: Partial<Scene>) => {
      updateActiveProject((prev) => ({
        ...prev,
        scenes: prev.scenes.map((s, idx) =>
          idx === activeSceneIndex ? { ...s, ...patch } : s
        ),
      }));
    },
    [activeSceneIndex, updateActiveProject]
  );

  const attachGeneratedClipToScene = useCallback(
    (sceneId: string, clip: GeneratedVoiceClip) => {
      updateActiveProject((prev) => ({
        ...prev,
        scenes: prev.scenes.map((s) =>
          s.id === sceneId
            ? {
                ...s,
                duration: computeAutoFitDuration(s.duration, clip.durationSec),
                audio: buildSceneAudioFromClip(clip, s.audio?.volume ?? 1),
              }
            : s
        ),
      }));
    },
    [updateActiveProject]
  );

  // Real-time animation loop when playing.
  // IMPORTANT: Uses refs for totalDuration/loopEnabled so auto-fitting a scene's duration
  // after AI voice generation NEVER tears down the loop or cancels the speaking character!
  useEffect(() => {
    if (!isPlaying) {
      audioEngineRef.current?.stopAll();
      lastPlayedSceneIdRef.current = null;
      return;
    }

    if (!audioEngineRef.current) {
      audioEngineRef.current = new StudioAudioEngine();
    }

    let rafId = 0;
    let lastTimestamp = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.1, (now - lastTimestamp) / 1000);
      lastTimestamp = now;

      setCurrentTime((prev) => {
        const next = prev + dt;
        const currentTotal = totalDurationRef.current;
        if (next >= currentTotal) {
          if (loopEnabledRef.current) {
            lastPlayedSceneIdRef.current = null;
            return 0;
          }
          setIsPlaying(false);
          return currentTotal;
        }
        return next;
      });

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
      audioEngineRef.current?.stopAll();
      lastPlayedSceneIdRef.current = null;
    };
  }, [isPlaying]);

  // Manage BGM independently from scene voices so changing music settings never cuts off speech
  useEffect(() => {
    if (!isPlaying) return;
    if (!audioEngineRef.current) {
      audioEngineRef.current = new StudioAudioEngine();
    }
    if (project.bgmEnabled) {
      audioEngineRef.current.startBgm(project.bgmMood, project.bgmVolume, {
        toSpeakers: true,
        toStream: false,
      });
    } else {
      audioEngineRef.current.stopBgm();
    }
    return () => {
      audioEngineRef.current?.stopBgm();
    };
  }, [isPlaying, project.bgmEnabled, project.bgmMood, project.bgmVolume]);

  // Trigger scene voiceover / AI character voice whenever playback enters a new scene
  const activeSceneId = activeScene?.id ?? null;
  useEffect(() => {
    if (!isPlaying || !activeSceneId) return;
    if (lastPlayedSceneIdRef.current === activeSceneId) return;
    lastPlayedSceneIdRef.current = activeSceneId;

    const currentProject = projectRef.current;
    if (!currentProject) return;
    const sceneIdx = currentProject.scenes.findIndex((s) => s.id === activeSceneId);
    const sceneToPlay = sceneIdx >= 0 ? currentProject.scenes[sceneIdx] : null;
    if (!sceneToPlay) return;

    if (!audioEngineRef.current) {
      audioEngineRef.current = new StudioAudioEngine();
    }
    void audioEngineRef.current.playSceneAudio(sceneToPlay, {
      toSpeakers: true,
      toStream: false,
      useBrowserTts: true,
      voiceSynthEnabled: currentProject.voiceSynthEnabled,
      autoGenerateAiVoice: true,
      onVoiceGenerated: attachGeneratedClipToScene,
      onVoiceError: (msg) => setVoiceError(msg),
    });

    // Prefetch the next scene's AI voice in background so transitions start at 0.0s with no cutoff
    const nextScene = currentProject.scenes[sceneIdx + 1];
    if (currentProject.voiceSynthEnabled && nextScene && sceneNeedsVoiceGeneration(nextScene)) {
      void generateSceneVoice(nextScene)
        .then((clip) => attachGeneratedClipToScene(nextScene.id, clip))
        .catch(() => {});
    }
  }, [isPlaying, activeSceneId, project.voiceSynthEnabled, attachGeneratedClipToScene]);

  // Spacebar toggles play/pause when not typing in form controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeView !== 'studio' || isExportOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        void handleTogglePlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const jumpToScene = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(project.scenes.length - 1, index));
      const starts = getSceneStartTimes(project.scenes);
      setCurrentTime((starts[clamped] ?? 0) + 0.01);
      setSelectedCharacterId(null);
    },
    [project.scenes]
  );

  const handleTogglePlay = async () => {
    if (isPreparingPlaybackVoice) return;
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }

    // Unlock Web Audio synchronously inside user tap gesture (essential on Android/iOS)
    if (!audioEngineRef.current) {
      audioEngineRef.current = new StudioAudioEngine();
    }
    audioEngineRef.current.unlock();
    setVoiceError(null);

    const startTime = currentTime >= totalDuration - 0.05 ? 0 : currentTime;
    if (startTime === 0 && currentTime !== 0) {
      setCurrentTime(0);
    }

    const startScene = resolveTimeToScene(project.scenes, startTime)?.scene ?? activeScene;

    // Preload the starting scene's AI character voice BEFORE starting the timer so
    // the character begins speaking at 00:00.0 instead of playing music-only while loading!
    if (project.voiceSynthEnabled && startScene && sceneNeedsVoiceGeneration(startScene)) {
      setIsPreparingPlaybackVoice(true);
      try {
        const clip = await generateSceneVoice(startScene);
        attachGeneratedClipToScene(startScene.id, clip);
      } catch (err) {
        setVoiceError(
          err instanceof Error ? err.message : 'Unable to generate character voice.'
        );
      } finally {
        setIsPreparingPlaybackVoice(false);
      }
    }

    setIsPlaying(true);
  };

  const handleGenerateSceneVoice = async (force = false) => {
    if (!activeScene) return;
    setVoiceError(null);
    setGeneratingVoiceSceneId(activeScene.id);
    try {
      const clip = await generateSceneVoice(activeScene, { force });
      attachGeneratedClipToScene(activeScene.id, clip);
      if (!audioEngineRef.current) {
        audioEngineRef.current = new StudioAudioEngine();
      }
      await audioEngineRef.current.playClipPreview(clip.dataUrl, activeScene.audio?.volume ?? 1);
    } catch (err) {
      setVoiceError(
        err instanceof Error ? err.message : 'Unable to generate character voice right now.'
      );
    } finally {
      setGeneratingVoiceSceneId(null);
    }
  };

  const handleAttachCustomVoiceover = async (dataUrl: string, fileName: string) => {
    if (!activeScene) return;
    const targetSceneId = activeScene.id;
    setVoiceError(null);
    const measuredSec = await measureAudioDataUrlDuration(dataUrl);
    updateActiveProject((prev) => ({
      ...prev,
      scenes: prev.scenes.map((s) =>
        s.id === targetSceneId
          ? {
              ...s,
              duration:
                measuredSec > 0 ? computeAutoFitDuration(s.duration, measuredSec) : s.duration,
              audio: {
                dataUrl,
                fileName,
                durationSec: measuredSec > 0 ? measuredSec : undefined,
                volume: s.audio?.volume ?? 1,
                isGeneratedVoice: false,
              },
            }
          : s
      ),
    }));
  };

  const handlePlaySceneVoice = async () => {
    if (!activeScene) return;
    setVoiceError(null);
    if (!audioEngineRef.current) {
      audioEngineRef.current = new StudioAudioEngine();
    }
    if (hasCustomUploadedVoice(activeScene) && activeScene.audio?.dataUrl) {
      await audioEngineRef.current.playClipPreview(
        activeScene.audio.dataUrl,
        activeScene.audio.volume ?? 1
      );
      return;
    }
    const cached = await getCachedSceneVoice(activeScene);
    if (cached) {
      if (!activeScene.audio?.dataUrl) {
        attachGeneratedClipToScene(activeScene.id, cached);
      }
      await audioEngineRef.current.playClipPreview(
        cached.dataUrl,
        activeScene.audio?.volume ?? 1
      );
      return;
    }
    await handleGenerateSceneVoice(false);
  };

  const handleGenerateAllVoices = async () => {
    if (voiceAllProgress) return;
    setVoiceError(null);
    const targets = project.scenes.filter((s) => sceneNeedsVoiceGeneration(s));
    if (targets.length === 0) {
      return;
    }
    setVoiceAllProgress({ current: 0, total: targets.length });
    try {
      for (let i = 0; i < targets.length; i += 1) {
        const scene = targets[i];
        setVoiceAllProgress({ current: i + 1, total: targets.length });
        const clip = await generateSceneVoice(scene);
        attachGeneratedClipToScene(scene.id, clip);
      }
    } catch (err) {
      setVoiceError(
        err instanceof Error ? err.message : 'Stopped generating voices due to an error.'
      );
    } finally {
      setVoiceAllProgress(null);
    }
  };

  const handleAddCharacter = (preset: CharacterPreset, customName?: string) => {
    const offsetX = 24 + ((activeScene.characters.length * 18) % 58);
    const newChar = createCharacterFromPreset(preset, {
      name: customName?.trim() || preset.defaultName,
      x: offsetX,
      y: 84,
      flipX: offsetX > 52,
    });
    updateActiveScene({
      characters: [...activeScene.characters, newChar],
      speakerId: activeScene.speakerId ?? newChar.id,
    });
    setSelectedCharacterId(newChar.id);
    setInspectorTab('character');
  };

  const handleRemoveCharacter = (charId: string) => {
    const remaining = activeScene.characters.filter((c) => c.id !== charId);
    updateActiveScene({
      characters: remaining,
      speakerId:
        activeScene.speakerId === charId ? (remaining[0]?.id ?? null) : activeScene.speakerId,
    });
    if (selectedCharacterId === charId) {
      setSelectedCharacterId(null);
    }
  };

  const handleUpdateCharacter = (charId: string, patch: Partial<SceneCharacter>) => {
    updateActiveScene({
      characters: activeScene.characters.map((c) =>
        c.id === charId ? { ...c, ...patch } : c
      ),
    });
  };

  const handleAddScene = () => {
    setIsPlaying(false);
    const newScene = createBlankScene(project.scenes.length + 1, activeScene);
    const nextScenes = [...project.scenes, newScene];
    const starts = getSceneStartTimes(nextScenes);
    updateActiveProject((prev) => ({ ...prev, scenes: nextScenes }));
    setCurrentTime((starts[nextScenes.length - 1] ?? 0) + 0.01);
    setSelectedCharacterId(null);
    setInspectorTab('scene');
  };

  const handleDuplicateScene = () => {
    setIsPlaying(false);
    const { scenes: nextScenes, insertedIndex } = duplicateSceneAt(
      project.scenes,
      activeSceneIndex
    );
    const starts = getSceneStartTimes(nextScenes);
    updateActiveProject((prev) => ({ ...prev, scenes: nextScenes }));
    setCurrentTime((starts[insertedIndex] ?? 0) + 0.01);
  };

  const handleDeleteScene = () => {
    if (project.scenes.length <= 1) return;
    setIsPlaying(false);
    const { scenes: nextScenes, nextActiveIndex } = deleteSceneAt(
      project.scenes,
      activeSceneIndex
    );
    const starts = getSceneStartTimes(nextScenes);
    updateActiveProject((prev) => ({ ...prev, scenes: nextScenes }));
    setCurrentTime((starts[nextActiveIndex] ?? 0) + 0.01);
    setSelectedCharacterId(null);
  };

  const handleMoveScene = (fromIndex: number, toIndex: number) => {
    const reordered = reorderScene(project.scenes, fromIndex, toIndex);
    const starts = getSceneStartTimes(reordered);
    updateActiveProject((prev) => ({ ...prev, scenes: reordered }));
    setCurrentTime((starts[toIndex] ?? 0) + 0.01);
  };

  const handleImportScenes = (generated: Scene[], mode: 'append' | 'replace') => {
    setIsPlaying(false);
    const nextScenes =
      mode === 'append' ? [...project.scenes, ...generated] : generated;
    updateActiveProject((prev) => ({ ...prev, scenes: nextScenes }));
    const starts = getSceneStartTimes(nextScenes);
    const targetIdx = mode === 'append' ? project.scenes.length : 0;
    setCurrentTime((starts[targetIdx] ?? 0) + 0.01);
    setSelectedCharacterId(null);
    setActiveView('studio');
  };

  const handleCreateNewProject = () => {
    setIsPlaying(false);
    const fresh: CartoonProject = {
      id: makeId('proj'),
      title: `Cartoon Episode ${projects.length + 1}`,
      aspectRatio: '16:9',
      renderStyle: 'ghibli',
      fps: 30,
      bgmEnabled: false,
      bgmMood: 'playful',
      bgmVolume: 0.25,
      voiceSynthEnabled: true,
      scenes: [createBlankScene(1)],
      updatedAt: Date.now(),
    };
    setProjects((prev) => [fresh, ...prev]);
    setActiveProjectId(fresh.id);
    setCurrentTime(0);
    setSelectedCharacterId(null);
    setActiveView('studio');
  };

  const handleDeleteProject = (projectId: string) => {
    if (projects.length <= 1) return;
    const remaining = projects.filter((p) => p.id !== projectId);
    setProjects(remaining);
    if (activeProjectId === projectId) {
      setActiveProjectId(remaining[0].id);
      setCurrentTime(0);
    }
  };

  const handleImportProjectJson = (imported: CartoonProject) => {
    const normalized: CartoonProject = {
      ...imported,
      id: makeId('proj'),
      updatedAt: Date.now(),
    };
    setProjects((prev) => [normalized, ...prev]);
    setActiveProjectId(normalized.id);
    setCurrentTime(0);
    setActiveView('studio');
  };

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-[#090D16] text-slate-100 lg:overflow-hidden">
      <TopBar
        activeView={activeView}
        isAdmin={isAdmin}
        onSelectView={(v) => {
          setIsPlaying(false);
          setActiveView(v);
        }}
        onOpenExport={() => {
          setIsPlaying(false);
          setIsExportOpen(true);
        }}
      />

      {activeView === 'studio' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-y-auto lg:overflow-hidden">
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row lg:overflow-hidden">
            <div className="order-2 lg:order-1 flex lg:h-full">
              <LeftPanel
                project={project}
                scene={activeScene}
                selectedCharacterId={selectedCharacterId}
                onAddCharacter={handleAddCharacter}
                onSelectCharacter={(id) => {
                  setSelectedCharacterId(id);
                  setInspectorTab('character');
                }}
                onRemoveCharacter={handleRemoveCharacter}
                onSetSpeaker={(speakerId) => {
                  const char = activeScene.characters.find((c) => c.id === speakerId);
                  updateActiveScene({
                    speakerId,
                    ...(char
                      ? { voiceStyle: getDefaultVoiceStyleForArchetype(char.archetype) }
                      : {}),
                  });
                }}
                onChangeBackdrop={(backdrop: BackdropId) =>
                  updateActiveScene({ backdrop, customBackdropDataUrl: undefined })
                }
                onUploadBackdrop={(customBackdropDataUrl) =>
                  updateActiveScene({ customBackdropDataUrl })
                }
                onClearCustomBackdrop={() =>
                  updateActiveScene({ customBackdropDataUrl: undefined })
                }
                onUpdateProjectAudio={(patch) =>
                  updateActiveProject((prev) => ({ ...prev, ...patch }))
                }
                onUpdateSceneAudio={(audio) => updateActiveScene({ audio })}
                onAttachCustomVoiceover={handleAttachCustomVoiceover}
                onOpenScriptImport={() => {
                  setIsPlaying(false);
                  setActiveView('script');
                }}
              />
            </div>

            <div className="order-1 lg:order-2 flex-1 min-w-0 flex lg:h-full">
              <StageViewport
                project={project}
                currentTime={currentTime}
                isPlaying={isPlaying}
                isPreparingVoice={isPreparingPlaybackVoice}
                loopEnabled={loopEnabled}
                selectedCharacterId={selectedCharacterId}
                onTogglePlay={() => void handleTogglePlay()}
                onRestart={() => setCurrentTime(0)}
                onPrevScene={() => jumpToScene(activeSceneIndex - 1)}
                onNextScene={() => jumpToScene(activeSceneIndex + 1)}
                onToggleLoop={() => setLoopEnabled((l) => !l)}
                onChangeAspectRatio={(aspectRatio: AspectRatio) =>
                  updateActiveProject((prev) => ({ ...prev, aspectRatio }))
                }
                onChangeRenderStyle={(renderStyle: RenderStyle) =>
                  updateActiveProject((prev) => ({ ...prev, renderStyle }))
                }
                onToggleBgm={() =>
                  updateActiveProject((prev) => ({ ...prev, bgmEnabled: !prev.bgmEnabled }))
                }
                onSelectCharacter={(id) => {
                  setSelectedCharacterId(id);
                  if (id) setInspectorTab('character');
                }}
                onDragCharacter={(charId, x, y) => handleUpdateCharacter(charId, { x, y })}
              />
            </div>

            <div className="order-3 flex lg:h-full">
              <RightInspector
                scene={activeScene}
                selectedCharacter={selectedCharacter}
                inspectorTab={inspectorTab}
                isGeneratingVoice={generatingVoiceSceneId === activeScene.id}
                voiceError={voiceError}
                onChangeTab={setInspectorTab}
                onUpdateScene={(patch) => {
                  setVoiceError(null);
                  updateActiveScene(patch);
                }}
                onUpdateCharacter={handleUpdateCharacter}
                onGenerateSceneVoice={handleGenerateSceneVoice}
                onPlaySceneVoice={handlePlaySceneVoice}
                onClearSceneVoice={() => {
                  audioEngineRef.current?.stopSceneAudio();
                  updateActiveScene({ audio: undefined });
                }}
                onAttachCustomVoiceover={handleAttachCustomVoiceover}
              />
            </div>
          </div>

          <TimelineStrip
            projectTitle={project.title}
            scenes={project.scenes}
            activeSceneIndex={activeSceneIndex}
            currentTime={currentTime}
            voiceAllProgress={voiceAllProgress}
            onRenameProject={(title) =>
              updateActiveProject((prev) => ({ ...prev, title }))
            }
            onSelectScene={(idx) => {
              setVoiceError(null);
              jumpToScene(idx);
            }}
            onSeekGlobalTime={(t) => {
              setIsPlaying(false);
              setCurrentTime(Math.max(0, Math.min(totalDuration, t)));
            }}
            onAddScene={handleAddScene}
            onDuplicateScene={handleDuplicateScene}
            onDeleteScene={handleDeleteScene}
            onMoveScene={handleMoveScene}
            onGenerateAllVoices={handleGenerateAllVoices}
          />
        </div>
      )}

      {activeView === 'script' && (
        <ScriptImportView
          onImportScenes={handleImportScenes}
          onCancel={() => setActiveView('studio')}
        />
      )}

      {activeView === 'projects' && (
        <ProjectsView
          projects={projects}
          activeProjectId={project.id}
          onOpenProject={(id) => {
            setActiveProjectId(id);
            setCurrentTime(0);
            setSelectedCharacterId(null);
            setActiveView('studio');
          }}
          onCreateNewProject={handleCreateNewProject}
          onDeleteProject={handleDeleteProject}
          onImportProjectJson={handleImportProjectJson}
        />
      )}

      {activeView === 'plans' && (
        <PlansView onOpenAdmin={() => setActiveView('admin')} />
      )}

      {activeView === 'admin' && <AdminDashboardView />}

      {isExportOpen && (
        <ExportModal
          project={project}
          onClose={() => setIsExportOpen(false)}
          onOpenPlans={() => {
            setIsExportOpen(false);
            setActiveView('plans');
          }}
        />
      )}

      <AuthModal />
    </div>
  );
}
