import type { Kind, Shape } from '../../scan/types.ts';
import { Qr } from '../art/Qr.tsx';
import { linkTo, paths } from '../router.ts';

const PLACE: Record<Kind, string> = {
  fridge: 'Put it on the middle shelf with its speaker facing the door, then shut the fridge.',
  door: 'Leave it on the far side, about one step back from the door, then shut the door.',
  window: 'Put it outside on the sill, or in the next room for an inside window, then shut the window.',
};

interface Props {
  shape: Shape;
  again: boolean;
  asking: boolean;
  /** Lab scans keep their sound, so say so. */
  recording: boolean;
  back?: () => void;
  ready: () => void;
}

export function SetUpPhone({ shape, again, asking, recording, back, ready }: Props) {
  return (
    <>
      <main className="flow-body">
        <h1 tabIndex={-1}>{again ? 'Same again, now it’s sealed.' : 'Set the other phone hissing.'}</h1>
        <ol className="todo">
          <li>
            <span>Open this code on another phone, a tablet or a laptop.</span>
            <Qr address={linkTo(paths.hiss)} label="Code that opens the hissing page on another device" />
            <p className="address">Or go to {linkTo(paths.hiss).replace(/^https?:\/\//, '')}</p>
          </li>
          <li>
            <span>Turn its volume all the way up and tap Start hissing.</span>
          </li>
          <li>
            <span>{PLACE[shape.kind]}</span>
          </li>
        </ol>
      </main>
      <footer className="flow-foot">
        <p className="small-print">
          {recording
            ? 'Lab scan: the sound of each slide will be kept on this phone until you save or close it.'
            : 'Your browser will ask to use the microphone. The sound stays on this phone and isn’t recorded.'}
        </p>
        <button type="button" className="button wide" onClick={ready}>
          {asking ? 'Waiting for the microphone' : 'Start listening'}
        </button>
        {back && (
          <button type="button" className="quiet" onClick={back}>
            Back
          </button>
        )}
      </footer>
    </>
  );
}
