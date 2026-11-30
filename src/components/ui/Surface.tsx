import React from 'react';

export type CardVariant = 'default' | 'muted' | 'dark' | 'accent';
export type CardPadding = 'none' | 'compact' | 'md' | 'lg';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  as?: 'div' | 'section' | 'article';
  variant?: CardVariant;
  padding?: CardPadding;
  selected?: boolean;
  interactive?: boolean;
}

const CARD_VARIANTS: Record<CardVariant, string> = {
  default: 'bg-surface-container-lowest border border-outline-variant text-on-surface',
  muted: 'bg-surface-container-low border border-outline-variant text-on-surface',
  dark: 'bg-primary border border-secondary/50 text-on-primary',
  accent: 'bg-surface-container-lowest border border-secondary/60 text-on-surface',
};

const CARD_PADDING: Record<CardPadding, string> = {
  none: '',
  compact: 'p-3',
  md: 'p-4',
  lg: 'p-6',
};

export const Card: React.FC<CardProps> = ({
  as: Tag = 'div',
  variant = 'default',
  padding = 'md',
  selected = false,
  interactive = false,
  className = '',
  children,
  ...props
}) => (
  <Tag
    aria-selected={selected || undefined}
    className={`rounded-lg transition-colors duration-fast ${CARD_VARIANTS[variant]} ${CARD_PADDING[padding]} ${
      selected ? 'border-secondary bg-secondary-fixed/10' : ''
    } ${
      interactive
        ? 'hover:border-secondary active:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary cursor-pointer'
        : ''
    } ${className}`.trim()}
    {...props}
  >
    {children}
  </Tag>
);

export type KpiTone = 'default' | 'accent' | 'success' | 'warning' | 'error';

export interface KpiCardProps {
  label: string;
  value: React.ReactNode;
  valueSuffix?: React.ReactNode;
  statusLabel?: React.ReactNode;
  statusTone?: KpiTone;
  detail?: React.ReactNode;
  tone?: KpiTone;
  progressPercent?: number;
  selected?: boolean;
  disabled?: boolean;
  loading?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
  className?: string;
}

const KPI_BORDER: Record<KpiTone, string> = {
  default: 'border-outline-variant hover:border-secondary',
  accent: 'border-secondary/60 hover:border-secondary',
  success: 'border-success/40 hover:border-success',
  warning: 'border-warning/45 hover:border-warning',
  error: 'border-error/45 hover:border-error',
};

const KPI_TEXT_COLOR: Record<KpiTone, string> = {
  default: 'text-primary',
  accent: 'text-secondary',
  success: 'text-success',
  warning: 'text-warning',
  error: 'text-error',
};

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  valueSuffix,
  statusLabel,
  statusTone,
  detail,
  tone = 'default',
  progressPercent,
  selected = false,
  disabled = false,
  loading = false,
  onClick,
  ariaLabel,
  className = '',
}) => {
  const effectiveStatusTone = statusTone ?? tone;
  const isInteractive = Boolean(onClick) && !disabled && !loading;

  const baseClass = `text-left p-4 rounded-lg bg-surface-container-lowest border flex flex-col justify-between gap-1 transition-[color,background-color,border-color,transform] duration-fast ${
    selected ? 'border-secondary bg-secondary-fixed/10' : ''
  } ${
    isInteractive
      ? `${KPI_BORDER[tone]} hover:bg-surface-container-low/50 active:bg-surface-container-low active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary cursor-pointer`
      : KPI_BORDER[tone].split(' ')[0]
  } ${disabled ? 'opacity-50 cursor-not-allowed' : ''} ${className}`.trim();

  const content = loading ? (
    <div aria-busy="true" aria-label={`Loading ${label}`} className="space-y-2 py-1">
      <div className="h-3 w-24 rounded-xs bg-surface-container animate-pulse" />
      <div className="h-7 w-16 rounded-xs bg-surface-container animate-pulse" />
      <div className="h-3 w-32 rounded-xs bg-surface-container animate-pulse" />
    </div>
  ) : (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="font-telemetry-sm text-outline">{label}</span>
        {statusLabel && (
          <span
            className={`font-telemetry-sm font-semibold whitespace-nowrap ${
              effectiveStatusTone === 'default' ? 'text-outline' : KPI_TEXT_COLOR[effectiveStatusTone]
            }`}
          >
            {statusLabel}
          </span>
        )}
      </div>
      <div className="flex items-baseline gap-2">
        <p className={`font-headline-md tabular-nums ${KPI_TEXT_COLOR[tone]}`}>{value}</p>
        {valueSuffix && <span className="font-telemetry-sm text-on-surface-variant">{valueSuffix}</span>}
      </div>
      {typeof progressPercent === 'number' && (
        <div
          className="w-full h-1.5 bg-surface-container rounded-xs overflow-hidden mt-1"
          role="progressbar"
          aria-valuenow={Math.max(0, Math.min(100, Math.round(progressPercent)))}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={label}
        >
          <div
            className="h-full bg-secondary transition-[width] duration-slow ease-executive"
            style={{ width: `${Math.max(0, Math.min(100, progressPercent))}%` }}
          />
        </div>
      )}
      {detail && <div className="text-xs text-on-surface-variant tabular-nums">{detail}</div>}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        disabled={disabled || loading}
        aria-pressed={selected || undefined}
        aria-busy={loading || undefined}
        onClick={onClick}
        aria-label={ariaLabel}
        className={baseClass}
      >
        {content}
      </button>
    );
  }

  return (
    <div aria-busy={loading || undefined} className={baseClass}>
      {content}
    </div>
  );
};

export type BadgeTone = 'neutral' | 'accent' | 'success' | 'warning' | 'error' | 'inverse';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
}

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: 'bg-surface-container text-on-surface-variant border-outline-variant/80',
  accent: 'bg-secondary-fixed/50 text-on-secondary-fixed border-secondary/35',
  success: 'bg-success-container text-success border-success/30',
  warning: 'bg-warning-container text-warning border-warning/30',
  error: 'bg-error-container text-on-error-container border-error/35',
  inverse: 'bg-primary text-on-primary border-primary',
};

export const Badge: React.FC<BadgeProps> = ({
  tone = 'neutral',
  className = '',
  children,
  ...props
}) => (
  <span
    className={`inline-flex items-center gap-1 px-2 py-1 rounded-sm border font-telemetry-sm whitespace-nowrap ${BADGE_TONES[tone]} ${className}`.trim()}
    {...props}
  >
    {children}
  </span>
);

export const Table: React.FC<{
  caption?: string;
  children: React.ReactNode;
  className?: string;
}> = ({ caption, children, className = '' }) => (
  <div className={`w-full overflow-x-auto custom-h-scroll rounded-lg border border-outline-variant bg-surface-container-lowest ${className}`.trim()}>
    <table className="w-full text-left border-collapse text-sm">
      {caption && <caption className="sr-only">{caption}</caption>}
      {children}
    </table>
  </div>
);

export const TableHead: React.FC<React.HTMLAttributes<HTMLTableSectionElement>> = ({
  className = '',
  ...props
}) => (
  <thead
    className={`bg-surface-container-low border-b border-outline-variant text-outline font-label-sm ${className}`.trim()}
    {...props}
  />
);

export const TableBody: React.FC<React.HTMLAttributes<HTMLTableSectionElement>> = ({
  className = '',
  ...props
}) => <tbody className={`divide-y divide-surface-container-high ${className}`.trim()} {...props} />;

export interface TableRowProps extends React.HTMLAttributes<HTMLTableRowElement> {
  selected?: boolean;
}

export const TableRow: React.FC<TableRowProps> = ({
  selected = false,
  className = '',
  ...props
}) => (
  <tr
    aria-selected={selected || undefined}
    className={`transition-colors duration-fast ${
      selected
        ? 'bg-secondary-fixed/20 hover:bg-secondary-fixed/30'
        : 'hover:bg-surface-container-low/60 active:bg-surface-container-low'
    } ${className}`.trim()}
    {...props}
  />
);

export const TableHeaderCell: React.FC<React.ThHTMLAttributes<HTMLTableCellElement>> = ({
  className = '',
  ...props
}) => <th scope="col" className={`px-4 py-3 font-semibold whitespace-nowrap ${className}`.trim()} {...props} />;

export const TableCell: React.FC<React.TdHTMLAttributes<HTMLTableCellElement>> = ({
  className = '',
  ...props
}) => <td className={`px-4 py-3 align-middle text-on-surface ${className}`.trim()} {...props} />;
