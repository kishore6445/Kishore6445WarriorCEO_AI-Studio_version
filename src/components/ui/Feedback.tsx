import React from 'react';
import { AlertCircle, Check, Info, X } from 'lucide-react';
import { Button } from './Button';
import { Icon } from './Icon';

export type AlertTone = 'info' | 'success' | 'warning' | 'error';

export interface AlertProps {
  tone?: AlertTone;
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  role?: 'alert' | 'status';
  compact?: boolean;
  className?: string;
}

const ALERT_STYLES: Record<AlertTone, { container: string; title: string }> = {
  info: {
    container: 'bg-surface-container-low border-outline-variant text-on-surface',
    title: 'text-primary',
  },
  success: {
    container: 'bg-success-container/60 border-success/35 text-on-surface',
    title: 'text-success',
  },
  warning: {
    container: 'bg-warning-container/70 border-warning/35 text-on-surface',
    title: 'text-warning',
  },
  error: {
    container: 'bg-error-container/40 border-error/35 text-on-surface',
    title: 'text-on-error-container',
  },
};

export const Alert: React.FC<AlertProps> = ({
  tone = 'info',
  title,
  description,
  actions,
  role,
  compact = false,
  className = '',
}) => {
  const styles = ALERT_STYLES[tone];
  const ariaRole = role ?? (tone === 'error' || tone === 'warning' ? 'alert' : 'status');

  return (
    <div
      role={ariaRole}
      className={`rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
        compact ? 'px-4 py-3' : 'p-4'
      } ${styles.container} ${className}`.trim()}
    >
      <div className="space-y-1 min-w-0">
        {title && <p className={`text-xs font-semibold ${styles.title}`}>{title}</p>}
        {description && <p className="text-xs text-on-surface-variant leading-relaxed">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0 flex-wrap">{actions}</div>}
    </div>
  );
};

export type ToastTone = 'success' | 'info' | 'warning' | 'error';

export interface ToastProps {
  message: string;
  tone?: ToastTone;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss: () => void;
  onPause?: () => void;
  onResume?: () => void;
}

const TOAST_BORDER: Record<ToastTone, string> = {
  success: 'border-success/70',
  warning: 'border-secondary-fixed/70',
  error: 'border-error/80',
  info: 'border-secondary/60',
};

const TOAST_ICON_COLOR: Record<ToastTone, string> = {
  success: 'text-success-container',
  warning: 'text-secondary-fixed',
  error: 'text-error-container',
  info: 'text-secondary-fixed',
};

export const Toast: React.FC<ToastProps> = ({
  message,
  tone = 'info',
  actionLabel,
  onAction,
  onDismiss,
  onPause,
  onResume,
}) => (
  <div
    role="status"
    onMouseEnter={onPause}
    onMouseLeave={onResume}
    onFocus={onPause}
    onBlur={(e) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
        onResume?.();
      }
    }}
    className={`pointer-events-auto bg-primary text-on-primary px-4 py-3 rounded border shadow-toast flex flex-wrap items-center gap-3 max-w-full sm:max-w-md ${TOAST_BORDER[tone]}`}
  >
    <span className={`shrink-0 flex items-center ${TOAST_ICON_COLOR[tone]}`}>
      {tone === 'success' ? (
        <Icon icon={Check} size="sm" emphasis />
      ) : tone === 'warning' || tone === 'error' ? (
        <Icon icon={AlertCircle} size="sm" />
      ) : (
        <Icon icon={Info} size="sm" />
      )}
    </span>
    <span className="font-body-sm font-medium text-on-primary flex-1 min-w-0 break-words">{message}</span>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="px-3 py-1 rounded bg-secondary text-on-secondary hover:bg-secondary-accent active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary-fixed font-label-md transition-[color,background-color,transform] duration-fast cursor-pointer whitespace-nowrap shrink-0"
      >
        {actionLabel}
      </button>
    )}
    <button
      type="button"
      onClick={onDismiss}
      aria-label="Dismiss notification"
      title="Dismiss notification"
      className="text-on-primary/70 hover:text-on-primary active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary-fixed p-1 rounded transition-[color,transform] duration-fast cursor-pointer"
    >
      <Icon icon={X} size="sm" />
    </button>
  </div>
);

export interface LoadingStateProps {
  label?: string;
  variant?: 'spinner' | 'skeleton';
  rows?: number;
  className?: string;
}

export const LoadingState: React.FC<LoadingStateProps> = ({
  label = 'Loading workspace…',
  variant = 'spinner',
  rows = 3,
  className = '',
}) => {
  if (variant === 'skeleton') {
    return (
      <div role="status" aria-live="polite" aria-label={label} className={`space-y-3 ${className}`.trim()}>
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="h-10 rounded bg-surface-container border border-surface-container-high animate-pulse"
          />
        ))}
        <span className="sr-only">{label}</span>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-center justify-center gap-3 p-6 text-xs text-on-surface-variant ${className}`.trim()}
    >
      <span
        aria-hidden="true"
        className="w-4 h-4 rounded-full border-2 border-secondary border-t-transparent animate-spin shrink-0"
      />
      <span className="font-medium">{label}</span>
    </div>
  );
};

export interface ErrorStateProps {
  title: string;
  description: React.ReactNode;
  guidance?: React.ReactNode;
  statusLabel?: string;
  technicalDetails?: string;
  primaryAction?: { label: string; onClick: () => void };
  secondaryAction?: { label: string; onClick: () => void; variant?: 'secondary' | 'danger' };
  children?: React.ReactNode;
  className?: string;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title,
  description,
  guidance,
  statusLabel = 'Attention required',
  technicalDetails,
  primaryAction,
  secondaryAction,
  children,
  className = '',
}) => (
  <div
    role="alert"
    className={`rounded-lg bg-surface-container-lowest border border-outline-variant shadow-modal overflow-hidden ${className}`.trim()}
  >
    <div className="px-6 py-4 bg-error-container/40 border-b border-error/25 flex items-center gap-3">
      <div className="w-9 h-9 rounded bg-error text-on-error flex items-center justify-center shrink-0">
        <Icon icon={AlertCircle} size="md" />
      </div>
      <div>
        <span className="font-telemetry-sm text-error font-semibold block">{statusLabel}</span>
        <h1 className="type-section-title text-primary">{title}</h1>
      </div>
    </div>

    <div className="p-6 space-y-4">
      <div className="font-body-md text-on-surface">{description}</div>
      {guidance && <div className="font-body-sm text-on-surface-variant">{guidance}</div>}

      {technicalDetails && (
        <div className="p-3 rounded bg-error-container/35 border border-error/25 text-xs font-mono text-on-error-container break-words">
          {technicalDetails}
        </div>
      )}

      {children}

      {(primaryAction || secondaryAction) && (
        <div className="flex flex-wrap items-center gap-3 pt-2">
          {primaryAction && (
            <Button variant="primary" size="md" onClick={primaryAction.onClick}>
              {primaryAction.label}
            </Button>
          )}
          {secondaryAction && (
            <Button
              variant={secondaryAction.variant ?? 'secondary'}
              size="md"
              onClick={secondaryAction.onClick}
              className={secondaryAction.variant ? '' : 'hover:border-error text-error'}
            >
              {secondaryAction.label}
            </Button>
          )}
        </div>
      )}
    </div>
  </div>
);
