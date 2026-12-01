import { formatExpiryDateTime, formatRemainingDuration } from '@/lib/utils';
import type { DurationUnit } from '../types/demo-users.types';

export { formatExpiryDateTime, formatRemainingDuration };

export function previewExpiryFromDuration(
  valueStr: string | undefined,
  unit: DurationUnit,
  baseIso?: string | null,
): string | null {
  const num = Number((valueStr ?? '').trim());
  if (!Number.isInteger(num) || num < 1) return null;

  const multiplierMs: Record<DurationUnit, number> = {
    minutes: 60_000,
    hours: 3_600_000,
    days: 86_400_000,
  };
  const anchorMs = baseIso ? Math.max(Date.now(), new Date(baseIso).getTime()) : Date.now();
  const target = new Date(anchorMs + num * multiplierMs[unit]);
  if (Number.isNaN(target.getTime())) return null;
  return formatExpiryDateTime(target.toISOString());
}
