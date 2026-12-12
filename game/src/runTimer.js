// Run timer and counters: every level is a timed, counted run. The clock
// counts down from the level limit; steps and flips are tallied for the
// HUD and the win summary.
export function createRunTimer(limitSeconds) {
  return { limit: limitSeconds, remaining: limitSeconds, elapsed: 0, running: false, expired: false };
}

export function tickRunTimer(timer, dtSeconds) {
  if (!timer.running || timer.expired) return timer;
  timer.elapsed += dtSeconds;
  timer.remaining = Math.max(0, timer.limit - timer.elapsed);
  if (timer.remaining <= 0) timer.expired = true;
  return timer;
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

export function createRunCounters() {
  return { steps: 0, bumps: 0 };
}
