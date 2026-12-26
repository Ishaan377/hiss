import { useEffect, useState } from 'react';
import { keepAwake } from '../../audio/awake.ts';
import { scanFrom, type Slide, type Solid } from '../../scan/build.ts';
import type { Shape } from '../../scan/types.ts';
import { Logo } from '../art/Logo.tsx';
import { isRecording, keepSound, type KeptSound } from '../lab/kept.ts';
import { go, paths } from '../router.ts';
import { findScan, saveScan } from '../storage.ts';
import { ChooseThing } from './ChooseThing.tsx';
import { HearHiss } from './HearHiss.tsx';
import { HoldMiddle } from './HoldMiddle.tsx';
import { MicTrouble } from './MicTrouble.tsx';
import { SetUpPhone } from './SetUpPhone.tsx';
import { SlideEdges } from './SlideEdges.tsx';
import { useMicrophone } from './useMicrophone.ts';

type Step = 'what' | 'setup' | 'hear' | 'solid' | 'edges';
const STEPS: Step[] = ['what', 'setup', 'hear', 'solid', 'edges'];

export function ScanFlow({ beforeId }: { beforeId?: string }) {
  const before = findScan(beforeId);
  const [shape, setShape] = useState<Shape | undefined>(before?.shape);
  const [step, setStep] = useState<Step>(before ? 'setup' : 'what');
  const [solid, setSolid] = useState<Solid>();
  const { state, open, mic } = useMicrophone();
  const [recording] = useState(isRecording);

  useEffect(() => (state.status === 'on' ? keepAwake() : undefined), [state.status]);
  useEffect(() => {
    window.scrollTo(0, 0);
    document.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
  }, [step]);

  const finish = (slides: Slide[], sound: KeptSound) => {
    if (!shape || !solid) return;
    const scan = scanFrom(shape, solid, slides, new Date(), before?.id);
    saveScan(scan);
    if (recording) keepSound(scan.id, sound);
    go(paths.result(scan.id));
  };

  const at = STEPS.indexOf(step);
  return (
    <div className="flow scan">
      <header className="flow-top">
        <Logo />
        <p className="dots">
          <span className="visually-hidden">
            Step {at + 1} of {STEPS.length}
          </span>
          {STEPS.map((s, i) => (
            <i key={s} data-done={i <= at} />
          ))}
        </p>
      </header>
      {state.status === 'failed' ? (
        <MicTrouble problem={state.problem} retry={() => void open().then((ok) => ok && setStep('hear'))} />
      ) : step === 'what' || !shape ? (
        <ChooseThing
          choose={(chosen) => {
            setShape(chosen);
            setStep('setup');
          }}
        />
      ) : step === 'setup' ? (
        <SetUpPhone
          shape={shape}
          again={Boolean(before)}
          asking={state.status === 'asking'}
          recording={recording}
          back={before ? undefined : () => setStep('what')}
          ready={() => void open().then((ok) => ok && setStep('hear'))}
        />
      ) : step === 'hear' ? (
        <HearHiss mic={mic} kind={shape.kind} next={() => setStep('solid')} />
      ) : step === 'solid' || !solid ? (
        <HoldMiddle
          mic={mic}
          shape={shape}
          done={(result) => {
            setSolid(result);
            setStep('edges');
          }}
        />
      ) : (
        <SlideEdges mic={mic} shape={shape} solid={solid} recording={recording} done={finish} />
      )}
    </div>
  );
}
