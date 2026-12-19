import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuditView } from './components/AuditView';
import { ConfigSidebar } from './components/ConfigSidebar';
import { DeployGuideView } from './components/DeployGuideView';
import { FileWorkbench } from './components/FileWorkbench';
import { ProfileManagerModal } from './components/ProfileManagerModal';
import { ShortcutSiteView } from './components/ShortcutSiteView';
import { TopBar } from './components/TopBar';
import { validateConfig } from './lib/crypto';
import { generateAllFiles } from './lib/generators';
import { runSecurityAudit } from './lib/securityAudit';
import {
  loadDraftConfig,
  loadSavedProfiles,
  persistSavedProfiles,
  saveDraftConfig,
} from './lib/storage';
import { buildZipArchive } from './lib/zipBuilder';
import {
  DEFAULT_CONFIG,
  type AppView,
  type ArgoSbxConfig,
  type GeneratedFile,
  type SavedProfile,
} from './types/argosbx';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const [config, setConfig] = useState<ArgoSbxConfig>(() => loadDraftConfig());
  const [activeView, setActiveView] = useState<AppView>('shortcut');
  const [selectedPath, setSelectedPath] = useState<string>('index.html');
  const [savedProfiles, setSavedProfiles] = useState<SavedProfile[]>(() => loadSavedProfiles());
  const [profilesOpen, setProfilesOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  useEffect(() => {
    saveDraftConfig(config);
  }, [config]);

  const errors = useMemo(() => validateConfig(config), [config]);
  const files = useMemo(() => generateAllFiles(config), [config]);
  const auditItems = useMemo(() => runSecurityAudit(config, files), [config, files]);

  const auditFailCount = auditItems.filter((i) => i.status === 'fail').length;
  const auditWarnCount = auditItems.filter((i) => i.status === 'warn').length;

  const handleFieldChange = useCallback(
    <K extends keyof ArgoSbxConfig>(key: K, value: ArgoSbxConfig[K]) => {
      setConfig((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );

  const handleReset = useCallback(() => {
    setConfig(DEFAULT_CONFIG);
    showToast('已恢复默认 ArgoSBX 安全参数');
  }, [showToast]);

  const handleDownloadFile = useCallback(
    (file: GeneratedFile) => {
      const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8' });
      const flatName = file.path.includes('/') ? file.path.split('/').pop()! : file.path;
      triggerDownload(blob, flatName);
      showToast(`已下载 ${file.path}`);
    },
    [showToast],
  );

  const handleDownloadShortcutHtml = useCallback(() => {
    const htmlFile = files.find((f) => f.path === 'index.html');
    if (!htmlFile) return;
    const blob = new Blob([htmlFile.content], { type: 'text/html;charset=utf-8' });
    triggerDownload(blob, 'index.html');
    showToast('已下载独立快捷站 index.html（可直接托管至 GitHub Pages）');
  }, [files, showToast]);

  const handleDownloadZip = useCallback(() => {
    const archive = buildZipArchive(files.map((f) => ({ path: f.path, content: f.content })));
    const buffer = archive.buffer.slice(
      archive.byteOffset,
      archive.byteOffset + archive.byteLength,
    ) as ArrayBuffer;
    const blob = new Blob([buffer], { type: 'application/zip' });
    triggerDownload(blob, 'private-argosbx-kit.zip');
    showToast(`已打包下载 private-argosbx-kit.zip（${files.length} 个文件）`);
  }, [files, showToast]);

  const handleCopyFile = useCallback(
    async (file: GeneratedFile): Promise<boolean> => {
      try {
        await navigator.clipboard.writeText(file.content);
        return true;
      } catch {
        showToast('剪贴板访问受限，请直接下载此文件');
        return false;
      }
    },
    [showToast],
  );

  const handleSaveProfile = useCallback(
    (name: string) => {
      const next: SavedProfile[] = [
        {
          id: `prof-${Date.now()}`,
          name,
          updatedAt: new Date().toISOString(),
          config: { ...config },
        },
        ...savedProfiles,
      ];
      setSavedProfiles(next);
      persistSavedProfiles(next);
      showToast(`已保存方案「${name}」`);
    },
    [config, savedProfiles, showToast],
  );

  const handleLoadProfile = useCallback(
    (profile: SavedProfile) => {
      setConfig(profile.config);
      showToast(`已载入方案「${profile.name}」`);
    },
    [showToast],
  );

  const handleDeleteProfile = useCallback(
    (id: string) => {
      const next = savedProfiles.filter((p) => p.id !== id);
      setSavedProfiles(next);
      persistSavedProfiles(next);
      showToast('已删除方案');
    },
    [savedProfiles, showToast],
  );

  const handleInspectFile = useCallback((path: string) => {
    setSelectedPath(path);
    setActiveView('workbench');
  }, []);

  const isShortcut = activeView === 'shortcut';

  return (
    <div
      className={`flex min-h-screen flex-col ${
        isShortcut ? 'bg-[#0b1120] text-slate-100' : 'bg-slate-50 text-slate-900'
      }`}
    >
      <TopBar
        activeView={activeView}
        onChangeView={setActiveView}
        onDownloadZip={handleDownloadZip}
        hasValidationErrors={Object.keys(errors).length > 0}
        fileCount={files.length}
      />

      {isShortcut ? (
        <main className="flex flex-1 flex-col">
          <ShortcutSiteView
            config={config}
            errors={errors}
            onChange={handleFieldChange}
            onReplaceConfig={setConfig}
            onReset={handleReset}
            onDownloadShortcutHtml={handleDownloadShortcutHtml}
            onInspectFile={handleInspectFile}
            onNotify={showToast}
          />
        </main>
      ) : (
        <main className="flex flex-1 flex-col lg:flex-row">
          <ConfigSidebar
            config={config}
            errors={errors}
            onChange={handleFieldChange}
            onReset={handleReset}
            savedProfiles={savedProfiles}
            onOpenProfiles={() => setProfilesOpen(true)}
          />

          {activeView === 'workbench' && (
            <FileWorkbench
              files={files}
              selectedPath={selectedPath}
              onSelectPath={setSelectedPath}
              onDownloadFile={handleDownloadFile}
              onCopyFile={handleCopyFile}
              auditFailCount={auditFailCount}
              auditWarnCount={auditWarnCount}
              onOpenAudit={() => setActiveView('audit')}
            />
          )}

          {activeView === 'audit' && (
            <AuditView items={auditItems} onInspectFile={handleInspectFile} />
          )}

          {activeView === 'guide' && (
            <DeployGuideView
              config={config}
              onDownloadZip={handleDownloadZip}
              onInspectFile={handleInspectFile}
            />
          )}
        </main>
      )}

      <ProfileManagerModal
        isOpen={profilesOpen}
        onClose={() => setProfilesOpen(false)}
        profiles={savedProfiles}
        onSaveProfile={handleSaveProfile}
        onLoadProfile={handleLoadProfile}
        onDeleteProfile={handleDeleteProfile}
      />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 rounded-md border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
