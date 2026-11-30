import React from 'react';
import { AlertCircle, Check } from 'lucide-react';
import { Icon } from './Icon';

export type ButtonVariant = 'primary' | 'secondary' | 'accent' | 'ghost' | 'danger' | 'subtle';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';
export type ButtonFeedbackState = 'idle' | 'loading' | 'success' | 'error';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  selected?: boolean;
  feedbackState?: ButtonFeedbackState;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-primary hover:bg-primary-container active:bg-primary text-on-primary border border-transparent focus-visible:outline-secondary-fixed',
  secondary:
    'bg-surface-container-lowest hover:bg-surface-container hover:border-secondary active:bg-surface-container-high text-primary border border-outline-variant focus-visible:outline-secondary',
  accent:
    'bg-secondary hover:bg-secondary-accent active:bg-on-secondary-container text-on-secondary border border-transparent focus-visible:outline-secondary',
  ghost:
    'bg-transparent hover:bg-surface-container active:bg-surface-container-high text-on-surface-variant hover:text-primary border border-transparent focus-visible:outline-secondary',
  danger:
    'bg-error hover:bg-on-error-container active:bg-on-error-container text-on-error border border-transparent focus-visible:outline-error',
  subtle:
    'bg-surface-container hover:bg-surface-container-high active:bg-surface-dim text-primary border border-transparent focus-visible:outline-secondary',
};

const FEEDBACK_CLASSES: Record<Exclude<ButtonFeedbackState, 'idle' | 'loading'>, string> = {
  success:
    'bg-success hover:bg-success text-on-primary border border-success focus-visible:outline-success',
  error:
    'bg-error hover:bg-on-error-container text-on-error border border-error focus-visible:outline-error',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'px-3 py-2 text-xs min-h-9 gap-2',
  md: 'px-4 py-2 text-xs min-h-10 gap-2',
  lg: 'px-4 py-3 text-sm min-h-11 gap-2',
  icon: 'p-2 min-w-10 min-h-10 sm:min-w-9 sm:min-h-9 justify-center',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'secondary',
      size = 'md',
      loading = false,
      selected,
      feedbackState = 'idle',
      fullWidth = false,
      type = 'button',
      disabled,
      className = '',
      children,
      ...props
    },
    ref
  ) => {
    const isLoading = loading || feedbackState === 'loading';
    const isDisabled = disabled || isLoading;

    const surfaceClasses =
      feedbackState === 'success' || feedbackState === 'error'
        ? FEEDBACK_CLASSES[feedbackState]
        : selected
        ? 'bg-primary hover:bg-primary-container active:bg-primary text-on-primary border border-secondary focus-visible:outline-secondary-fixed'
        : VARIANT_CLASSES[variant];

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={isLoading || undefined}
        aria-pressed={typeof selected === 'boolean' ? selected : props['aria-pressed']}
        className={`inline-flex items-center justify-center rounded font-semibold transition-[color,background-color,border-color,transform] duration-fast ease-executive whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none disabled:active:scale-100 ${surfaceClasses} ${
          SIZE_CLASSES[size]
        } ${fullWidth ? 'w-full' : ''} ${className}`.trim()}
        {...props}
      >
        {isLoading && (
          <span
            aria-hidden="true"
            className="w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin shrink-0"
          />
        )}
        {!isLoading && feedbackState === 'success' && <Icon icon={Check} size="sm" emphasis />}
        {!isLoading && feedbackState === 'error' && <Icon icon={AlertCircle} size="sm" />}
        {children}
      </button>
    );
  }
);

Button.displayName = 'Button';
