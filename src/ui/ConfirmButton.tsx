import { useEffect, useState } from 'react';
import { t } from '../messages/fr';
import { CONFIRM_DELAY } from './Menu';

/** Action destructrice en deux clics. */
export function ConfirmButton({
  label,
  confirm,
  onConfirm,
}: {
  label: string;
  confirm?: string;
  onConfirm: () => void;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), CONFIRM_DELAY);
    return () => clearTimeout(timer);
  }, [armed]);
  return (
    <button type="button" className="danger" onClick={() => (armed ? onConfirm() : setArmed(true))}>
      {armed ? (confirm ?? t.common.confirmDelete) : label}
    </button>
  );
}
