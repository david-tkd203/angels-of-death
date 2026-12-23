import { AodLogo } from "./AodLogo";

interface LoadingModalProps {
  open: boolean;
  title?: string;
  subtitle?: string;
}

export function LoadingModal({
  open,
  title = "Procesando operación...",
  subtitle = "Conectando con la central de Angels of Death MC",
}: LoadingModalProps) {
  if (!open) return null;

  return (
    <div
      className="loading-modal-backdrop"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="loading-modal-box">
        <div className="loading-crest-wrap">
          <div className="loading-ring" />
          <AodLogo size={68} />
        </div>
        <div className="loading-title">{title}</div>
        {subtitle && <div className="loading-subtitle">{subtitle}</div>}
      </div>
    </div>
  );
}
