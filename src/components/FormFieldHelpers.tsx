import React from 'react';
import { AlertCircle } from 'lucide-react';
import { Icon } from './ui/Icon';

export const RequiredMark: React.FC = () => (
  <>
    <span aria-hidden="true" className="text-error font-bold ml-1">
      *
    </span>
    <span className="sr-only"> (required)</span>
  </>
);

export const RequiredLegend: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span className={`font-telemetry-sm text-outline ${className}`.trim()}>
    <span aria-hidden="true" className="text-error font-bold mr-1">
      *
    </span>
    Required
  </span>
);

interface InlineErrorProps {
  id?: string;
  message: string;
  tone?: 'light' | 'dark';
  className?: string;
}

export const InlineError: React.FC<InlineErrorProps> = ({
  id,
  message,
  tone = 'light',
  className = '',
}) => (
  <p
    id={id}
    role="alert"
    className={`flex items-center gap-2 text-xs font-medium ${
      tone === 'dark' ? 'text-secondary-fixed font-semibold' : 'text-error'
    } ${className}`.trim()}
  >
    <Icon icon={AlertCircle} size="sm" />
    <span>{message}</span>
  </p>
);
