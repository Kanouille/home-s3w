import { useEffect, useRef, type ReactNode } from 'react';
import { openDialog } from '../../state/ui';

export const closeDialog = () => openDialog(null);

interface ModalProps {
  children: ReactNode;
  className?: string;
  /** Échap ; par défaut, ferme la fenêtre. */
  onCancel?: () => void;
}

export function Modal({ children, className, onCancel = closeDialog }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    // showModal donne le focus au premier bouton : le bouton principal le reprend.
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={className}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
    >
      {children}
    </dialog>
  );
}
