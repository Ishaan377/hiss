import { useState } from 'react';
import { USUAL_SIZE, type Kind, type Shape } from '../../scan/types.ts';
import { picture } from '../art/scene.ts';
import { paths } from '../router.ts';
import { allScans } from '../storage.ts';

const KINDS: Kind[] = ['fridge', 'door', 'window'];

export function ChooseThing({ choose }: { choose: (shape: Shape) => void }) {
  const [kind, setKind] = useState<Kind>();
  const [width, setWidth] = useState('');
  const [height, setHeight] = useState('');
  const pick = (next: Kind) => {
    setKind(next);
    setWidth(String(USUAL_SIZE[next].widthCm));
    setHeight(String(USUAL_SIZE[next].heightCm));
  };
  const size = (text: string) => Number(text.replace(',', '.'));
  const fine = (cm: number) => cm >= 20 && cm <= 400;
  const good = fine(size(width)) && fine(size(height));

  return (
    <>
      <main className="flow-body">
        <h1 tabIndex={-1}>What are you checking?</h1>
        <div className="kinds" role="group" aria-label="What are you checking?">
          {KINDS.map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => pick(k)}>
              <img src={picture.thing(k)} alt="" />
              {USUAL_SIZE[k].name}
            </button>
          ))}
        </div>
        {kind && (
          <div className="sizes">
            <p>Roughly how big? A guess is fine.</p>
            <label>
              Width
              <span>
                <input inputMode="decimal" value={width} onChange={(e) => setWidth(e.target.value)} aria-invalid={!fine(size(width))} /> cm
              </span>
            </label>
            <label>
              Height
              <span>
                <input inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} aria-invalid={!fine(size(height))} /> cm
              </span>
            </label>
            {!good && <p className="trouble">Use a number between 20 and 400 cm.</p>}
          </div>
        )}
        {!kind && <Earlier />}
      </main>
      <footer className="flow-foot">
        <button
          type="button"
          className="button wide"
          aria-disabled={!kind || !good}
          onClick={() => kind && good && choose({ ...USUAL_SIZE[kind], widthCm: Math.round(size(width)), heightCm: Math.round(size(height)) })}
        >
          {kind ? `Check the ${kind}` : 'Pick one'}
        </button>
      </footer>
    </>
  );
}

function Earlier() {
  const scans = allScans().slice(0, 4);
  if (!scans.length) return null;
  return (
    <nav className="earlier" aria-label="Earlier maps">
      <h2>Earlier maps</h2>
      {scans.map((s) => (
        <a key={s.id} href={paths.result(s.id)}>
          <span>
            {s.shape.name}
            {s.beforeId ? ', after sealing' : ''}
          </span>
          <time dateTime={s.when}>{new Date(s.when).toLocaleString('en', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</time>
        </a>
      ))}
    </nav>
  );
}
