import { useEffect, useMemo, useState } from 'react';
import { canTrust } from '../../scan/build.ts';
import { inWords } from '../../scan/letter.ts';
import { loadEar, type Ear } from '../../scan/ear.ts';
import { buildProfile, compareScans, STEP_CM, type Leak } from '../../scan/profile.ts';
import { readScan } from '../../scan/read.ts';
import { EDGES, edgeLength, type Scan } from '../../scan/types.ts';
import { howMuchAir, howWide, whatToDo, whereIs } from '../../scan/words.ts';
import { spotOn, type Frame } from '../art/geometry.ts';
import { LeakMap } from '../art/LeakMap.tsx';
import { Logo } from '../art/Logo.tsx';
import { exampleScan } from './example.ts';
import { keptSound, notedPhone, saveFile } from '../lab/kept.ts';
import { go, paths } from '../router.ts';
import { findScan, forgetScan } from '../storage.ts';
import { Letter } from './Letter.tsx';

const SIZE_NAMES = { small: 'Small gap', medium: 'Medium gap', big: 'Big gap' };

export function Result({ id }: { id: string }) {
  const scan = id === exampleScan.id ? exampleScan : findScan(id);
  return (
    <div className="result">
      <header className="flow-top wrap">
        <Logo />
        <a className="button small" href={paths.scan}>
          Check another
        </a>
      </header>
      {!scan ? <Missing /> : canTrust(scan) ? <Listened scan={scan} /> : <NotHeard scan={scan} />}
    </div>
  );
}

function Missing() {
  return (
    <main className="wrap result-plain">
      <h1 tabIndex={-1}>That map isn’t here.</h1>
      <p>Maps are kept in the browser that made them. This one may have been cleared, or made on another phone.</p>
      <a className="button" href={paths.scan}>
        Find a leak
      </a>
    </main>
  );
}

function NotHeard({ scan }: { scan: Scan }) {
  return (
    <main className="wrap result-plain">
      <h1 tabIndex={-1}>We never really heard the hiss.</h1>
      <p>
        So we can’t say whether the {scan.shape.kind} leaks. Either it’s sealed very well, or the other phone was too quiet. Turn
        its volume right up, move it closer to the {scan.shape.kind}, and try again.
      </p>
      <a className="button" href={paths.scan}>
        Try again
      </a>
    </main>
  );
}

function title(leaks: Leak[], skipped: number): string {
  if (leaks.length) return `${inWords(leaks.length).replace(/^./, (c) => c.toUpperCase())} ${leaks.length === 1 ? 'leak' : 'leaks'}.`;
  return skipped ? 'No gaps where you checked.' : 'Sealed tight.';
}

/** Waits for the network, which is a moment's download the first time. Without it the map is read by loudness alone. */
function Listened({ scan }: { scan: Scan }) {
  const [ear, setEar] = useState<Ear | null | undefined>(scan.margin ? undefined : null);
  useEffect(() => {
    if (ear === undefined) loadEar().then(setEar, () => setEar(null));
  }, [ear]);
  return ear === undefined ? <div className="waiting" /> : <Leaks scan={scan} ear={ear ?? undefined} />;
}

function Leaks({ scan, ear }: { scan: Scan; ear?: Ear }) {
  const { profile, leaks, air } = useMemo(() => readScan(scan, ear), [scan, ear]);
  const before = findScan(scan.beforeId);
  const skipped = EDGES.filter((edge) => !scan.edges.some((e) => e.edge === edge));
  const { shape } = scan;
  const example = scan.id === exampleScan.id;

  return (
    <main className="wrap">
      <div className="result-grid">
        <LeakMap shape={shape} profile={profile} className="result-map" label={describe(leaks, scan)}>
          {(frame) => leaks.map((leak, i) => <Marker key={i} n={i + 1} leak={leak} frame={frame} scan={scan} />)}
        </LeakMap>
        <div className="result-words">
          <h1 tabIndex={-1}>{title(leaks, skipped.length)}</h1>
          {example && <p>This is an example, from a simulated window. Yours will look the same.</p>}
          {before && <Change before={before} after={scan} ear={ear} />}
          {!leaks.length && <p>The hiss is no louder at the edges than through the middle.</p>}
          <ol className="leaks">
            {leaks.map((leak, i) => (
              <li key={i}>
                <span className="leak-n" aria-hidden="true">
                  {i + 1}
                </span>
                <div>
                  <h2>{whereIs(leak, shape)}</h2>
                  <p className="leak-size" data-size={leak.size}>
                    {SIZE_NAMES[leak.size]}
                    {leak.widthMm && `, ${howWide(leak.widthMm)}`}
                  </p>
                  <p>{whatToDo(leak, shape)}</p>
                </div>
              </li>
            ))}
          </ol>
          {air !== undefined && <p>{howMuchAir(air)}</p>}
          {skipped.length > 0 && <p>You skipped {listOf(skipped)}, so there may be more there.</p>}
          {example && (
            <a className="button" href={paths.scan}>
              Find a leak at home
            </a>
          )}
          {leaks.length > 0 && !example && (
            <button type="button" className="button" onClick={() => go(paths.scanAgain(scan.id))}>
              I’ve sealed it. Check again
            </button>
          )}
          {shape.kind !== 'fridge' && (
            <p className="warn">
              <b>Before you seal:</b> never block an air vent, or seal a room where gas, wood, kerosene or charcoal burns.
            </p>
          )}
        </div>
      </div>
      {leaks.length > 0 && shape.kind !== 'fridge' && <Letter shape={shape} leaks={leaks} when={new Date(scan.when)} />}
      <div className="result-extras">
        <button type="button" className="quiet" onClick={() => window.print()}>
          Print this map
        </button>
        <button type="button" className="quiet" onClick={() => saveFile(`hiss-${shape.kind}-${scan.id}.json`, { phone: notedPhone(), scan, sound: keptSound(scan.id) })}>
          Save the readings{keptSound(scan.id) ? ' and sound' : ''}
        </button>
        {!example && (
          <button
            type="button"
            className="quiet"
            onClick={() => {
              forgetScan(scan.id);
              go(paths.home);
            }}
          >
            Delete this map
          </button>
        )}
      </div>
    </main>
  );
}

function Marker({ n, leak, frame, scan }: { n: number; leak: Leak; frame: Frame; scan: Scan }) {
  const middle = (leak.fromCm + leak.toCm) / 2 / edgeLength(scan.shape, leak.edge);
  const { x, y, outX, outY } = spotOn(frame, leak.edge, Math.min(1 - STEP_CM / 200, middle));
  return (
    <g transform={`translate(${x - outX * 19} ${y - outY * 19})`} className="marker" aria-hidden="true">
      <circle r={13} className="ink" />
      <text textAnchor="middle" y={5.4}>
        {n}
      </text>
    </g>
  );
}

function Change({ before, after, ear }: { before: Scan; after: Scan; ear?: Ear }) {
  const was = useMemo(() => readScan(before, ear).profile, [before, ear]);
  // How much less hiss there is comes straight from the loudness, whoever read the map.
  const { quieter, worstBeforeDb } = compareScans(buildProfile(before), buildProfile(after));
  const percent = Math.round(quieter * 100);
  if (worstBeforeDb < 5) return null;
  return (
    <div className="change">
      <LeakMap shape={before.shape} profile={was} label="The map before sealing" />
      <p>
        {percent >= 97 ? (
          <>
            <b>Nearly all of it is gone.</b> The hiss that got through before can’t any more.
          </>
        ) : percent >= 10 ? (
          <>
            <b>{percent}% less hiss</b> gets through than before.
          </>
        ) : percent <= -10 ? (
          <>
            <b>More hiss gets through than before.</b> Check the foam isn’t holding it open.
          </>
        ) : (
          <>
            <b>No real change.</b> Make sure the foam fills the gap when it’s shut.
          </>
        )}
      </p>
    </div>
  );
}

function listOf(edges: string[]): string {
  const names = edges.map((e) => (e === 'top' || e === 'bottom' ? `the ${e}` : `the ${e} side`));
  return names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

function describe(leaks: Leak[], scan: Scan): string {
  if (!leaks.length) return `Map of the ${scan.shape.kind} with no gaps.`;
  return `Map of the ${scan.shape.kind}. ${leaks.map((l, i) => `${i + 1}: ${whereIs(l, scan.shape)}`).join('. ')}.`;
}
