import { createStarterProject } from '../data/presets';
import type { CartoonProject } from '../types/studio';

const PROJECTS_KEY = 'tooncraft_studio_projects_v1';
const ACTIVE_ID_KEY = 'tooncraft_studio_active_project_v1';

export function loadSavedProjects(): CartoonProject[] {
  try {
    const raw = window.localStorage.getItem(PROJECTS_KEY);
    if (!raw) {
      const starter = createStarterProject();
      saveAllProjects([starter]);
      return [starter];
    }
    const parsed = JSON.parse(raw) as CartoonProject[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      const starter = createStarterProject();
      return [starter];
    }
    let migrated = false;
    const updated = parsed.map((p) => {
      if (!p.renderStyle) {
        migrated = true;
        return {
          ...p,
          renderStyle: 'ghibli' as const,
          bgmEnabled: false,
          voiceSynthEnabled: true,
        };
      }
      return p;
    });
    if (migrated) {
      saveAllProjects(updated);
    }
    return updated;
  } catch {
    return [createStarterProject()];
  }
}

export function saveAllProjects(projects: CartoonProject[]): void {
  try {
    const compact = projects.map((proj) => ({
      ...proj,
      scenes: proj.scenes.map((scene) => {
        if (scene.audio?.isGeneratedVoice && scene.audio.dataUrl) {
          const { dataUrl: _omitted, ...metaOnly } = scene.audio;
          return { ...scene, audio: metaOnly };
        }
        return scene;
      }),
    }));
    window.localStorage.setItem(PROJECTS_KEY, JSON.stringify(compact));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function loadActiveProjectId(projects: CartoonProject[]): string {
  try {
    const saved = window.localStorage.getItem(ACTIVE_ID_KEY);
    if (saved && projects.some((p) => p.id === saved)) {
      return saved;
    }
  } catch {
    // Ignore
  }
  return projects[0].id;
}

export function saveActiveProjectId(projectId: string): void {
  try {
    window.localStorage.setItem(ACTIVE_ID_KEY, projectId);
  } catch {
    // Ignore
  }
}
