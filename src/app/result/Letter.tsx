import { useState } from 'react';
import { letterFor } from '../../scan/letter.ts';
import type { Leak } from '../../scan/profile.ts';
import type { Shape } from '../../scan/types.ts';

export function Letter({ shape, leaks, when }: { shape: Shape; leaks: Leak[]; when: Date }) {
  const [text, setText] = useState(() => letterFor(shape, leaks, when));
  const [done, setDone] = useState('');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone('Copied.');
    } catch {
      setDone('Couldn’t copy. Select the text and copy it by hand.');
    }
  };
  const canShare = typeof navigator.share === 'function';

  return (
    <section className="letter">
      <div>
        <h2>Renting? Ask your landlord.</h2>
        <p>Here’s a note with what you found. Fill in the brackets and send it any way you like.</p>
      </div>
      <div className="letter-paper">
        <label className="visually-hidden" htmlFor="letter">
          Note to your landlord
        </label>
        <textarea id="letter" value={text} onChange={(e) => setText(e.target.value)} rows={16} />
        <div className="actions">
          <button type="button" className="button small" onClick={() => void copy()}>
            Copy
          </button>
          {canShare && (
            <button type="button" className="button small second" onClick={() => void navigator.share({ text }).catch(() => undefined)}>
              Share
            </button>
          )}
          <a className="button small second" href={`mailto:?subject=${encodeURIComponent(`Gaps round the ${shape.kind}`)}&body=${encodeURIComponent(text)}`}>
            Email
          </a>
          <p aria-live="polite">{done}</p>
        </div>
      </div>
    </section>
  );
}
