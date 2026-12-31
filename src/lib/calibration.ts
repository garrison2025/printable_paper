import { clampScaleFactor, type PaperSizeId, type Unit } from './units';

const CALIBRATION_STORAGE_KEY = 'gridsheet_printer_profiles_v1';
const PREFS_STORAGE_KEY = 'gridsheet_user_prefs_v1';

export interface PrinterProfile {
  id: string;
  name: string;
  targetUnit: Unit;
  targetLength: number; // 100mm or 4in
  measuredX: number;
  measuredY: number;
  scaleX: number; // bounded [0.90, 1.10]
  scaleY: number; // bounded [0.90, 1.10]
  updatedAt: string;
}

export interface CalibrationStoreState {
  activeProfileId: string;
  profiles: PrinterProfile[];
}

export interface UserPrefs {
  defaultPaperSize: PaperSizeId;
  defaultUnit: Unit;
}

const DEFAULT_PROFILE: PrinterProfile = {
  id: 'default-uncalibrated',
  name: 'Default (100% Uncalibrated)',
  targetUnit: 'mm',
  targetLength: 100,
  measuredX: 100,
  measuredY: 100,
  scaleX: 1,
  scaleY: 1,
  updatedAt: '2026-12-30',
};

function isBrowser(): boolean {
  try { return typeof window !== 'undefined' && !!window.localStorage; } catch { return false; }
}

export function loadCalibrationState(): CalibrationStoreState {
  if (!isBrowser()) {
    return { activeProfileId: DEFAULT_PROFILE.id, profiles: [DEFAULT_PROFILE] };
  }
  try {
    const raw = window.localStorage.getItem(CALIBRATION_STORAGE_KEY);
    if (!raw) {
      return { activeProfileId: DEFAULT_PROFILE.id, profiles: [DEFAULT_PROFILE] };
    }
    const parsed = JSON.parse(raw) as CalibrationStoreState;
    if (!Array.isArray(parsed.profiles) || parsed.profiles.length === 0) {
      return { activeProfileId: DEFAULT_PROFILE.id, profiles: [DEFAULT_PROFILE] };
    }
    const sanitized = parsed.profiles.map((p) => ({
      ...p,
      scaleX: clampScaleFactor(p.scaleX),
      scaleY: clampScaleFactor(p.scaleY),
    }));
    const activeExists = sanitized.some((p) => p.id === parsed.activeProfileId);
    return {
      activeProfileId: activeExists ? parsed.activeProfileId : sanitized[0].id,
      profiles: sanitized,
    };
  } catch {
    return { activeProfileId: DEFAULT_PROFILE.id, profiles: [DEFAULT_PROFILE] };
  }
}

export function saveCalibrationState(state: CalibrationStoreState): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors cleanly
  }
}

export function getActivePrinterProfile(): PrinterProfile {
  const state = loadCalibrationState();
  return state.profiles.find((p) => p.id === state.activeProfileId) || state.profiles[0] || DEFAULT_PROFILE;
}

export function upsertPrinterProfile(profile: PrinterProfile): CalibrationStoreState {
  const state = loadCalibrationState();
  const clean: PrinterProfile = {
    ...profile,
    scaleX: clampScaleFactor(profile.scaleX),
    scaleY: clampScaleFactor(profile.scaleY),
    updatedAt: new Date().toISOString().slice(0, 10),
  };
  const idx = state.profiles.findIndex((p) => p.id === clean.id);
  const profiles = [...state.profiles];
  if (idx >= 0) {
    profiles[idx] = clean;
  } else {
    profiles.push(clean);
  }
  const next: CalibrationStoreState = {
    activeProfileId: clean.id,
    profiles,
  };
  saveCalibrationState(next);
  return next;
}

export function deletePrinterProfile(id: string): CalibrationStoreState {
  const state = loadCalibrationState();
  if (id === DEFAULT_PROFILE.id) return state;
  const profiles = state.profiles.filter((p) => p.id !== id);
  const next: CalibrationStoreState = {
    activeProfileId: state.activeProfileId === id ? DEFAULT_PROFILE.id : state.activeProfileId,
    profiles: profiles.length > 0 ? profiles : [DEFAULT_PROFILE],
  };
  saveCalibrationState(next);
  return next;
}

export function setActivePrinterProfile(id: string): CalibrationStoreState {
  const state = loadCalibrationState();
  if (!state.profiles.some((p) => p.id === id)) return state;
  const next = { ...state, activeProfileId: id };
  saveCalibrationState(next);
  return next;
}

export function resetActiveCalibration(): CalibrationStoreState {
  return setActivePrinterProfile(DEFAULT_PROFILE.id);
}

/**
 * Smart regional paper default: US/CA -> Letter + in, others -> A4 + mm.
 */
export function detectRegionalDefaults(): UserPrefs {
  if (!isBrowser()) return { defaultPaperSize: 'letter', defaultUnit: 'in' };
  try {
    const saved = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<UserPrefs>;
      if (parsed.defaultPaperSize && parsed.defaultUnit) {
        return {
          defaultPaperSize: parsed.defaultPaperSize,
          defaultUnit: parsed.defaultUnit,
        };
      }
    }
  } catch {
    // fallback to locale detection
  }
  const lang = (navigator.language || 'en-US').toUpperCase();
  const isNorthAmerica = lang.endsWith('-US') || lang.endsWith('-CA') || lang === 'EN';
  return isNorthAmerica
    ? { defaultPaperSize: 'letter', defaultUnit: 'in' }
    : { defaultPaperSize: 'a4', defaultUnit: 'mm' };
}

export function saveUserPrefs(prefs: UserPrefs): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}
