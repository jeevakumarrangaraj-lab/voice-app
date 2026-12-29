import { useRef, useState } from 'react';
import { Copy, Download, Edit2, Plus, Search, Trash2, Upload } from 'lucide-react';
import type { BackupPayload, BrandKit, ProjectRecord, VideoType, VoiceName } from '../types/studio';
import { buildBackupPayload, validateAndParseBackup } from '../utils/backupUtils';
import { getScriptLanguageLabel, getSuggestedProjectName } from '../utils/scriptUtils';
import { triggerDownload } from '../utils/studioStorage';
import { VIDEO_TYPE_OPTIONS, getVideoTypeLabel } from '../utils/videoTypeConfig';
import { BottomSheet } from './BottomSheet';

interface ProjectsModalProps {
  open: boolean;
  projects: ProjectRecord[];
  brandKits: BrandKit[];
  favourites: VoiceName[];
  activeProjectId: string;
  onSelectProject: (id: string) => void;
  onCreateProject: (name: string, videoType: VideoType, customVideoType?: string) => void;
  onRenameProject: (id: string, name: string) => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onImportBackup: (payload: BackupPayload) => void;
  onClose: () => void;
}

export function ProjectsModal({
  open,
  projects,
  brandKits,
  favourites,
  activeProjectId,
  onSelectProject,
  onCreateProject,
  onRenameProject,
  onDuplicateProject,
  onDeleteProject,
  onImportBackup,
  onClose,
}: ProjectsModalProps) {
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [newName, setNewName] = useState('');
  const [newVideoType, setNewVideoType] = useState<VideoType>('ad');
  const [newCustomVideoType, setNewCustomVideoType] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);

  const handleExportBackup = () => {
    setBackupError(null);
    const payload = buildBackupPayload({ projects, brandKits, favourites });
    const json = JSON.stringify(payload, null, 2);
    const dateTag = new Date().toISOString().slice(0, 10);
    triggerDownload(
      new Blob([json], { type: 'application/json' }),
      `voice-studio-backup-${dateTag}.json`
    );
    setBackupNotice(
      `Exported ${projects.length} project(s) and ${brandKits.length} brand kit(s).`
    );
  };

  const handleImportFile = (file: File) => {
    setBackupError(null);
    setBackupNotice(null);
    if (file.size > 10 * 1024 * 1024) {
      setBackupError('Backup file must be under 10 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const raw = typeof reader.result === 'string' ? reader.result : '';
        const parsed = validateAndParseBackup(raw);
        onImportBackup(parsed);
        setBackupNotice(
          `Imported ${parsed.projects.length} project(s) and ${parsed.brandKits.length} brand kit(s).`
        );
      } catch (err) {
        setBackupError(err instanceof Error ? err.message : 'Invalid backup file.');
      }
    };
    reader.readAsText(file);
  };

  const filtered = projects.filter((p) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    const typeLabel = getVideoTypeLabel(
      p.videoType ?? p.settings.videoType,
      p.customVideoType ?? p.settings.customVideoType
    ).toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      typeLabel.includes(q) ||
      p.lines.some((l) => l.text.toLowerCase().includes(q))
    );
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const finalName =
      newName.trim() || getSuggestedProjectName(newVideoType, newCustomVideoType);
    onCreateProject(
      finalName,
      newVideoType,
      newVideoType === 'custom' ? newCustomVideoType.trim() : undefined
    );
    setNewName('');
    setNewCustomVideoType('');
    onClose();
  };

  return (
    <BottomSheet open={open} title="Projects" onClose={onClose}>
      <div className="flex flex-col gap-3.5">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search saved projects…"
            aria-label="Search projects"
            className="min-h-[44px] w-full rounded-lg border border-zinc-200 bg-zinc-50 pl-9 pr-3 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </div>

        <form
          onSubmit={handleCreate}
          className="flex flex-col gap-2 rounded-xl border border-zinc-200 bg-zinc-50/80 p-3 dark:border-zinc-800 dark:bg-zinc-900/60"
        >
          <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
            Start a New Empty Project
          </p>
          <label className="flex flex-col gap-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
            <span>What kind of audio is this?</span>
            <select
              value={newVideoType}
              onChange={(e) => setNewVideoType(e.target.value as VideoType)}
              aria-label="New project audio format"
              className="min-h-[42px] rounded-lg border border-zinc-200 bg-white px-2.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            >
              {VIDEO_TYPE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
          {newVideoType === 'custom' && (
            <input
              type="text"
              value={newCustomVideoType}
              onChange={(e) => setNewCustomVideoType(e.target.value)}
              placeholder="Custom format (e.g. Podcast intro, Course lesson)…"
              aria-label="Custom audio format"
              className="min-h-[42px] rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          )}
          <div className="flex gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={`Project name (e.g. ${getSuggestedProjectName(newVideoType, newCustomVideoType)})…`}
              aria-label="New project name"
              className="min-h-[44px] flex-1 rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center gap-1 rounded-lg bg-[#b91c1c] px-4 text-xs font-semibold text-white hover:bg-[#991b1b] cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New
            </button>
          </div>
        </form>

        <div className="flex flex-col gap-2">
          {filtered.length === 0 ? (
            <p className="py-6 text-center text-xs text-zinc-500">
              No projects match &ldquo;{query}&rdquo;.
            </p>
          ) : (
            filtered.map((project) => {
              const active = project.id === activeProjectId;
              const isEditing = editingId === project.id;
              const projTypeLabel = getVideoTypeLabel(
                project.videoType ?? project.settings.videoType,
                project.customVideoType ?? project.settings.customVideoType
              );

              return (
                <div
                  key={project.id}
                  className={`rounded-xl border p-3 ${
                    active
                      ? 'border-[#b91c1c] bg-red-50/40 dark:bg-red-950/25'
                      : 'border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900'
                  }`}
                >
                  {isEditing ? (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        aria-label="Rename project"
                        className="min-h-[38px] flex-1 rounded-md border border-zinc-300 px-2.5 text-sm dark:border-zinc-600 dark:bg-zinc-950"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (editingName.trim()) {
                            onRenameProject(project.id, editingName.trim());
                          }
                          setEditingId(null);
                        }}
                        className="min-h-[38px] rounded-md bg-[#b91c1c] px-3 text-xs font-semibold text-white cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectProject(project.id);
                          onClose();
                        }}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          {project.name}
                        </p>
                        <p className="mt-0.5 text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
                          {projTypeLabel} ·{' '}
                          {getScriptLanguageLabel(
                            project.scriptLanguage ?? project.settings.scriptLanguage
                          )}{' '}
                          · {project.lines.filter((l) => l.text.trim()).length} lines ·{' '}
                          {project.settings.voice} ·{' '}
                          {new Date(project.updatedAt).toLocaleDateString()}
                        </p>
                      </button>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(project.id);
                            setEditingName(project.name);
                          }}
                          aria-label={`Rename ${project.name}`}
                          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                        >
                          <Edit2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateProject(project.id)}
                          aria-label={`Duplicate ${project.name}`}
                          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteProject(project.id)}
                          disabled={projects.length <= 1}
                          aria-label={`Delete ${project.name}`}
                          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md text-zinc-400 hover:text-[#b91c1c] disabled:opacity-30 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Full Workspace Backup Export / Import */}
        <div className="border-t border-zinc-200 pt-3.5 dark:border-zinc-800">
          <p className="mb-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
            Backup Projects &amp; Brand Kits
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleExportBackup}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-xs font-semibold text-zinc-800 hover:border-[#b91c1c] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export Backup
            </button>
            <button
              type="button"
              onClick={() => backupInputRef.current?.click()}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-xs font-semibold text-zinc-800 hover:border-[#b91c1c] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Import Backup
            </button>
            <input
              ref={backupInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleImportFile(file);
                e.target.value = '';
              }}
            />
          </div>
          {backupNotice && (
            <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
              {backupNotice}
            </p>
          )}
          {backupError && (
            <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300">
              {backupError}
            </p>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}
