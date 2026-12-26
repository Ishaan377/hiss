import type { MicProblem } from '../../audio/microphone.ts';

const SAYS: Record<MicProblem | 'lost', { title: string; text: string }> = {
  refused: {
    title: 'Hiss needs to hear.',
    text: 'This page isn’t allowed to use the microphone. Tap the icon beside the web address, allow the microphone, then try again.',
  },
  missing: {
    title: 'No microphone here.',
    text: 'We couldn’t find a microphone on this device. Use a phone to listen, and let this one do the hissing.',
  },
  insecure: {
    title: 'This address can’t listen.',
    text: 'Browsers only share the microphone on secure pages. Open the address that starts with https.',
  },
  busy: {
    title: 'Something else has the microphone.',
    text: 'Close any call or recording app that might be using it, then try again.',
  },
  lost: {
    title: 'The microphone stopped.',
    text: 'A call or another app may have taken it. Try again when you’re ready.',
  },
};

export function MicTrouble({ problem, retry }: { problem: MicProblem | 'lost'; retry: () => void }) {
  const { title, text } = SAYS[problem];
  return (
    <>
      <main className="flow-body" role="alert">
        <h1 tabIndex={-1}>{title}</h1>
        <p>{text}</p>
      </main>
      <footer className="flow-foot">
        <button type="button" className="button wide" onClick={retry}>
          Try again
        </button>
      </footer>
    </>
  );
}
