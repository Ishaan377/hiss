import { paths } from '../router.ts';

/** The same lettering as the chrome badge on the fridge. */
export function Logo() {
  return (
    <a className="logo" href={paths.home}>
      Hiss
    </a>
  );
}
