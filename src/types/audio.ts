export type MusicCategory =
  | 'THEME'
  | 'INVESTIGATION'
  | 'TENSION'
  | 'COMBAT'
  | 'OTHER';

export type ActiveMusicMode = 'DEFAULT' | 'TRACK' | 'NONE';

export interface MusicTrackInfo {
  id: string;
  title: string;
  category: MusicCategory;
  durationSec: number | null;
  originalName: string | null;
  mimeType: string;
  sizeBytes: number;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  streamUrl: string;
}

export interface SystemAudioState {
  activeMode: ActiveMusicMode;
  activeTrackId: string | null;
  activeTrack: MusicTrackInfo | null;
  tableVolume: number;
}

export const MUSIC_CATEGORY_LABELS: Record<MusicCategory, string> = {
  THEME: 'Tema',
  INVESTIGATION: 'Investigação',
  TENSION: 'Tensão',
  COMBAT: 'Combate',
  OTHER: 'Outras',
};

export const MUSIC_CATEGORY_ORDER: MusicCategory[] = [
  'THEME',
  'INVESTIGATION',
  'TENSION',
  'COMBAT',
  'OTHER',
];

export function formatDuration(sec: number | null | undefined): string {
  if (typeof sec !== 'number' || !Number.isFinite(sec) || sec <= 0) {
    return '--:--';
  }
  const total = Math.round(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
