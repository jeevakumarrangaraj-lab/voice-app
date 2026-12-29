import { Download, FileText, Mic2, SlidersHorizontal } from 'lucide-react';
import type { StudioStep } from '../types/studio';

interface MobileBottomNavProps {
  activeStep: StudioStep;
  onSelectStep: (step: StudioStep) => void;
}

const ITEMS: {
  id: StudioStep;
  label: string;
  Icon: typeof FileText;
}[] = [
  { id: 'script', label: 'Script', Icon: FileText },
  { id: 'voice', label: 'Voice', Icon: Mic2 },
  { id: 'style', label: 'Style', Icon: SlidersHorizontal },
  { id: 'export', label: 'Export', Icon: Download },
];

export function MobileBottomNav({
  activeStep,
  onSelectStep,
}: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Mobile workflow navigation"
      className="fixed right-0 bottom-0 left-0 z-40 border-t border-zinc-200 bg-white/95 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/95 md:hidden"
    >
      <div className="grid h-14 grid-cols-4 items-center">
        {ITEMS.map(({ id, label, Icon }) => {
          const active = activeStep === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectStep(id)}
              aria-current={active ? 'step' : undefined}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                active
                  ? 'text-[#b91c1c] dark:text-red-400'
                  : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
