import {
  FolderOpen,
  History,
  Lock,
  Moon,
  Palette,
  Redo2,
  Sun,
  Undo2,
} from 'lucide-react';
import type { DailyUsageStats, ThemeMode } from '../types/studio';

interface StudioToolbarProps {
  projectName: string;
  brandKitName: string | null;
  takesCount: number;
  usageStats: DailyUsageStats;
  theme: ThemeMode;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onToggleTheme: () => void;
  onOpenProjects: () => void;
  onOpenBrandKits: () => void;
  onOpenTakes: () => void;
  onSignOut?: () => void;
}

export function StudioToolbar({
  projectName,
  brandKitName,
  takesCount,
  usageStats,
  theme,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onToggleTheme,
  onOpenProjects,
  onOpenBrandKits,
  onOpenTakes,
  onSignOut,
}: StudioToolbarProps) {
  return (
    <div className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/60">
      <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-1 px-2.5 py-1.5 sm:gap-2 sm:px-6">
        <div className="flex min-w-0 items-center gap-0.5 sm:gap-1.5">
          <button
            type="button"
            onClick={onOpenProjects}
            aria-label={`Project: ${projectName}`}
            className="inline-flex min-h-[36px] min-w-0 items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-zinc-700 whitespace-nowrap transition-colors hover:bg-zinc-200/70 sm:px-2.5 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <FolderOpen className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
            <span className="max-w-[104px] truncate sm:max-w-[160px]">{projectName}</span>
          </button>
          <span aria-hidden="true" className="hidden text-zinc-300 sm:inline dark:text-zinc-700">
            ·
          </span>
          <button
            type="button"
            onClick={onOpenBrandKits}
            aria-label={`Brand kit: ${brandKitName || 'Brand Kit'}`}
            title={`Brand kit: ${brandKitName || 'Brand Kit'}`}
            className="inline-flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-zinc-700 whitespace-nowrap transition-colors hover:bg-zinc-200/70 sm:px-2.5 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <Palette className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
            <span className="hidden max-w-[110px] truncate sm:inline">
              {brandKitName || 'Brand Kit'}
            </span>
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
          <span
            aria-label={`Requests made today: ${usageStats.ttsRequests} TTS and ${usageStats.aiRequests} AI`}
            title={`Today's requests (${usageStats.date}): ${usageStats.ttsRequests} TTS · ${usageStats.aiRequests} AI`}
            className="hidden items-center px-1.5 font-mono text-[11px] text-zinc-500 tabular-nums md:inline-flex dark:text-zinc-400"
          >
            Today: {usageStats.ttsRequests} TTS · {usageStats.aiRequests} AI
          </span>
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            aria-label="Undo script edit"
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-200/70 disabled:opacity-35 disabled:cursor-not-allowed dark:text-zinc-400 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo (Ctrl+Shift+Z)"
            aria-label="Redo script edit"
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-200/70 disabled:opacity-35 disabled:cursor-not-allowed dark:text-zinc-400 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenTakes}
            aria-label={`Saved takes (${takesCount})`}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-zinc-700 whitespace-nowrap transition-colors hover:bg-zinc-200/70 sm:gap-1.5 sm:px-2.5 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <History className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
            <span className="tabular-nums">
              <span className="hidden sm:inline">Takes </span>({takesCount})
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-200/70 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Lock studio (sign out)"
              title="Lock studio (sign out)"
              className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-200/70 hover:text-[#b91c1c] dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
