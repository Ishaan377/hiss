/** Says, in one verb, that something can be played with. The same everywhere on the page. It leaves once it has been taken up. */
export function Hint({ children, gone = false, className = '' }: { children: string; gone?: boolean; className?: string }) {
  return (
    <span className={`hint ${className}`} data-gone={gone} aria-hidden="true">
      <svg viewBox="0 0 20 24" width="15" height="18">
        <path d="M7.2 1.8a1.9 1.9 0 0 1 3.8 0v7l5.3 1.1c1.5.3 2.5 1.7 2.3 3.2l-.7 5.2a5.6 5.6 0 0 1-5.5 4.9h-2.1a5.6 5.6 0 0 1-4.5-2.3L1.5 15.2A1.7 1.7 0 0 1 4 13l3.2 2z" />
      </svg>
      {children}
    </span>
  );
}
