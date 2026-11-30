import React from 'react';
import { Button } from './ui/Button';

interface EmptyStateAction {
  label: string;
  onClick: () => void;
}

interface EmptyStateProps {
  statusLabel: string;
  tone?: 'neutral' | 'positive' | 'accent';
  title: string;
  description: string;
  primaryAction?: EmptyStateAction;
  secondaryAction?: EmptyStateAction;
  compact?: boolean;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  statusLabel,
  tone = 'neutral',
  title,
  description,
  primaryAction,
  secondaryAction,
  compact = false,
  className = '',
}) => {
  const statusColor =
    tone === 'positive'
      ? 'text-success'
      : tone === 'accent'
      ? 'text-secondary'
      : 'text-outline';

  const containerStyle =
    tone === 'positive'
      ? 'border-success/30 bg-success/5'
      : tone === 'accent'
      ? 'border-secondary/40 bg-secondary-fixed/10'
      : 'border-outline-variant bg-surface-container-low/50';

  return (
    <div
      className={`rounded-lg border border-dashed text-center flex flex-col items-center justify-center ${
        compact ? 'px-4 py-4 gap-2' : 'px-6 py-8 gap-2'
      } ${containerStyle} ${className}`}
    >
      <span className={`font-telemetry-sm font-semibold ${statusColor}`}>
        {statusLabel}
      </span>
      <p
        className={`${
          compact ? 'text-sm' : 'text-base'
        } font-semibold text-primary leading-snug max-w-md`}
      >
        {title}
      </p>
      <p className="text-xs text-on-surface-variant leading-relaxed max-w-md">
        {description}
      </p>
      {(primaryAction || secondaryAction) && (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          {primaryAction && (
            <Button variant="primary" size="sm" onClick={primaryAction.onClick}>
              {primaryAction.label}
            </Button>
          )}
          {secondaryAction && (
            <Button variant="secondary" size="sm" onClick={secondaryAction.onClick}>
              {secondaryAction.label}
            </Button>
          )}
        </div>
      )}
    </div>
  );
};
