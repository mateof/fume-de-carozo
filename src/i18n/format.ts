export const EMPTY_TIME = '-:--.--';

export function formatTime(seconds: number): string {
  const hundredths = Math.max(0, Math.floor(seconds * 100 + 1e-6));
  const minutes = Math.floor(hundredths / 6000);
  const rest = hundredths % 6000;
  const whole = String(Math.floor(rest / 100)).padStart(2, '0');
  return `${minutes}:${whole}.${String(rest % 100).padStart(2, '0')}`;
}

export function formatGap(seconds: number): string {
  return `+${Math.max(0, seconds).toFixed(2)}`;
}
