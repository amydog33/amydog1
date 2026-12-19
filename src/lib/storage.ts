import { DEFAULT_CONFIG, type ArgoSbxConfig, type SavedProfile } from '../types/argosbx';

const STORAGE_KEY_PROFILES = 'private_argosbx_studio_profiles_v1';
const STORAGE_KEY_DRAFT = 'private_argosbx_studio_draft_v1';

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function mergeConfig(partial: unknown): ArgoSbxConfig {
  if (!isRecord(partial)) return DEFAULT_CONFIG;
  return {
    ...DEFAULT_CONFIG,
    ...partial,
    vlpt: isRecord(partial.vlpt) ? { ...DEFAULT_CONFIG.vlpt, ...partial.vlpt } as ArgoSbxConfig['vlpt'] : DEFAULT_CONFIG.vlpt,
    xhpt: isRecord(partial.xhpt) ? { ...DEFAULT_CONFIG.xhpt, ...partial.xhpt } as ArgoSbxConfig['xhpt'] : DEFAULT_CONFIG.xhpt,
    vxpt: isRecord(partial.vxpt) ? { ...DEFAULT_CONFIG.vxpt, ...partial.vxpt } as ArgoSbxConfig['vxpt'] : DEFAULT_CONFIG.vxpt,
    vwpt: isRecord(partial.vwpt) ? { ...DEFAULT_CONFIG.vwpt, ...partial.vwpt } as ArgoSbxConfig['vwpt'] : DEFAULT_CONFIG.vwpt,
    vmpt: isRecord(partial.vmpt) ? { ...DEFAULT_CONFIG.vmpt, ...partial.vmpt } as ArgoSbxConfig['vmpt'] : DEFAULT_CONFIG.vmpt,
    hypt: isRecord(partial.hypt) ? { ...DEFAULT_CONFIG.hypt, ...partial.hypt } as ArgoSbxConfig['hypt'] : DEFAULT_CONFIG.hypt,
    tupt: isRecord(partial.tupt) ? { ...DEFAULT_CONFIG.tupt, ...partial.tupt } as ArgoSbxConfig['tupt'] : DEFAULT_CONFIG.tupt,
    anpt: isRecord(partial.anpt) ? { ...DEFAULT_CONFIG.anpt, ...partial.anpt } as ArgoSbxConfig['anpt'] : DEFAULT_CONFIG.anpt,
    sspt: isRecord(partial.sspt) ? { ...DEFAULT_CONFIG.sspt, ...partial.sspt } as ArgoSbxConfig['sspt'] : DEFAULT_CONFIG.sspt,
    sopt: isRecord(partial.sopt) ? { ...DEFAULT_CONFIG.sopt, ...partial.sopt } as ArgoSbxConfig['sopt'] : DEFAULT_CONFIG.sopt,
  };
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
