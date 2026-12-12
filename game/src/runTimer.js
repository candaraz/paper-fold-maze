// The run clock and step counter: every run is timed and counted.
// The timer runs only while playing, steps rise once per cell entered,
// and a wrong turn costs both — that is the price of a dead end.

export function createRunTimer(timeLimitSeconds) {
  return {
    elapsed: 0,
    steps: 0,
    flipsUsed: 0,
    timeLimit: timeLimitSeconds,
    running: false,
  };
}

export function formatRunTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return minutes + ":" + String(rest).padStart(2, "0");
}

export function timeRemaining(timer) {
  return Math.max(0, timer.timeLimit - timer.elapsed);
}

export function timeExpired(timer) {
  return timer.elapsed >= timer.timeLimit;
}
