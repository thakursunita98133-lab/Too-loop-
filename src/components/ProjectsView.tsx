import { useRef, useState } from 'react';
import { Download, FolderOpen, Plus, Trash2, Upload } from 'lucide-react';
import { formatTimecode, getTotalDuration } from '../engine/timeline';
import type { CartoonProject } from '../types/studio';

interface ProjectsViewProps {
  projects: CartoonProject[];
  activeProjectId: string;
  onOpenProject: (projectId: string) => void;
  onCreateNewProject: () => void;
  onDeleteProject: (projectId: string) => void;
  onImportProjectJson: (project: CartoonProject) => void;
}

export function ProjectsView({
  projects,
  activeProjectId,
  onOpenProject,
  onCreateNewProject,
  onDeleteProject,
  onImportProjectJson,
}: ProjectsViewProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const handleExportJson = (project: CartoonProject) => {
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'episode'}.tooncraft.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as CartoonProject;
        if (!parsed || !Array.isArray(parsed.scenes) || parsed.scenes.length === 0) {
          setImportError('Invalid project file. Expected a ToonCraft JSON export with scenes.');
          return;
        }
        onImportProjectJson(parsed);
      } catch {
        setImportError('Could not read JSON file. Please pick a valid .tooncraft.json backup.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <main className="flex-1 overflow-y-auto bg-[#090D16] p-6 md:p-10">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-white/[0.08]">
          <div className="space-y-1">
            <h1 className="font-display text-2xl font-bold text-slate-50 tracking-tight">
              Saved Cartoon Episodes
            </h1>
            <p className="text-sm text-slate-400">
              All episodes auto-save locally in your browser. Export JSON backups anytime to keep
              working on long series.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="hidden"
              aria-label="Import project JSON file"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#161F33] hover:bg-[#1D2942] border border-white/[0.08] text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>Import Backup</span>
            </button>
            <button
              type="button"
              onClick={onCreateNewProject}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>New Episode</span>
            </button>
          </div>
        </div>

        {importError && (
          <p role="alert" className="text-xs font-medium text-rose-400">
            {importError}
          </p>
        )}

        <div className="divide-y divide-white/[0.06] border border-white/[0.08] rounded-xl bg-[#101624] overflow-hidden">
          {projects.map((proj) => {
            const isCurrent = proj.id === activeProjectId;
            const totalDur = getTotalDuration(proj.scenes);
            return (
              <div
                key={proj.id}
                className="p-4 md:px-6 flex flex-wrap items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-sm font-semibold text-slate-100 truncate">{proj.title}</h2>
                    {isCurrent && (
                      <span className="text-xs font-medium text-amber-400">· Active</span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400 font-mono-tabular flex flex-wrap items-center gap-2">
                    <span>{proj.scenes.length} scenes</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatTimecode(totalDur, false)} duration</span>
                    <span aria-hidden="true">·</span>
                    <span>{proj.aspectRatio}</span>
                    <span aria-hidden="true">·</span>
                    <span>Updated {new Date(proj.updatedAt).toLocaleDateString()}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenProject(proj.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1A243A] hover:bg-[#23304D] text-xs font-semibold text-slate-100 transition-colors cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                    <span>{isCurrent ? 'Continue' : 'Open'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportJson(proj)}
                    aria-label={`Download JSON backup for ${proj.title}`}
                    className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-[#161F33] transition-colors cursor-pointer"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={projects.length <= 1}
                    onClick={() => onDeleteProject(proj.id)}
                    aria-label={`Delete episode ${proj.title}`}
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-[#161F33] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </main>
  );
}
