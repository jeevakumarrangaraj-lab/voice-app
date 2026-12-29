import { useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import type { BrandKit, PronunciationEntry, StudioSettings } from '../types/studio';
import { BottomSheet } from './BottomSheet';

interface BrandKitsModalProps {
  open: boolean;
  brandKits: BrandKit[];
  activeBrandKitId: string | null;
  currentSettings: StudioSettings;
  currentDictionary: PronunciationEntry[];
  onApplyKit: (kit: BrandKit) => void;
  onSaveNewKit: (name: string) => void;
  onUpdateKitFromCurrent: (id: string) => void;
  onDeleteKit: (id: string) => void;
  onClose: () => void;
}

export function BrandKitsModal({
  open,
  brandKits,
  activeBrandKitId,
  currentSettings,
  currentDictionary,
  onApplyKit,
  onSaveNewKit,
  onUpdateKitFromCurrent,
  onDeleteKit,
  onClose,
}: BrandKitsModalProps) {
  const [newName, setNewName] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onSaveNewKit(newName.trim());
    setNewName('');
  };

  return (
    <BottomSheet open={open} title="Brand Kits" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Save client logo, colours, voice, delivery style, caption style, and pronunciation dictionary ({currentDictionary.length} entries).
        </p>

        <form onSubmit={handleCreate} className="flex gap-2">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New client kit name…"
            aria-label="New brand kit name"
            className="min-h-[44px] flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
          <button
            type="submit"
            disabled={!newName.trim()}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-lg bg-[#b91c1c] px-4 text-xs font-semibold text-white hover:bg-[#991b1b] disabled:opacity-45 cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Save Kit
          </button>
        </form>

        <div className="flex items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
          <span
            className="inline-block h-3.5 w-3.5 rounded-full border border-zinc-300"
            style={{ backgroundColor: currentSettings.primaryColor }}
          />
          <span>Current: {currentSettings.voice} · {currentSettings.captionStyle}</span>
        </div>

        <div className="flex flex-col gap-2.5">
          {brandKits.map((kit) => {
            const active = activeBrandKitId === kit.id;
            return (
              <div
                key={kit.id}
                className={`flex flex-col gap-2 rounded-xl border p-3.5 ${
                  active
                    ? 'border-[#b91c1c] bg-red-50/40 dark:bg-red-950/25'
                    : 'border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {kit.logoDataUrl ? (
                      <img
                        src={kit.logoDataUrl}
                        alt={kit.name}
                        className="h-8 w-8 rounded-lg object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
                        style={{ backgroundColor: kit.primaryColor }}
                      >
                        {kit.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {kit.name}
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {kit.voice} · {kit.dictionary.length} terms · {kit.captionStyle}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteKit(kit.id)}
                    disabled={brandKits.length <= 1}
                    aria-label={`Delete brand kit ${kit.name}`}
                    className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md text-zinc-400 hover:text-[#b91c1c] disabled:opacity-30 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onApplyKit(kit);
                      onClose();
                    }}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-lg bg-[#b91c1c] px-3 text-xs font-semibold text-white hover:bg-[#991b1b] cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Apply Kit
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateKitFromCurrent(kit.id)}
                    className="min-h-[38px] rounded-lg border border-zinc-200 px-3 text-xs font-medium text-zinc-700 hover:border-[#b91c1c] dark:border-zinc-700 dark:text-zinc-200 cursor-pointer"
                  >
                    Overwrite
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </BottomSheet>
  );
}
