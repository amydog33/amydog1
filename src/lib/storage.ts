import { ALL_PROTOCOL_KEYS, DEFAULT_CONFIG, type ArgoSbxConfig, type SavedProfile } from '../types/argosbx';

const STORAGE_KEY_PROFILES = 'private_argosbx_studio_profiles_v2';
const STORAGE_KEY_DRAFT = 'private_argosbx_studio_draft_v2';

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function mergeConfig(partial: unknown): ArgoSbxConfig {
  if (!isRecord(partial)) return DEFAULT_CONFIG;
  const merged: ArgoSbxConfig = {
    ...DEFAULT_CONFIG,
    ...partial,
  } as ArgoSbxConfig;

  for (const key of ALL_PROTOCOL_KEYS) {
    const raw = partial[key];
    if (isRecord(raw)) {
      merged[key] = { ...DEFAULT_CONFIG[key], ...raw } as ArgoSbxConfig[typeof key];
    } else {
      merged[key] = DEFAULT_CONFIG[key];
    }
  }
  return merged;
}

export function loadDraftConfig(): ArgoSbxConfig {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_DRAFT);
    if (!raw) return DEFAULT_CONFIG;
    return mergeConfig(JSON.parse(raw));
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function saveDraftConfig(config: ArgoSbxConfig): void {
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
