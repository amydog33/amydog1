import { DEFAULT_CONFIG, type SavedProfile, type WarpConfig } from '../types/warp';

const STORAGE_KEY_PROFILES = 'private_warp_studio_profiles_v1';
const STORAGE_KEY_DRAFT = 'private_warp_studio_draft_v1';

function isValidConfigObject(val: unknown): val is Partial<WarpConfig> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

export function loadDraftConfig(): WarpConfig {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_DRAFT);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw);
    if (!isValidConfigObject(parsed)) return DEFAULT_CONFIG;
    return { ...DEFAULT_CONFIG, ...parsed };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function saveDraftConfig(config: WarpConfig): void {
  try {
    window.localStorage.setItem(STORAGE_KEY_DRAFT, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors gracefully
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
          typeof item === 'object' &&
          item !== null &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          typeof item.updatedAt === 'string' &&
          isValidConfigObject(item.config)
        );
      })
      .map((item) => ({
        ...item,
        config: { ...DEFAULT_CONFIG, ...item.config },
      }));
  } catch {
    return [];
  }
}

export function persistSavedProfiles(profiles: SavedProfile[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY_PROFILES, JSON.stringify(profiles));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
