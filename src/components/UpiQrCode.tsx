import { useMemo } from 'react';
import QRCode from 'qrcode';

interface UpiQrCodeProps {
  value: string;
  size?: number;
  label?: string;
}

export function UpiQrCode({ value, size = 152, label = 'Scan with any UPI app' }: UpiQrCodeProps) {
  const matrix = useMemo(() => {
    try {
      const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
      return qr.modules;
    } catch {
      return null;
    }
  }, [value]);

  if (!matrix) return null;

  const count = matrix.size;
  const cells: string[] = [];
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (matrix.get(row, col)) {
        cells.push(`M${col},${row}h1v1h-1z`);
      }
    }
  }

  return (
    <div className="inline-flex flex-col items-center gap-2">
      <div className="p-2.5 rounded-xl bg-white shadow-sm">
        <svg
          width={size}
          height={size}
          viewBox={`-1 -1 ${count + 2} ${count + 2}`}
          role="img"
          aria-label={label}
          className="block"
        >
          <rect x="-1" y="-1" width={count + 2} height={count + 2} fill="#FFFFFF" />
          <path d={cells.join('')} fill="#090D16" />
        </svg>
      </div>
      <span className="text-[11px] text-slate-400 text-center">{label}</span>
    </div>
  );
}
