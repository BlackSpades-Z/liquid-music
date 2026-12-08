/**
 * Formats seconds as m:ss (e.g., 3:05).
 * @param {number} seconds
 * @returns {string}
 */
export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Formats remaining time as -m:ss (e.g., -1:42).
 * @param {number} currentTime
 * @param {number} duration
 * @returns {string}
 */
export function formatRemaining(currentTime, duration) {
  if (!Number.isFinite(duration) || duration <= 0) return '-0:00';
  const remaining = Math.max(0, duration - (currentTime || 0));
  return `-${formatTime(remaining)}`;
}
