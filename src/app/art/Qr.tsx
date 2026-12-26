import { useMemo } from 'react';
import qrcode from 'qrcode-generator';

/** A square code that opens an address on another phone. */
export function Qr({ address, label }: { address: string; label: string }) {
  const { path, size } = useMemo(() => {
    const code = qrcode(0, 'M');
    code.addData(address);
    code.make();
    const count = code.getModuleCount();
    let d = '';
    for (let row = 0; row < count; row++) {
      for (let col = 0; col < count; col++) if (code.isDark(row, col)) d += `M${col + 2} ${row + 2}h1v1h-1z`;
    }
    return { path: d, size: count + 4 };
  }, [address]);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="qr" role="img" aria-label={label} shapeRendering="crispEdges">
      <path d={path} className="ink" />
    </svg>
  );
}
