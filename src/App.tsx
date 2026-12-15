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
import type {
  AspectRatio,
  BackdropId,
  CartoonProject,
  CharacterPreset,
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
  const [loopEnabled, setLoopEnabled] = useState(true);
  const [selectedCharacterId, setSelectedCharacterId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('scene');

  const audioEngineRef = useRef<StudioAudioEngine | null>(null);
  const lastPlayedSceneIdRef = useRef<string | null>(null);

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

  // Real-time animation loop when playing
  useEffect(() => {
    if (!isPlaying) {
      audioEngineRef.current?.stopAll();
      lastPlayedSceneIdRef.current = null;
      return;
    }

    if (!audioEngineRef.current) {
      audioEngineRef.current = new StudioAudioEngine();
    }

    if (project.bgmEnabled) {
      audioEngineRef.current.startBgm(project.bgmMood, project.bgmVolume, {
        toSpeakers: true,
        toStream: false,
      });
    }

    let rafId = 0;
    let lastTimestamp = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.1, (now - lastTimestamp) / 1000);
      lastTimestamp = now;

      setCurrentTime((prev) => {
        const next = prev + dt;
        if (next >= totalDuration) {
          if (loopEnabled) {
            return 0;
          }
          setIsPlaying(false);
          return totalDuration;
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
  }, [isPlaying, totalDuration, loopEnabled, project.bgmEnabled, project.bgmMood, project.bgmVolume]);

  // Trigger scene voiceover/synth whenever playback enters a new scene
  useEffect(() => {
    if (!isPlaying || !activeScene) return;
    if (lastPlayedSceneIdRef.current === activeScene.id) return;
    lastPlayedSceneIdRef.current = activeScene.id;

    if (!audioEngineRef.current) {
      audioEngineRef.current = new StudioAudioEngine();
    }
    void audioEngineRef.current.playSceneAudio(activeScene, {
      toSpeakers: true,
      toStream: false,
      useBrowserTts: true,
      voiceSynthEnabled: project.voiceSynthEnabled,
    });
  }, [isPlaying, activeScene, project.voiceSynthEnabled]);

  // Spacebar toggles play/pause when not typing in form controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeView !== 'studio' || isExportOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeView, isExportOpen]);

  const jumpToScene = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(project.scenes.length - 1, index));
      const starts = getSceneStartTimes(project.scenes);
      setCurrentTime((starts[clamped] ?? 0) + 0.01);
      setSelectedCharacterId(null);
    },
    [project.scenes]
  );

  const handleTogglePlay = () => {
    if (currentTime >= totalDuration - 0.05) {
      setCurrentTime(0);
    }
    setIsPlaying((p) => !p);
  };

  const handleAddCharacter = (preset: CharacterPreset) => {
    const offsetX = 24 + ((activeScene.characters.length * 18) % 58);
    const newChar = createCharacterFromPreset(preset, {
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
      fps: 30,
      bgmEnabled: true,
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
    <div className="min-h-screen lg:h-screen flex flex-col bg-[#0B1120] text-slate-100 lg:overflow-hidden">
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
                onSetSpeaker={(speakerId) => updateActiveScene({ speakerId })}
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
              />
            </div>

            <div className="order-1 lg:order-2 flex-1 min-w-0 flex lg:h-full">
              <StageViewport
                project={project}
                currentTime={currentTime}
                isPlaying={isPlaying}
                loopEnabled={loopEnabled}
                selectedCharacterId={selectedCharacterId}
                onTogglePlay={handleTogglePlay}
                onRestart={() => setCurrentTime(0)}
                onPrevScene={() => jumpToScene(activeSceneIndex - 1)}
                onNextScene={() => jumpToScene(activeSceneIndex + 1)}
                onToggleLoop={() => setLoopEnabled((l) => !l)}
                onChangeAspectRatio={(aspectRatio: AspectRatio) =>
                  updateActiveProject((prev) => ({ ...prev, aspectRatio }))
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
                onChangeTab={setInspectorTab}
                onUpdateScene={updateActiveScene}
                onUpdateCharacter={handleUpdateCharacter}
              />
            </div>
          </div>

          <TimelineStrip
            projectTitle={project.title}
            scenes={project.scenes}
            activeSceneIndex={activeSceneIndex}
            currentTime={currentTime}
            onRenameProject={(title) =>
              updateActiveProject((prev) => ({ ...prev, title }))
            }
            onSelectScene={jumpToScene}
            onSeekGlobalTime={(t) => {
              setIsPlaying(false);
              setCurrentTime(Math.max(0, Math.min(totalDuration, t)));
            }}
            onAddScene={handleAddScene}
            onDuplicateScene={handleDuplicateScene}
            onDeleteScene={handleDeleteScene}
            onMoveScene={handleMoveScene}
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
        <PlansView onOpenAdmin={isAdmin ? () => setActiveView('admin') : undefined} />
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
