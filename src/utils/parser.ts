import { EnergyLevel, TimeSlot } from '@/types/models';
import { addDays, getTodayStr } from '@/utils/date';

export interface ParsedQuickTask {
  title: string;
  date: string;
  dateTag: string | null; // e.g. 'Yarın', 'Bugün'
  time_label: string | null;
  time_slot: TimeSlot;
  duration_min: number;
  energy_level: EnergyLevel;
}

const LOW_ENERGY_KEYWORDS = [
  'su',
  'ilaç',
  'vitamin',
  'topla',
  'oda',
  'duş',
  'oku',
  'kitap',
  'not',
  'kolay',
  'hafif',
  'düşük',
  'dusuk',
  'esne',
  'mail',
  'mesaj',
];

const HIGH_ENERGY_KEYWORDS = [
  'oop',
  'kod',
  'algoritma',
  'siber',
  'ders',
  'sınav',
  'sinav',
  'proje',
  'çalış',
  'calis',
  'modül',
  'modul',
  'ödev',
  'odev',
  'yüksek',
  'yuksek',
  'zor',
  'spor',
  'koşu',
  'kosu',
];

function inferSlotFromHour(hour: number): TimeSlot {
  if (hour >= 5 && hour < 12) return 'sabah';
  if (hour >= 12 && hour < 17) return 'ogle';
  if (hour >= 17 && hour < 21) return 'aksam';
  return 'gece';
}

/**
 * Smart Turkish natural-language quick-add parser.
 * Example: "Yarın 14:00 Siber Vatan 50dk"
 * -> date: tomorrow, time_label: '14:00', time_slot: 'ogle', duration_min: 50, energy_level: 'high', title: 'Siber Vatan'
 */
export function parseQuickTaskInput(
  raw: string,
  fallbackDate: string = getTodayStr()
): ParsedQuickTask {
  let working = raw.trim();
  let date = fallbackDate;
  let dateTag: string | null = null;
  let timeLabel: string | null = null;
  let timeSlot: TimeSlot | null = null;
  let durationMin: number | null = null;
  let explicitEnergy: EnergyLevel | null = null;

  // 1. Date tokens (bugün / yarın / öbür gün)
  if (/\byar[ıi]n\b/i.test(working)) {
    date = addDays(getTodayStr(), 1);
    dateTag = 'Yarın';
    working = working.replace(/\byar[ıi]n\b/gi, ' ');
  } else if (/\bbug[üu]n\b/i.test(working)) {
    date = getTodayStr();
    dateTag = 'Bugün';
    working = working.replace(/\bbug[üu]n\b/gi, ' ');
  }

  // 2. Explicit clock time (14:00, 18.30, saat 20)
  const clockMatch = working.match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/);
  if (clockMatch) {
    const h = Number(clockMatch[1]);
    const m = Number(clockMatch[2]);
    timeLabel = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    timeSlot = inferSlotFromHour(h);
    working = working.replace(clockMatch[0], ' ');
  } else {
    const saatMatch = working.match(/\bsaat\s+([01]?\d|2[0-3])\b/i);
    if (saatMatch) {
      const h = Number(saatMatch[1]);
      timeLabel = `${String(h).padStart(2, '0')}:00`;
      timeSlot = inferSlotFromHour(h);
      working = working.replace(saatMatch[0], ' ');
    }
  }

  // 3. Duration tokens (50dk, 45 dk, 1.5 saat, 1,5 saat, 2 saat, 1sa 30dk)
  const hourMinMatch = working.match(/\b(\d+)\s*(?:saat|sa)\s*(\d+)\s*(?:dakika|dk)\b/i);
  if (hourMinMatch) {
    durationMin = Number(hourMinMatch[1]) * 60 + Number(hourMinMatch[2]);
    working = working.replace(hourMinMatch[0], ' ');
  } else {
    const hourMatch = working.match(/\b(\d+(?:[.,]\d+)?)\s*(?:saat|sa)\b/i);
    if (hourMatch) {
      const hours = Number(hourMatch[1].replace(',', '.'));
      if (!Number.isNaN(hours) && hours > 0) {
        durationMin = Math.round(hours * 60);
        working = working.replace(hourMatch[0], ' ');
      }
    } else {
      const minMatch = working.match(/\b(\d+)\s*(?:dakika|dk)\b/i);
      if (minMatch) {
        const mins = Number(minMatch[1]);
        if (mins > 0 && mins <= 360) {
          durationMin = mins;
          working = working.replace(minMatch[0], ' ');
        }
      }
    }
  }

  // 4. Time slot keywords (sabah / öğle / akşam / gece)
  if (!timeSlot) {
    if (/\bsabah\b/i.test(working)) {
      timeSlot = 'sabah';
      working = working.replace(/\bsabah\b/gi, ' ');
    } else if (/\b[öo][ğg]le(?:n)?\b/i.test(working)) {
      timeSlot = 'ogle';
      working = working.replace(/\b[öo][ğg]le(?:n)?\b/gi, ' ');
    } else if (/\bak[şs]am\b/i.test(working)) {
      timeSlot = 'aksam';
      working = working.replace(/\bak[şs]am\b/gi, ' ');
    } else if (/\bgece\b/i.test(working)) {
      timeSlot = 'gece';
      working = working.replace(/\bgece\b/gi, ' ');
    }
  }

  // 5. Explicit energy keywords (#kolay / #zor / yüksek efor / düşük efor)
  if (/\b(?:d[üu][şs][üu]k\s*efor|#?kolay|#?hafif)\b/i.test(working)) {
    explicitEnergy = 'low';
    working = working.replace(/\b(?:d[üu][şs][üu]k\s*efor|#?kolay|#?hafif)\b/gi, ' ');
  } else if (/\b(?:y[üu]ksek\s*efor|#?zor|#?a[ğg][ıi]r)\b/i.test(working)) {
    explicitEnergy = 'high';
    working = working.replace(/\b(?:y[üu]ksek\s*efor|#?zor|#?a[ğg][ıi]r)\b/gi, ' ');
  }

  const cleanTitle = working.replace(/\s+/g, ' ').trim() || raw.trim();
  const lowerAll = raw.toLowerCase();

  const finalDuration = durationMin ?? 30;
  let finalEnergy: EnergyLevel = explicitEnergy ?? 'normal';
  if (!explicitEnergy) {
    if (
      LOW_ENERGY_KEYWORDS.some((kw) => lowerAll.includes(kw)) ||
      (durationMin !== null && durationMin <= 15)
    ) {
      finalEnergy = 'low';
    } else if (
      HIGH_ENERGY_KEYWORDS.some((kw) => lowerAll.includes(kw)) ||
      (durationMin !== null && durationMin >= 45)
    ) {
      finalEnergy = 'high';
    }
  }

  return {
    title: cleanTitle,
    date,
    dateTag,
    time_label: timeLabel,
    time_slot: timeSlot ?? 'esnek',
    duration_min: Math.max(5, Math.min(300, finalDuration)),
    energy_level: finalEnergy,
  };
}
