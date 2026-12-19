import { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import type { SavedProfile } from '../types/netboxkit';

interface ProfileManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  profiles: SavedProfile[];
  onSaveProfile: (name: string) => void;
  onLoadProfile: (profile: SavedProfile) => void;
  onDeleteProfile: (id: string) => void;
}

export function ProfileManagerModal({
  isOpen,
  onClose,
  profiles,
  onSaveProfile,
  onLoadProfile,
  onDeleteProfile,
}: ProfileManagerModalProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setName('');
      setError('');
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('请输入方案名称，例如“美西 Argo 固定隧道”。');
      return;
    }
    onSaveProfile(trimmed);
    setName('');
    setError('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-lg border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 id="profile-modal-title" className="text-sm font-semibold text-slate-900">
            本地已保存方案
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭方案管理弹窗"
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="border-b border-slate-200 px-5 py-4">
          <label htmlFor="profile-name-input" className="mb-1.5 block text-xs font-medium text-slate-700">
            将当前参数保存为新方案（仅存浏览器 localStorage）
          </label>
          <div className="flex gap-2">
            <input
              id="profile-name-input"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              placeholder="例如：东京 Reality + Hy2"
              className="flex-1 rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            />
            <button
              type="submit"
              className="rounded-md bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              保存
            </button>
          </div>
          {error && <p className="mt-1.5 text-xs text-red-600">{error}</p>}
        </form>

        <div className="max-h-72 overflow-y-auto px-5 py-3">
          {profiles.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              暂无保存的方案，保存后可随时在不同 VPS 配置间切换。
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {profiles.map((profile) => (
                <li key={profile.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-slate-900">
                      {profile.name}
                    </div>
                    <div className="truncate font-mono text-[11px] text-slate-500">
                      argo:{profile.config.argoMode} · {profile.config.commandAlias} ·{' '}
                      {new Date(profile.updatedAt).toLocaleDateString('zh-CN')}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onLoadProfile(profile);
                        onClose();
                      }}
                      className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      载入
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteProfile(profile.id)}
                      aria-label={`删除方案「${profile.name}」`}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
