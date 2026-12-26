import accuracy from '../../data/simulated-accuracy.json';
import { Logo } from '../art/Logo.tsx';
import { picture } from '../art/scene.ts';
import { paths } from '../router.ts';
import { ExamWall } from './ExamWall.tsx';
import { ForReal } from './ForReal.tsx';
import { Hole } from './Hole.tsx';
import { Journey } from './Journey.tsx';
import { Labs } from './Labs.tsx';
import { Organ } from './Organ.tsx';
import { Stage } from './Stage.tsx';
import { Television } from './Television.tsx';
import { WaveTank } from './WaveTank.tsx';

const [, middling, widest] = accuracy.harsh.gaps;
const roughly = Math.floor((100 * (middling.found + widest.found)) / (middling.gaps + widest.gaps));

export function Home() {
  return (
    <>
      <a className="skip" href="#main">
        Skip to the page
      </a>
      <header className="top wrap">
        <Logo />
        <nav aria-label="Page">
          <a href="#how">How it works</a>
          <a href="#proof">Does it work?</a>
        </nav>
      </header>
      <main id="main">
        <Stage />
        <Journey />
        <Why />
        <Noise />
        <Notes />
        <Proof />
        <CannotDo />
        <ForReal />
        <Careful />
        <Start />
      </main>
      <Footer />
    </>
  );
}

function Why() {
  return (
    <section className="why">
      <Hole />
      <ul className="why-facts wrap">
        <li>
          <b>15%</b>
          <span>
            off heating and cooling, for a typical US home that seals its leaks and adds insulation. That’s{' '}
            <a href="https://www.energystar.gov/saveathome/seal_insulate/methodology">the EPA’s estimate</a>.
          </span>
        </li>
        <li>
          <b>1 in 3</b>
          <span>
            of 737 tenants <a href="https://acorncanada.org/wp-content/uploads/2025/05/McConnell-Report-2025-Final.pdf">surveyed in Canada</a> had drafty windows.
          </span>
        </li>
        <li>
          <b>Smoke</b>
          <span>
            comes in the way heat gets out. For wildfire days,{' '}
            <a href="https://www.canada.ca/en/health-canada/services/publications/healthy-living/guidance-cleaner-air-spaces-during-wildfire-smoke-events.html">Health Canada</a> says to seal windows and doors properly.
          </span>
        </li>
      </ul>
    </section>
  );
}

function Noise() {
  return (
    <section className="noise">
      <div className="wrap">
        <div className="noise-words">
          <h2>You can leave the television on.</h2>
          <p>
            A television fills every pitch at once. Our hiss is 96 thin notes with silence between them, so the phone measures the notes, measures the silences, and takes one from the other. This is the app’s own listening code. Try to
            fool it.
          </p>
        </div>
        <Television />
      </div>
    </section>
  );
}

function Notes() {
  return (
    <section className="singing">
      <div className="wrap">
        <div className="noise-words">
          <h2>Every gap has its own note.</h2>
          <p>
            A gap is a thin pipe, open at both ends. The thicker the door, the lower it sings. We tuned these eight with our own physics engine: they’re as deep as real doors, and together they make an octave.
          </p>
        </div>
        <Organ />
      </div>
    </section>
  );
}

function Proof() {
  return (
    <section className="proof" id="proof">
      <div className="wrap">
        <div className="noise-words">
          <h2>Does it work?</h2>
          <p>We needed thousands of leaky doors, and we had none. So first we built the physics, and then we built the doors.</p>
        </div>
        <WaveTank />
        <p className="tank-note">Sound meeting a door, worked out wave by wave as you watch. Your side is drawn five times stronger, so you can see it.</p>
        <dl className="numbers">
          <div>
            <dt>simulated scans to learn from, with echoes, shaky hands and phones scraping the frame</dt>
            <dd>{accuracy.learnedFrom.toLocaleString('en')}</dd>
          </div>
          <div>
            {/* 477 readings a scan on average, over 160 scans, times 96 notes. */}
            <dt>notes measured along the way, each with its own echo</dt>
            <dd>730 million</dd>
          </div>
          <div>
            <dt>is the whole network. It runs on your phone, with no internet</dt>
            <dd>90 KB</dd>
          </div>
        </dl>
        <Labs />
        <ExamWall />
        <Marks />
      </div>
    </section>
  );
}

function Marks() {
  return (
    <div className="marks">
      <div className="marks-bars">
        {accuracy.gaps.map((g) => (
          <div key={g.label}>
            <p>
              <span>{g.label.replace(/^./, (c) => c.toUpperCase())}</span>
              <b>{g.percent}%</b>
            </p>
            <span className="marks-bar">
              <i style={{ width: `${g.percent}%` }} />
              <em style={{ left: `${g.before}%` }} />
            </span>
          </div>
        ))}
        <p className="marks-key">The white tick is our first version, which only listened for loudness.</p>
      </div>
      <ul className="marks-more">
        <li>
          <b>
            {accuracy.sealedDoorsWithInventedLeak} of {accuracy.sealedDoors}
          </b>
          sealed ones got a leak that wasn’t there. Loudness alone made {accuracy.sealedWrongBefore}.
        </li>
        <li>
          <b>{roughly}%</b>
          of gaps 1 mm or wider, in a second exam made harsher than anything it had learned from.
        </li>
        <li>
          <b>
            {accuracy.sound.widerFound} of {accuracy.sound.wider}
          </b>
          such gaps when we turned {accuracy.sound.scans} scans into real sound and played them to the whole app.
        </li>
      </ul>
    </div>
  );
}

const CANNOT = [
  ['Measure exactly', 'It says “roughly 1 to 2 mm”, and means it.'],
  ['Price a leak', 'That depends on your weather, your heating and your walls.'],
  ['See inside walls', 'Air that takes a long twisting path makes no straight sound.'],
  ['Tell a gap from a rattle', 'A loose pane can hum along and look like one.'],
  ['Replace a professional', 'They test a whole house. This tests a door.'],
];

function CannotDo() {
  return (
    <section className="cannot">
      <div className="wrap">
        <h2>What it can’t do</h2>
        <ul>
          {CANNOT.map(([what, why]) => (
            <li key={what}>
              <b>{what}</b>
              {why}
            </li>
          ))}
        </ul>
        <p>
          All of this is simulated so far, and a real house will be harder. The idea itself is proven: building scientists do it with a speaker and a costly wall of microphones, and the German Aerospace Center has tried it in{' '}
          <a href="https://doi.org/10.1016/j.jobe.2025.114713">36 rooms</a>. Hiss does a small part of that with the phones you own.
        </p>
      </div>
    </section>
  );
}

function Careful() {
  return (
    <section className="careful">
      <div className="wrap careful-grid">
        <h2>Some gaps are there to keep you alive.</h2>
        <div>
          <p>
            Never block an air vent. Never seal a room where gas, wood, kerosene or charcoal burns. Fire needs fresh air, and
            the carbon monoxide it makes without it has no smell.
          </p>
          <p>If you have anything that burns fuel at home, fit a carbon monoxide alarm before you seal a thing.</p>
        </div>
      </div>
    </section>
  );
}

function Start() {
  return (
    <section className="start">
      <img src={picture.door} alt="" loading="lazy" />
      <div className="wrap">
        <h2>Start with your front door.</h2>
        <p>Two phones, or a phone and a laptop. There’s no app to install, no account, and no sound leaves your phone.</p>
        <div className="actions">
          <a className="button" href={paths.scan}>
            Find a leak at home
          </a>
          <a className="quiet" href={paths.hiss}>
            Make this the hissing phone
          </a>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="wrap foot">
      <Logo />
      <p>Made for GenHacks 2026. Built from scratch between 24 and 26 December.</p>
    </footer>
  );
}
