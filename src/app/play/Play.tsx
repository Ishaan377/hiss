import { useEffect, useRef, useState } from 'react';
import { HissPlayer } from '../../audio/player.ts';
import { Logo } from '../art/Logo.tsx';
import { Qr } from '../art/Qr.tsx';
import { linkTo, paths } from '../router.ts';

/** The phone that goes in the fridge. */
export function Play() {
  const player = useRef<HissPlayer | null>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => () => player.current?.stop(), []);

  const start = async () => {
    player.current ??= new HissPlayer();
    try {
      await player.current.start();
      setPlaying(true);
      setFailed(false);
    } catch {
      player.current.stop();
      setFailed(true);
    }
  };
  const stop = () => {
    player.current?.stop();
    setPlaying(false);
  };

  return (
    <div className={playing ? 'flow play hissing' : 'flow play'}>
      <header className="flow-top">
        <Logo />
      </header>
      <main className="flow-body">
        <div className="play-words" aria-live="polite">
          <h1 tabIndex={-1}>{playing ? 'Hissing.' : 'This one hisses.'}</h1>
          <p>
            {playing
              ? 'Now shut me in the fridge, or behind a closed door or window, about one step back from it. Leave this screen on.'
              : 'Turn the volume all the way up first. Turn off silent mode too, and disconnect any earbuds.'}
          </p>
          {failed && <p className="trouble">This browser wouldn’t play the sound. Try tapping again, or use another browser.</p>}
        </div>
        {playing && (
          <div className="bars" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={i} />
            ))}
          </div>
        )}
        <div className="play-pair">
          <Qr address={linkTo(paths.scan)} label="Code that opens the listening page on another phone" />
          <p>
            <b>On the listening phone,</b> point the camera here, or open this same site and tap <i>Find a leak at home</i>.
          </p>
        </div>
      </main>
      <footer className="flow-foot">
        {playing ? (
          <button type="button" className="button second wide" onClick={stop}>
            Stop
          </button>
        ) : (
          <button type="button" className="button wide" onClick={() => void start()}>
            Start hissing
          </button>
        )}
      </footer>
    </div>
  );
}
