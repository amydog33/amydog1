import { ALL_PROTOCOL_KEYS, DEFAULT_CONFIG, type NetBoxKitConfig, type SavedProfile } from '../types/netboxkit';

const STORAGE_KEY_PROFILES = 'netboxkit_studio_profiles_v2';
const STORAGE_KEY_DRAFT = 'netboxkit_studio_draft_v3';

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function mergeConfig(partial: unknown): NetBoxKitConfig {
  if (!isRecord(partial)) return DEFAULT_CONFIG;
  const merged: NetBoxKitConfig = {
    ...DEFAULT_CONFIG,
    ...partial,
  } as NetBoxKitConfig;
  if (typeof merged.repoUrl === 'string' && /your-name\/(private-argosbx|netboxkit)/i.test(merged.repoUrl)) {
    merged.repoUrl = DEFAULT_CONFIG.repoUrl;
  }

  for (const key of ALL_PROTOCOL_KEYS) {
    const raw = partial[key];
    if (isRecord(raw)) {
      merged[key] = { ...DEFAULT_CONFIG[key], ...raw } as NetBoxKitConfig[typeof key];
    } else {
      merged[key] = DEFAULT_CONFIG[key];
    }
  }
  return merged;
}

export function loadDraftConfig(): NetBoxKitConfig {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_DRAFT);
    if (!raw) return DEFAULT_CONFIG;
    return mergeConfig(JSON.parse(raw));
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function saveDraftConfig(config: NetBoxKitConfig): void {
  try {
    window.localStorage.setItem(STORAGE_KEY_DRAFT, JSON.stringify(config));
  } catch {
    // Ignore quota errors
  }
}

export function loadSavedProfiles(): SavedProfile[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_PROFILES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is SavedProfile => {
        return (
          isRecord(item) &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          typeof item.updatedAt === 'string'
        );
      })
      .map((item) => ({
        ...item,
        config: mergeConfig(item.config),
      }));
  } catch {
    return [];
  }
}

export function persistSavedProfiles(profiles: SavedProfile[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY_PROFILES, JSON.stringify(profiles));
  } catch {
    // Ignore quota errors
  }
}
