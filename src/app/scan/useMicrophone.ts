import { useCallback, useEffect, useRef, useState } from 'react';
import { MicError, Microphone, type MicProblem, type TimedReading } from '../../audio/microphone.ts';
import { notePhone } from '../lab/kept.ts';

export type MicState = { status: 'off' | 'asking' | 'on' } | { status: 'failed'; problem: MicProblem | 'lost' };

/** One microphone for the whole scan, closed when the person leaves. */
export function useMicrophone() {
  const mic = useRef<Microphone | null>(null);
  const [state, setState] = useState<MicState>({ status: 'off' });

  const close = useCallback(() => {
    mic.current?.close();
    mic.current = null;
  }, []);
  useEffect(() => close, [close]);

  const open = useCallback(async (): Promise<boolean> => {
    if (mic.current) return true;
    setState({ status: 'asking' });
    try {
      const opened = await Microphone.open();
      mic.current = opened;
      notePhone(opened.about);
      opened.onLost(() => {
        close();
        setState({ status: 'failed', problem: 'lost' });
      });
      setState({ status: 'on' });
      return true;
    } catch (error) {
      setState({ status: 'failed', problem: error instanceof MicError ? error.problem : 'missing' });
      return false;
    }
  }, [close]);

  return { state, open, mic };
}

/** Calls `tell` with every reading for as long as the screen using it is up. */
export function useReadings(mic: { current: Microphone | null }, tell: (reading: TimedReading) => void): void {
  const latest = useRef(tell);
  latest.current = tell;
  useEffect(() => mic.current?.onReading((reading) => latest.current(reading)), [mic]);
}
