import { useRef, useState } from 'react';
import type { Microphone } from '../../audio/microphone.ts';
import type { Kind } from '../../scan/types.ts';
import { useReadings } from './useMicrophone.ts';

const REMEMBER = 14;
const PATIENCE = 60;

/** Makes sure the two phones can hear each other before anyone starts sliding. */
export function HearHiss({ mic, kind, next }: { mic: { current: Microphone | null }; kind: Kind; next: () => void }) {
  const recent = useRef<boolean[]>([]);
  const count = useRef(0);
  const [clarity, setClarity] = useState(0);
  const [found, setFound] = useState(false);
  const [slow, setSlow] = useState(false);
  const [tooLoud, setTooLoud] = useState(false);

  useReadings(mic, (reading) => {
    recent.current = [...recent.current.slice(1 - REMEMBER), reading.heard];
    count.current++;
    setClarity((was) => was + (reading.clarity - was) * 0.35);
    setTooLoud(reading.peak > 0.98);
    const heard = recent.current.filter(Boolean).length;
    if (recent.current.length >= 8) setFound(heard >= recent.current.length * 0.6);
    if (count.current > PATIENCE) setSlow(true);
  });

  return (
    <>
      <main className="flow-body">
        <h1 tabIndex={-1} aria-live="polite">
          {found ? 'There it is.' : 'Listening for the hiss.'}
        </h1>
        <div className="ear" data-found={found} aria-hidden="true">
          {Array.from({ length: 9 }, (_, i) => (
            <span key={i} style={{ height: `${10 + clarity * (1 - Math.abs(i - 4) / 6) * 90}%` }} />
          ))}
        </div>
        {tooLoud ? (
          <p className="trouble">That’s too loud for this microphone. Turn the other phone down a little.</p>
        ) : found ? (
          <p>The two phones can hear each other. You can ignore the television from here on. We will too.</p>
        ) : (
          <p>Hold the bottom of this phone, where the microphone is, close to the edge of the {kind}.</p>
        )}
        {!found && slow && (
          <ul className="cant">
            <li>Is the other phone hissing, with its screen still on?</li>
            <li>Is its volume all the way up?</li>
            <li>Try opening the {kind} a crack. If that works, it may just be sealed well.</li>
          </ul>
        )}
      </main>
      <footer className="flow-foot">
        {(found || slow) && (
          <button type="button" className={found ? 'button wide' : 'button second wide'} onClick={next}>
            {found ? 'Next' : 'Carry on anyway'}
          </button>
        )}
      </footer>
    </>
  );
}
