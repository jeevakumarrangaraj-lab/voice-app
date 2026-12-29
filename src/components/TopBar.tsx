import { Loader2, Mic } from 'lucide-react';
import type { StudioStep } from '../types/studio';

interface TopBarProps {
  activeStep: StudioStep;
  onSelectStep: (step: StudioStep) => void;
  isGenerating: boolean;
  canGenerate: boolean;
  onGenerate: () => void;
}

const STEPS: { id: StudioStep; label: string; shortLabel: string }[] = [
  { id: 'script', label: '1. Script', shortLabel: 'Script' },
  { id: 'voice', label: '2. Voice', shortLabel: 'Voice' },
  { id: 'style', label: '3. Music & Style', shortLabel: 'Style' },
  { id: 'export', label: '4. Export', shortLabel: 'Export' },
];

export function TopBar({
  activeStep,
  onSelectStep,
  isGenerating,
  canGenerate,
  onGenerate,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/95 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/95">
      <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6 lg:h-16">
        <a
          href="#studio"
          onClick={(e) => {
            e.preventDefault();
            onSelectStep('script');
          }}
          className="inline-flex items-center gap-2.5 text-base font-semibold tracking-tight text-zinc-900 whitespace-nowrap shrink-0 dark:text-zinc-100 sm:text-lg"
        >
          <img
            src="/icon.svg"
            alt=""
            width={28}
            height={28}
            referrerPolicy="no-referrer"
            className="h-7 w-7 rounded-lg shadow-xs"
          />
          <span>Voice Studio</span>
        </a>

        <nav
          aria-label="Workflow steps"
          className="hidden items-center gap-6 md:flex"
        >
          {STEPS.map((step) => {
            const active = activeStep === step.id;
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => onSelectStep(step.id)}
                aria-current={active ? 'step' : undefined}
                className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'text-[#b91c1c] dark:text-red-400'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                {step.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-[#b91c1c]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={onGenerate}
          disabled={isGenerating || !canGenerate}
          aria-label="Generate voiceover"
          className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-[#b91c1c] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#991b1b] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer sm:text-sm"
        >
          {isGenerating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span className="hidden sm:inline">Generating…</span>
            </>
          ) : (
            <>
              <Mic className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Generate Audio</span>
              <span className="sm:hidden">Generate</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
}
