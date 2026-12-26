import { useMemo, useRef, useState } from 'react';
import type { TimedReading } from '../../audio/microphone.ts';
import { solidFrom } from '../../scan/build.ts';
import { agreement, CARD_MM, smokeSpots, type SmokeSpot } from '../../scan/lab.ts';
import { loadEar } from '../../scan/ear.ts';
import { buildProfile } from '../../scan/profile.ts';
import { readScan } from '../../scan/read.ts';
import { edgeLength, type Scan, type Shape } from '../../scan/types.ts';
import { spotOn } from '../art/geometry.ts';
import { LeakMap } from '../art/LeakMap.tsx';
import { Logo } from '../art/Logo.tsx';
import { paths } from '../router.ts';
import { useMicrophone, useReadings } from '../scan/useMicrophone.ts';
import { allScans } from '../storage.ts';
import { isRecording, notedPhone, saveFile, setRecording } from './kept.ts';

interface SmokeRun {
  when: string;
  scanId: string;
  shape: Shape;
  spots: SmokeSpot[];
}
interface CardRun {
  when: string;
  rows: { cards: number; level: number; heard: boolean }[];
}
interface LabBook {
  smoke: SmokeRun[];
  cards: CardRun[];
}

const KEY = 'hiss.lab.v1';

function readBook(): LabBook {
  try {
    return { smoke: [], cards: [], ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return { smoke: [], cards: [] };
  }
}

/** Where we test Hiss against the real world. Not linked from the site. */
export function Lab() {
  const [book, setBook] = useState(readBook);
  const [recording, setOn] = useState(isRecording);
  const add = (next: LabBook) => {
    setBook(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  };
  const scans = allScans();

  return (
    <div className="result lab">
      <header className="flow-top wrap">
        <Logo />
      </header>
      <main className="wrap">
        <h1 tabIndex={-1}>Lab.</h1>

        <section>
          <h2>1. Scan real things</h2>
          <p>Eight to ten doors, windows and fridges, in as many homes as you can. Scan each one twice to see if the map repeats.</p>
          <label className="tick">
            <input
              type="checkbox"
              checked={recording}
              onChange={(e) => {
                setRecording(e.target.checked);
                setOn(e.target.checked);
              }}
            />
            Keep the sound of my scans, for the demo on the home page
          </label>
          <a className="button" href={paths.scan}>
            Start a scan
          </a>
        </section>

        <SmokeTest scans={scans} done={(run) => add({ ...book, smoke: [...book.smoke, run] })} />
        <CardTest done={(run) => add({ ...book, cards: [...book.cards, run] })} />

        <section>
          <h2>4. Hand it over</h2>
          <p>
            {scans.length} {scans.length === 1 ? 'map' : 'maps'}, {book.smoke.length} smoke {book.smoke.length === 1 ? 'test' : 'tests'},{' '}
            {book.cards.length} card {book.cards.length === 1 ? 'test' : 'tests'} so far.
          </p>
          <button type="button" className="button" onClick={() => saveFile('hiss-lab.json', { phone: notedPhone(), scans, ...book })}>
            Save everything
          </button>
        </section>
      </main>
    </div>
  );
}

function SmokeTest({ scans, done }: { scans: Scan[]; done: (run: SmokeRun) => void }) {
  const [scan, setScan] = useState<Scan>();
  const [spots, setSpots] = useState<SmokeSpot[]>([]);
  const at = spots.findIndex((s) => s.smokeMoved === undefined);
  const finished = spots.length > 0 && at < 0;
  const empty = useMemo(() => (scan ? buildProfile({ ...scan, edges: [] }) : undefined), [scan]);

  const answer = (smokeMoved: boolean) => {
    const next = spots.map((s, i) => (i === at ? { ...s, smokeMoved } : s));
    setSpots(next);
    if (scan && next.every((s) => s.smokeMoved !== undefined)) done({ when: new Date().toISOString(), scanId: scan.id, shape: scan.shape, spots: next });
  };
  const { agreed, checked } = agreement(spots);

  return (
    <section>
      <h2>2. Blind smoke test</h2>
      <p>
        Shut every door and window. Turn on a kitchen or bathroom exhaust fan so air is pulled in through the gaps. Hold a lit
        incense stick where it says. Nobody is told which places Hiss thinks are leaks.
      </p>
      {!spots.length && (
        <div className="earlier">
          {scans.length ? (
            scans.map((s) => (
              <button
                key={s.id}
                type="button"
                className="quiet"
                onClick={() => {
                  setScan(s);
                  void loadEar()
                    .catch(() => undefined)
                    .then((ear) => setSpots(smokeSpots(readScan(s, ear).profile, s.shape, Math.random)));
                }}
              >
                {s.shape.name}, {new Date(s.when).toLocaleString('en', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
              </button>
            ))
          ) : (
            <p>Make a map first.</p>
          )}
        </div>
      )}
      {scan && empty && at >= 0 && (
        <div className="smoke">
          <LeakMap shape={scan.shape} profile={empty} label={spots[at].where}>
            {(frame) => {
              const { x, y } = spotOn(frame, spots[at].edge, spots[at].cm / edgeLength(scan.shape, spots[at].edge));
              return <circle cx={x} cy={y} r={11} className="blue-fill" />;
            }}
          </LeakMap>
          <div>
            <p className="smoke-where">
              {at + 1} of {spots.length}: {spots[at].where}
            </p>
            <div className="actions">
              <button type="button" className="button" onClick={() => answer(true)}>
                Smoke moved
              </button>
              <button type="button" className="button second" onClick={() => answer(false)}>
                Smoke rose straight
              </button>
            </div>
          </div>
        </div>
      )}
      {finished && (
        <p className="smoke-where" aria-live="polite">
          Smoke and Hiss agreed on {agreed} of {checked}. Saved.
        </p>
      )}
    </section>
  );
}

const MOST_CARDS = 6;

function CardTest({ done }: { done: (run: CardRun) => void }) {
  const { state, open, mic } = useMicrophone();
  return (
    <section>
      <h2>3. Card test</h2>
      <p>
        Shut the hissing phone in a cupboard or box with a flat lid. Old bank cards are {CARD_MM} mm thick, so a stack of them props the lid
        open by an exact amount. Keep the listening phone in the same place, a finger’s width from the gap.
      </p>
      {state.status === 'on' ? (
        <CardRows mic={mic} done={done} />
      ) : (
        <button type="button" className="button" onClick={() => void open()}>
          Turn on the microphone
        </button>
      )}
      {state.status === 'failed' && <p className="trouble">The microphone didn’t start ({state.problem}).</p>}
    </section>
  );
}

function CardRows({ mic, done }: { mic: ReturnType<typeof useMicrophone>['mic']; done: (run: CardRun) => void }) {
  const [rows, setRows] = useState<CardRun['rows']>([]);
  const [busy, setBusy] = useState(false);
  const readings = useRef<TimedReading[] | null>(null);
  const next = rows.length;

  useReadings(mic, (reading) => {
    if (!readings.current) return;
    readings.current.push(reading);
    if (readings.current.length < 36) return;
    const { db, heard } = solidFrom(readings.current);
    readings.current = null;
    setBusy(false);
    const all = [...rows, { cards: next, level: Math.round(db * 10) / 10, heard }];
    setRows(all);
    if (all.length > MOST_CARDS) done({ when: new Date().toISOString(), rows: all });
  });

  return (
    <>
      <table>
        <thead>
          <tr>
            <th scope="col">Gap</th>
            <th scope="col">Louder than shut by</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.cards}>
              <th scope="row">{r.cards ? `${(r.cards * CARD_MM).toFixed(1)} mm (${r.cards} ${r.cards === 1 ? 'card' : 'cards'})` : 'Shut'}</th>
              <td>{r.cards ? `${(r.level - rows[0].level).toFixed(1)} dB` : '0 dB'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {next <= MOST_CARDS ? (
        <button
          type="button"
          className="button"
          onClick={() => {
            if (busy) return;
            readings.current = [];
            setBusy(true);
          }}
        >
          {busy ? 'Keep still' : next ? `Measure with ${next} ${next === 1 ? 'card' : 'cards'}` : 'Measure with the lid shut'}
        </button>
      ) : (
        <p className="smoke-where">Done and saved.</p>
      )}
    </>
  );
}
