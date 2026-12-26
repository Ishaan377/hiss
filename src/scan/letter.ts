import type { Leak } from './profile.ts';
import type { Shape } from './types.ts';
import { whereIs } from './words.ts';

const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

export function inWords(n: number): string {
  return COUNT[n] ?? String(n);
}

/** A polite note a tenant can send, with the facts from the scan and nothing it can't back up. */
export function letterFor(shape: Shape, leaks: Leak[], when: Date): string {
  const day = when.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const thing = shape.kind;
  const gaps = leaks.length === 1 ? 'one gap' : `${inWords(leaks.length)} gaps`;
  return [
    'Hello,',
    '',
    `On ${day} I checked the ${thing} at [address] with Hiss, which uses sound to find gaps. It found ${gaps}:`,
    '',
    ...leaks.map((leak, i) => `${i + 1}. ${whereIs(leak, shape)} (${leak.size})`),
    '',
    `Could you please have the ${thing} sealed? ${thing === 'fridge' ? 'A new door seal' : 'A foam strip or a new seal'} should do it. I’m happy to check again afterwards so we can both see the difference.`,
    '',
    'Thank you,',
    '[your name]',
  ].join('\n');
}
