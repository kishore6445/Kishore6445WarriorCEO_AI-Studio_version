import React from 'react';
import { Check, X } from 'lucide-react';
import { Icon } from './Icon';

export type ValidationState = 'default' | 'error' | 'success';

const INPUT_BASE =
  'w-full rounded border px-3 py-2 text-sm transition-colors duration-fast focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50 disabled:cursor-not-allowed';

const resolveValidationState = (
  validationState?: ValidationState,
  hasError?: boolean
): ValidationState => validationState ?? (hasError ? 'error' : 'default');

const toneClasses = (tone: 'light' | 'dark', state: ValidationState) => {
  if (tone === 'dark') {
    if (state === 'error') {
      return 'bg-primary-container border-error text-on-primary placeholder:text-on-primary-container hover:border-error focus:border-error focus-visible:outline-error';
    }
    if (state === 'success') {
      return 'bg-primary-container border-success-container text-on-primary placeholder:text-on-primary-container hover:border-success-container focus:border-success-container focus-visible:outline-success-container';
    }
    return 'bg-primary-container border-outline text-on-primary placeholder:text-on-primary-container hover:border-secondary-fixed/75 focus:border-secondary-fixed focus-visible:outline-secondary-fixed disabled:hover:border-outline';
  }

  if (state === 'error') {
    return 'bg-error-container/15 border-error text-primary placeholder:text-outline hover:border-error focus:border-error focus-visible:outline-error';
  }
  if (state === 'success') {
    return 'bg-success-container/20 border-success text-primary placeholder:text-outline hover:border-success focus:border-success focus-visible:outline-success';
  }
  return 'bg-surface-container-low border-control-border text-primary placeholder:text-outline hover:border-primary/70 focus:border-secondary focus-visible:outline-secondary disabled:hover:border-control-border';
};

export interface TextInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
  validationState?: ValidationState;
  loading?: boolean;
  tone?: 'light' | 'dark';
}

export const TextInput = React.forwardRef<HTMLInputElement, TextInputProps>(
  ({ hasError = false, validationState, loading = false, tone = 'light', disabled, className = '', ...props }, ref) => {
    const state = resolveValidationState(validationState, hasError);
    return (
      <input
        ref={ref}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        aria-invalid={state === 'error' ? true : props['aria-invalid']}
        className={`${INPUT_BASE} ${loading ? 'cursor-wait' : ''} ${toneClasses(tone, state)} ${className}`.trim()}
        {...props}
      />
    );
  }
);
TextInput.displayName = 'TextInput';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
  validationState?: ValidationState;
  loading?: boolean;
  tone?: 'light' | 'dark';
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ hasError = false, validationState, loading = false, tone = 'light', disabled, className = '', ...props }, ref) => {
    const state = resolveValidationState(validationState, hasError);
    return (
      <textarea
        ref={ref}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        aria-invalid={state === 'error' ? true : props['aria-invalid']}
        className={`${INPUT_BASE} resize-y ${loading ? 'cursor-wait' : ''} ${toneClasses(tone, state)} ${className}`.trim()}
        {...props}
      />
    );
  }
);
Textarea.displayName = 'Textarea';

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  hasError?: boolean;
  validationState?: ValidationState;
  loading?: boolean;
  tone?: 'light' | 'dark';
  compact?: boolean;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      hasError = false,
      validationState,
      loading = false,
      tone = 'light',
      compact = false,
      disabled,
      className = '',
      children,
      ...props
    },
    ref
  ) => {
    const state = resolveValidationState(validationState, hasError);
    return (
      <select
        ref={ref}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        aria-invalid={state === 'error' ? true : props['aria-invalid']}
        className={`rounded border transition-colors duration-fast cursor-pointer active:border-secondary focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50 disabled:cursor-not-allowed ${
          compact ? 'px-3 py-2 text-xs' : 'w-full px-3 py-2 text-sm'
        } ${loading ? 'cursor-wait' : ''} ${toneClasses(tone, state)} ${className}`.trim()}
        {...props}
      >
        {children}
      </select>
    );
  }
);
Select.displayName = 'Select';

export interface DatePickerProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  hasError?: boolean;
  validationState?: ValidationState;
  loading?: boolean;
  tone?: 'light' | 'dark';
  onClear?: () => void;
}

export const DatePicker = React.forwardRef<HTMLInputElement, DatePickerProps>(
  (
    {
      hasError = false,
      validationState,
      loading = false,
      tone = 'light',
      disabled,
      onClear,
      value,
      className = '',
      ...props
    },
    ref
  ) => {
    const state = resolveValidationState(validationState, hasError);
    const isDisabled = disabled || loading;

    return (
      <div className="relative flex items-center w-full">
        <input
          ref={ref}
          type="date"
          value={value}
          disabled={isDisabled}
          aria-busy={loading || undefined}
          aria-invalid={state === 'error' ? true : props['aria-invalid']}
          className={`${INPUT_BASE} tabular-nums ${onClear && value && !isDisabled ? 'pr-8' : ''} ${
            loading ? 'cursor-wait' : ''
          } ${toneClasses(tone, state)} ${className}`.trim()}
          {...props}
        />
        {onClear && value && !isDisabled && (
          <button
            type="button"
            onClick={onClear}
            aria-label="Clear date"
            title="Clear date"
            className="absolute right-2 p-1 rounded text-outline hover:text-primary hover:bg-surface-container active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-secondary transition-[color,background-color,transform] cursor-pointer"
          >
            <Icon icon={X} size="xs" />
          </button>
        )}
      </div>
    );
  }
);
DatePicker.displayName = 'DatePicker';

export interface CheckboxProps {
  checked: boolean;
  onChange: () => void;
  ariaLabel: string;
  label?: string;
  size?: 'sm' | 'md';
  tone?: 'primary' | 'secondary' | 'success';
  validationState?: ValidationState;
  hasError?: boolean;
  disabled?: boolean;
  className?: string;
}

export const Checkbox: React.FC<CheckboxProps> = ({
  checked,
  onChange,
  ariaLabel,
  label,
  size = 'md',
  tone = 'secondary',
  validationState,
  hasError = false,
  disabled = false,
  className = '',
}) => {
  const state = resolveValidationState(validationState, hasError);
  const checkedBg =
    state === 'error'
      ? 'bg-error border-error text-on-error'
      : state === 'success' || tone === 'success'
      ? 'bg-success border-success text-on-primary'
      : tone === 'primary'
      ? 'bg-primary border-primary text-on-primary'
      : 'bg-secondary border-secondary text-on-secondary';

  const uncheckedBorder =
    state === 'error'
      ? 'bg-error-container/15 border-error hover:border-error'
      : state === 'success'
      ? 'bg-success-container/20 border-success hover:border-success'
      : 'bg-surface-container-lowest border-control-border hover:border-secondary';

  const focusOutline =
    state === 'error'
      ? 'focus-visible:outline-error'
      : state === 'success'
      ? 'focus-visible:outline-success'
      : 'focus-visible:outline-secondary';

  const boxSize = size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel}
      aria-invalid={state === 'error' || undefined}
      disabled={disabled}
      onClick={onChange}
      className={`group -m-3 p-3 sm:-m-1 sm:p-1 inline-flex items-center gap-2 shrink-0 rounded cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${focusOutline} disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none ${className}`.trim()}
    >
      <span
        aria-hidden="true"
        className={`${boxSize} rounded-xs border flex items-center justify-center transition-[color,background-color,border-color,transform] duration-fast group-active:scale-95 shrink-0 ${
          checked ? checkedBg : uncheckedBorder
        }`}
      >
        {checked && <Icon icon={Check} size="xs" emphasis />}
      </span>
      {label && <span className="text-sm text-primary text-left">{label}</span>}
    </button>
  );
};

export interface RadioOption<T extends string> {
  value: T;
  label: string;
  description?: string;
  disabled?: boolean;
}

export interface RadioGroupProps<T extends string> {
  name: string;
  value: T;
  onChange: (value: T) => void;
  options: RadioOption<T>[];
  ariaLabel: string;
  layout?: 'horizontal' | 'vertical' | 'grid';
  validationState?: ValidationState;
  hasError?: boolean;
  disabled?: boolean;
  className?: string;
}

export function RadioGroup<T extends string>({
  name,
  value,
  onChange,
  options,
  ariaLabel,
  layout = 'horizontal',
  validationState,
  hasError = false,
  disabled = false,
  className = '',
}: RadioGroupProps<T>) {
  const state = resolveValidationState(validationState, hasError);
  const layoutClass =
    layout === 'vertical'
      ? 'flex flex-col gap-2'
      : layout === 'grid'
      ? 'grid grid-cols-1 sm:grid-cols-2 gap-2'
      : 'flex flex-wrap gap-2';

  const focusRing =
    state === 'error'
      ? 'has-[:focus-visible]:outline-error'
      : state === 'success'
      ? 'has-[:focus-visible]:outline-success'
      : 'has-[:focus-visible]:outline-secondary';

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      aria-invalid={state === 'error' || undefined}
      aria-disabled={disabled || undefined}
      className={`${layoutClass} ${className}`.trim()}
    >
      {options.map((opt) => {
        const selected = opt.value === value;
        const optDisabled = disabled || Boolean(opt.disabled);

        const stateStyle = selected
          ? state === 'error'
            ? 'bg-error text-on-error border-error'
            : state === 'success'
            ? 'bg-success text-on-primary border-success'
            : 'bg-primary text-on-primary border-primary'
          : state === 'error'
          ? 'bg-error-container/15 text-on-surface border-error hover:bg-error-container/30'
          : state === 'success'
          ? 'bg-success-container/20 text-on-surface border-success hover:bg-success-container/35'
          : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:border-secondary hover:text-primary active:bg-surface-container';

        return (
          <label
            key={opt.value}
            className={`flex items-start gap-2 px-3 py-2 rounded border text-xs transition-[color,background-color,border-color,transform] duration-fast has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 ${focusRing} ${
              optDisabled
                ? 'opacity-50 cursor-not-allowed pointer-events-none'
                : 'cursor-pointer active:scale-[0.985]'
            } ${stateStyle}`}
          >
            <input
              type="radio"
              name={name}
              value={opt.value}
              checked={selected}
              disabled={optDisabled}
              onChange={() => {
                if (!optDisabled) onChange(opt.value);
              }}
              className="sr-only"
            />
            <span
              aria-hidden="true"
              className={`mt-1 w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                selected ? 'border-secondary-fixed' : 'border-control-border'
              }`}
            >
              {selected && <span className="w-1.5 h-1.5 rounded-full bg-secondary-fixed" />}
            </span>
            <span className="min-w-0">
              <span className="font-semibold block leading-snug">{opt.label}</span>
              {opt.description && (
                <span
                  className={`block text-2xs mt-1 leading-snug ${
                    selected ? 'text-on-primary/80' : 'text-outline'
                  }`}
                >
                  {opt.description}
                </span>
              )}
            </span>
          </label>
        );
      })}
    </div>
  );
}
