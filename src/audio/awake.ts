/** Keeps the screen on while something is running. Quietly does nothing where phones don't allow it. */
export function keepAwake(): () => void {
  let lock: WakeLockSentinel | null = null;
  let done = false;
  const ask = async () => {
    try {
      const next = await navigator.wakeLock?.request('screen');
      if (done) await next?.release();
      else lock = next ?? null;
    } catch {
      lock = null;
    }
  };
  const again = () => {
    if (document.visibilityState === 'visible') void ask();
  };
  void ask();
  document.addEventListener('visibilitychange', again);
  return () => {
    done = true;
    document.removeEventListener('visibilitychange', again);
    void lock?.release().catch(() => undefined);
  };
}

/** Lets an iPhone play sound even when its ring switch is on silent. */
export function claimAudio(type: 'playback' | 'play-and-record'): void {
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) session.type = type;
}
