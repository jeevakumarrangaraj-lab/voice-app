import { AiScriptWriterModal } from './AiScriptWriterModal';
import { BrandKitsModal } from './BrandKitsModal';
import { BulkCsvModal } from './BulkCsvModal';
import { ClientReviewModal } from './ClientReviewModal';
import { InstagramCaptionModal } from './InstagramCaptionModal';
import { ProjectsModal } from './ProjectsModal';
import { TakesDrawer } from './TakesDrawer';
import { VoiceCompareModal } from './VoiceCompareModal';
import type {
  AiScriptOption,
  BackupPayload,
  BrandKit,
  ProjectRecord,
  PronunciationEntry,
  ScriptLine,
  StudioSettings,
  TakeRecord,
  VideoType,
  VoiceName,
} from '../types/studio';

export type StudioModalId =
  | null
  | 'projects'
  | 'brandKits'
  | 'takes'
  | 'aiWriter'
  | 'captions'
  | 'compare'
  | 'bulkCsv'
  | 'clientReview';

interface StudioModalsProps {
  openModal: StudioModalId;
  onClose: () => void;
  settings: StudioSettings;
  dictionary: PronunciationEntry[];
  lines: ScriptLine[];
  nonEmptyScript: string;
  sampleLineText: string;
  compareVoices: VoiceName[];
  brandKits: BrandKit[];
  favourites: VoiceName[];
  activeBrandKitId: string | null;
  activeBrandKitName: string;
  projects: ProjectRecord[];
  activeProjectId: string;
  activeProjectName: string;
  takes: TakeRecord[];
  activeTake: TakeRecord | null;
  activeTakeId: string | null;
  playbackRate: number;
  callTtsApi: (params: {
    script: string;
    voice: VoiceName;
    isSingleLine: boolean;
  }) => Promise<Uint8Array>;
  buildMixedWavForTake: (take: TakeRecord, speed?: number) => Uint8Array;
  onRecordAiUsage: () => void;
  onApplyAiScript: (option: AiScriptOption) => void;
  onSelectVoice: (voice: VoiceName) => void;
  onRemoveCompareVoice: (voice: VoiceName) => void;
  onApplyBrandKit: (kit: BrandKit) => void;
  onSaveNewBrandKit: (name: string) => void;
  onUpdateBrandKitFromCurrent: (id: string) => void;
  onDeleteBrandKit: (id: string) => void;
  onSelectProject: (id: string) => void;
  onCreateProject: (name: string, videoType: VideoType, customVideoType?: string) => void;
  onRenameProject: (id: string, name: string) => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onImportBackup: (payload: BackupPayload) => void;
  onLoadTake: (take: TakeRecord) => void;
  onDownloadWav: (take: TakeRecord) => void;
  onDownloadSrt: (take: TakeRecord) => void;
  onDeleteTake: (id: string) => void;
}

export function StudioModals({
  openModal,
  onClose,
  settings,
  dictionary,
  lines,
  nonEmptyScript,
  sampleLineText,
  compareVoices,
  brandKits,
  favourites,
  activeBrandKitId,
  activeBrandKitName,
  projects,
  activeProjectId,
  activeProjectName,
  takes,
  activeTake,
  activeTakeId,
  playbackRate,
  callTtsApi,
  buildMixedWavForTake,
  onRecordAiUsage,
  onApplyAiScript,
  onSelectVoice,
  onRemoveCompareVoice,
  onApplyBrandKit,
  onSaveNewBrandKit,
  onUpdateBrandKitFromCurrent,
  onDeleteBrandKit,
  onSelectProject,
  onCreateProject,
  onRenameProject,
  onDuplicateProject,
  onDeleteProject,
  onImportBackup,
  onLoadTake,
  onDownloadWav,
  onDownloadSrt,
  onDeleteTake,
}: StudioModalsProps) {
  return (
    <>
      <AiScriptWriterModal
        open={openModal === 'aiWriter'}
        defaultTargetSeconds={settings.targetSeconds}
        scriptLanguage={settings.scriptLanguage}
        language={settings.language}
        videoType={settings.videoType}
        customVideoType={settings.customVideoType}
        onRecordAiUsage={onRecordAiUsage}
        onClose={onClose}
        onUseScript={onApplyAiScript}
      />

      <InstagramCaptionModal
        open={openModal === 'captions'}
        scriptText={nonEmptyScript}
        brandName={activeBrandKitName}
        scriptLanguage={settings.scriptLanguage}
        videoType={settings.videoType}
        customVideoType={settings.customVideoType}
        onRecordAiUsage={onRecordAiUsage}
        onClose={onClose}
      />

      <VoiceCompareModal
        open={openModal === 'compare'}
        compareVoices={compareVoices}
        sampleLineText={sampleLineText}
        settings={settings}
        onSelectVoice={onSelectVoice}
        onRemoveVoice={onRemoveCompareVoice}
        onClose={onClose}
      />

      <BulkCsvModal
        open={openModal === 'bulkCsv'}
        settings={settings}
        callTtsApi={callTtsApi}
        onRecordAiUsage={onRecordAiUsage}
        onClose={onClose}
      />

      <ClientReviewModal
        open={openModal === 'clientReview'}
        activeTake={activeTake}
        lines={lines}
        brandName={activeBrandKitName}
        projectName={activeProjectName}
        buildMixedWavForTake={buildMixedWavForTake}
        playbackRate={playbackRate}
        onClose={onClose}
      />

      <BrandKitsModal
        open={openModal === 'brandKits'}
        brandKits={brandKits}
        activeBrandKitId={activeBrandKitId}
        currentSettings={settings}
        currentDictionary={dictionary}
        onApplyKit={onApplyBrandKit}
        onSaveNewKit={onSaveNewBrandKit}
        onUpdateKitFromCurrent={onUpdateBrandKitFromCurrent}
        onDeleteKit={onDeleteBrandKit}
        onClose={onClose}
      />

      <ProjectsModal
        open={openModal === 'projects'}
        projects={projects}
        brandKits={brandKits}
        favourites={favourites}
        activeProjectId={activeProjectId}
        onSelectProject={onSelectProject}
        onCreateProject={onCreateProject}
        onRenameProject={onRenameProject}
        onDuplicateProject={onDuplicateProject}
        onDeleteProject={onDeleteProject}
        onImportBackup={onImportBackup}
        onClose={onClose}
      />

      <TakesDrawer
        open={openModal === 'takes'}
        takes={takes}
        activeTakeId={activeTakeId}
        onLoadTake={onLoadTake}
        onDownloadWav={onDownloadWav}
        onDownloadSrt={onDownloadSrt}
        onDeleteTake={onDeleteTake}
        onClose={onClose}
      />
    </>
  );
}
