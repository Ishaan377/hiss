import { useEffect, useRef, useState } from 'react';
import { MicError, Microphone, type MicProblem } from '../../audio/microphone.ts';
import { HissPlayer } from '../../audio/player.ts';

type State = 'off' | 'asking' | 'on' | MicProblem;

const REFUSED: Record<MicProblem, string> = {
  refused: 'This page isn’t allowed to use the microphone. Allow it beside the web address, then try again.',
  missing: 'We couldn’t find a microphone on this device.',
  insecure: 'Browsers only share the microphone on secure pages. Open the address that starts with https.',
  busy: 'Something else is using the microphone. Close it, then try again.',
};
/** This much quieter than it was in the open counts as covered. */
const COVERED_DB = 6;
const SHOWN_DB = 40;
/** About a second. The hiss fades in, so the first readings are too quiet to compare with. */
const SETTLES_AFTER = 12;

/** The one part of the page with no pretending: this device hisses, and listens to itself. */
export function ForReal() {
  const [state, setState] = useState<State>('off');
  const [level, setLevel] = useState<number | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [most, setMost] = useState(0);
  /** The hiss has sunk into the noise of the room, so it could be quieter still. */
  const [lost, setLost] = useState(false);
  const player = useRef<HissPlayer | null>(null);
  const mic = useRef<Microphone | null>(null);

  const stop = () => {
    player.current?.stop();
    mic.current?.close();
    player.current = null;
    mic.current = null;
  };
  useEffect(() => stop, []);

  const start = async () => {
    setState('asking');
    setLevel(null);
    setOpen(null);
    setMost(0);
    try {
      const hiss = new HissPlayer();
      player.current = hiss;
      await hiss.start();
      const ear = await Microphone.open();
      // Someone may have left the page while the browser was asking.
      if (player.current !== hiss) return ear.close();
      mic.current = ear;
      let smooth: number | null = null;
      let loudest = -Infinity;
      let quietFor = 0;
      let heard = 0;
      ear.onReading((r) => {
        quietFor = r.heard ? 0 : quietFor + 1;
        if (r.heard) smooth = smooth === null ? r.level : smooth + (r.level - smooth) * 0.25;
        // Gone altogether. All we know is that it's no louder than the room.
        else if (quietFor > 6 && smooth !== null) smooth += (Math.min(smooth, r.noise) - smooth) * 0.25;
        if (r.heard) heard++;
        if (smooth === null || heard < SETTLES_AFTER) return;
        setLost(quietFor > 6);
        loudest = Math.max(loudest, smooth);
        setLevel(smooth);
        setOpen(loudest);
        setMost((was) => Math.max(was, loudest - smooth!));
      });
      ear.onLost(() => {
        stop();
        setState('off');
      });
      setState('on');
    } catch (error) {
      stop();
      setState(error instanceof MicError ? error.problem : 'missing');
    }
  };

  const drop = level !== null && open !== null ? open - level : 0;
  const on = state === 'on';
  const full = on && level !== null ? Math.max(0.02, 1 - drop / SHOWN_DB) : 0;
  return (
    <section className="real" data-on={on}>
      <div className="wrap real-grid">
        <div className="real-words">
          <h2>Now try it for real.</h2>
          <p>
            Nothing here is simulated. This device plays the hiss and listens to itself. Cup your hand over the speaker and watch what
            one good seal does.
          </p>
          <div className="actions">
            {on ? (
              <button
                key="stop"
                type="button"
                className="button"
                onClick={() => {
                  stop();
                  setState('off');
                }}
              >
                Stop
              </button>
            ) : (
              <button key="start" type="button" className="button" onClick={() => void start()} aria-disabled={state === 'asking'}>
                {state === 'asking' ? 'Waiting for the microphone' : 'Hiss at yourself'}
              </button>
            )}
          </div>
          <p className="stage-from" role={state in REFUSED ? 'alert' : undefined}>
            {state in REFUSED ? REFUSED[state as MicProblem] : 'It uses your microphone. Nothing is recorded and no sound leaves this device. Earbuds out, volume up.'}
          </p>
        </div>
        <div className="real-meter">
          <div className="real-bar" aria-hidden="true">
            <i style={{ transform: `scaleY(${full})` }} />
            {[0.35, 0.7, 1, 0.7, 0.35].map((share, i) => (
              <span key={i} style={{ height: 10 + share * full * 110 }} />
            ))}
          </div>
          <p aria-live="polite">
            <b>{!on ? 'Silent' : level === null ? 'Listening' : drop >= COVERED_DB ? `${lost ? 'At least ' : ''}${Math.round(drop)} dB quieter` : 'Wide open'}</b>
            {!on
              ? 'The bar fills with whatever this device can hear of its own hiss.'
              : level === null
                ? 'If nothing happens, turn the volume up.'
              : most >= COVERED_DB
                ? `Best seal so far: ${Math.round(most)} dB. On our maps, a leak is anything 5 dB louder than the solid door.`
                : 'This is the hiss alone. Talk over it and the bar should hold still.'}
          </p>
        </div>
      </div>
    </section>
  );
}
