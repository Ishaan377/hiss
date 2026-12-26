import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { prepareHiss } from '../../audio/scrub.ts';
import type { Size } from '../../scan/profile.ts';
import { MARGIN } from '../art/geometry.ts';
import { PHONE, PhoneBody } from '../art/Phone.tsx';
import { PLACE, picture, PICTURE_SHAPE, SWING_CROP, SWING_FRAMES } from '../art/scene.ts';
import { paths } from '../router.ts';
import { hero } from './examples.ts';
import { frame, leaks, StageEngine, type Door } from './stage/engine.ts';
import { FrameStrip } from './stage/frames.ts';
import { Spray } from './stage/Spray.tsx';
import { keepTouches } from './stage/touch.ts';
import { isSmall } from './still.ts';

const SAYS: Record<Size, string> = { small: 'Small gap here', medium: 'Medium gap here', big: 'Big gap here' };
const SLIDER_STEPS = 400;
/** The seam, a little outside itself, for the fingers and the dotted line. */
const around = (out: number) => {
  const r = frame.corner + out;
  return `M${MARGIN + frame.corner} ${MARGIN - out}h${frame.width - 2 * frame.corner}a${r} ${r} 0 0 1 ${r} ${r}v${frame.height - 2 * frame.corner}a${r} ${r} 0 0 1 ${-r} ${r}h${-(frame.width - 2 * frame.corner)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(frame.height - 2 * frame.corner)}a${r} ${r} 0 0 1 ${r} ${-r}z`;
};
const percent = (share: number) => `${(share * 100).toFixed(3)}%`;

/** Lays the drawing over the picture so that its frame lands exactly on the fridge door. */
const place = PLACE.fridge;
const [across, down] = [place.w / frame.width, place.h / frame.height];
const OVERLAY: CSSProperties = {
  left: percent(place.x - MARGIN * across),
  top: percent(place.y - MARGIN * down),
  width: percent(frame.viewWidth * across),
  height: percent(frame.viewHeight * down),
};
const [cropX0, cropY0, cropX1, cropY1] = SWING_CROP;
const SWING: CSSProperties = { left: percent(cropX0), top: percent(cropY0), width: percent(cropX1 - cropX0), height: percent(cropY1 - cropY0) };

/** A fridge you shut with your own hand, then listen to. */
export function Stage() {
  const box = useRef<HTMLElement>(null);
  const room = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const spray = useRef<SVGGElement>(null);
  const phone = useRef<SVGGElement>(null);
  const shadow = useRef<SVGGElement>(null);
  const tag = useRef<SVGGElement>(null);
  const strip = useRef<HTMLCanvasElement>(null);
  const openPicture = useRef<HTMLImageElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const engine = useRef<StageEngine | null>(null);
  const [door, setDoor] = useState<Door>('open');
  const [size, setSize] = useState<Size | null>(null);
  const [found, setFound] = useState(0);
  const [muted, setMuted] = useState(false);
  const isShut = door === 'shut';

  useEffect(() => {
    const small = isSmall();
    const frames = new FrameStrip(strip.current!, (i) => picture.swinging(i, small), SWING_FRAMES, small ? 24 : 40);
    const running = new StageEngine(
      {
        svg: svg.current!,
        spray: spray.current!.firstElementChild as SVGGElement,
        phone: phone.current!,
        shadow: shadow.current!,
        tag: tag.current!,
        open: openPicture.current!,
        strip: frames,
        slider: () => slider.current,
      },
      { door: setDoor, says: setSize, found: setFound },
    );
    engine.current = running;
    // The pictures of the door wait until the page itself is ready.
    const later = window.setTimeout(
      () => {
        prepareHiss();
        frames.load();
      },
      document.readyState === 'complete' ? 200 : 900,
    );
    const watcher = new IntersectionObserver(([entry]) => running.setVisible(entry.isIntersecting));
    watcher.observe(box.current!);
    const letTouchesGo = keepTouches(svg.current!);
    return () => {
      letTouchesGo();
      window.clearTimeout(later);
      watcher.disconnect();
      running.stop();
    };
  }, []);

  const inDrawing = (event: PointerEvent) => {
    const at = svg.current!.getBoundingClientRect();
    return [((event.clientX - at.left) / at.width) * frame.viewWidth, ((event.clientY - at.top) / at.height) * frame.viewHeight] as const;
  };
  const inPicture = (event: PointerEvent) => event.clientX / room.current!.clientWidth;

  return (
    <section className="stage" data-door={door} ref={box}>
      <div className="stage-room" ref={room} style={{ '--shape': PICTURE_SHAPE, '--thing-x': place.x + place.w / 2 } as CSSProperties}>
        <picture>
          <source media="(max-width: 860px)" srcSet={picture.fridgeSmall} />
          <img className="stage-shut" src={picture.fridge} alt="" fetchPriority="low" />
        </picture>
        <picture>
          <source media="(max-width: 860px)" srcSet={picture.fridgeOpenSmall} />
          <img
            ref={openPicture}
            className="stage-open"
            src={picture.fridgeOpen}
            alt="A blue fridge in a blue room, its door wide open. On the middle shelf, beside the milk and eggs, stands a phone with a bright red screen."
            fetchPriority="high"
          />
        </picture>
        <canvas className="stage-swing" ref={strip} style={SWING} />
        <svg
          ref={svg}
          className="stage-map"
          style={OVERLAY}
          viewBox={`0 0 ${frame.viewWidth} ${frame.viewHeight}`}
          role="img"
          aria-label={isShut ? 'The shut fridge with a phone on its edge. Red rays show where the hiss gets through.' : 'The open fridge door. Push it shut.'}
        >
          <g className="stage-listening">
            <path className="stage-way" d={around(15)} />
            <g ref={spray}>
              <Spray frame={frame} profile={hero.profile} />
            </g>
            <g ref={shadow}>
              <image href={picture.phoneShadow} x={-PHONE.width / 2 - 9} y={-PHONE.height - 9} width={PHONE.width + 18} height={PHONE.height + 18} />
            </g>
            <g ref={phone} className="phone">
              <PhoneBody still />
            </g>
            <path
              className="stage-grab"
              d={around(22)}
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                engine.current?.take(...inDrawing(event));
              }}
              onPointerMove={(event) => engine.current?.drag(...inDrawing(event))}
              onPointerUp={() => engine.current?.release()}
              onPointerCancel={() => engine.current?.release()}
            />
          </g>
          {/* The button beside it does the same for a keyboard. */}
          {!isShut && (
            <rect
              className="stage-push"
              x={MARGIN}
              y={MARGIN}
              width={frame.width * 1.52}
              height={frame.height}
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                engine.current?.startSound();
                engine.current?.takeDoor(inPicture(event));
              }}
              onPointerMove={(event) => engine.current?.pullDoor(inPicture(event))}
              onPointerUp={() => {
                engine.current?.startSound();
                engine.current?.leaveDoor(room.current!.clientWidth);
              }}
              onPointerCancel={() => engine.current?.leaveDoor(1e9)}
            />
          )}
          <g ref={tag} className="tag" aria-hidden="true">
            <path className="tag-string" d="M0 0V13" />
            <path className="tag-card" d="M-31 18l6-6h50l6 6v18a2 2 0 0 1-2 2h-58a2 2 0 0 1-2-2z" />
            <circle cy="16.6" r="1.7" />
            <text y="32">Push me</text>
          </g>
        </svg>
      </div>

      <div className="wrap stage-words">
        <h1 tabIndex={-1}>{isShut ? 'Now hear where it gets out.' : 'Put your phone in the fridge.'}</h1>
        <p>
          {isShut
            ? 'Drag the phone round the door. Where the hiss gets louder, cold air is getting out.'
            : 'If another phone can still hear it hissing, cold air is getting out. Hiss finds the gaps round fridges, doors and windows with two phones and sound.'}
        </p>
      </div>

      <div className="wrap stage-controls">
        {isShut && (
          <div className="stage-listens">
            <div className="stage-slide">
              <label>
                <span className="visually-hidden">Slide the phone round the door</span>
                <input
                  ref={slider}
                  type="range"
                  min={0}
                  max={SLIDER_STEPS - 1}
                  defaultValue={0}
                  aria-valuetext={size ? SAYS[size] : 'Sealed'}
                  onInput={(event) => engine.current?.goTo(Number(event.currentTarget.value) / SLIDER_STEPS)}
                />
              </label>
              <p className="stage-says" data-size={size ?? 'none'}>
                {size ? SAYS[size] : 'Sealed here'}
              </p>
            </div>
            <p className="stage-found" aria-live="polite">
              {leaks.map((leak, i) => (
                <i key={leak.middle} data-on={i < found} />
              ))}
              <span>{found < leaks.length ? `${found} of ${leaks.length} found` : 'All found'}</span>
            </p>
          </div>
        )}
        <div className="actions">
          {isShut ? (
            <a key="go" className="button" href={paths.scan}>
              Find a leak at home
            </a>
          ) : (
            <button key="shut" type="button" className="button" onClick={() => engine.current?.shut()}>
              Shut the door
            </button>
          )}
          {isShut ? (
            <button key="open" type="button" className="quiet" onClick={() => engine.current?.reopen()}>
              Open the door
            </button>
          ) : (
            <a key="scan" className="quiet" href={paths.scan}>
              Find a leak at home
            </a>
          )}
          <button
            type="button"
            className="quiet"
            aria-pressed={!muted}
            onClick={() => {
              engine.current?.setMuted(!muted);
              setMuted(!muted);
            }}
          >
            Sound {muted ? 'off' : 'on'}
          </button>
        </div>
        <p className="stage-from">{hero.from}</p>
      </div>
    </section>
  );
}
