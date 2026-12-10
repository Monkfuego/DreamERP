interface StatusStampProps {
  status: string;
}

export function StatusStamp({ status }: StatusStampProps) {
  const norm = status.toUpperCase();
  let variant = '';
  if (
    norm.includes('APPROVED') ||
    norm.includes('POSTED') ||
    norm.includes('MATCHED') ||
    norm === 'PAID' ||
    norm === 'RECEIVED' ||
    norm === 'SYNCED'
  ) {
    variant = 'stamp-ok';
  } else if (
    norm.includes('PENDING') ||
    norm.includes('PARTIAL') ||
    norm.includes('PROVISIONAL') ||
    norm === 'SUBMITTED' ||
    norm === 'UNPAID'
  ) {
    variant = 'stamp-warn';
  } else if (
    norm.includes('DISCREPANCY') ||
    norm.includes('REJECTED') ||
    norm.includes('CONFLICT') ||
    norm.includes('CANCELLED')
  ) {
    variant = 'stamp-err';
  }

  return <span className={`stamp ${variant}`}>{status}</span>;
}
