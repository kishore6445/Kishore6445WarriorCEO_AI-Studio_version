import React from 'react';
import { Search, X } from 'lucide-react';
import { ValidationState } from './FormControls';
import { Icon } from './Icon';

export interface TabOption<T extends string> {
  value: T;
  label: string;
  count?: number;
  disabled?: boolean;
}

export interface TabsProps<T extends string> {
  options: TabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  variant?: 'segmented' | 'underline';
  className?: string;
}

export function Tabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  variant = 'segmented',
  className = '',
}: TabsProps<T>) {
  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const step = e.key === 'ArrowRight' ? 1 : -1;
    for (let offset = 1; offset <= options.length; offset++) {
      const nextIdx = (idx + step * offset + options.length) % options.length;
      if (!options[nextIdx].disabled) {
        onChange(options[nextIdx].value);
        break;
      }
    }
  };

  if (variant === 'underline') {
    return (
      <div
        role="tablist"
        aria-label={ariaLabel}
        className={`flex items-center gap-4 border-b border-outline-variant ${className}`.trim()}
      >
        {options.map((opt, idx) => {
          const active = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              role="tab"
              aria-selected={active}
              disabled={opt.disabled}
              tabIndex={active ? 0 : -1}
              onClick={() => !opt.disabled && onChange(opt.value)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={`py-2 px-1 -mb-px border-b-2 text-xs font-semibold transition-[color,border-color,transform] duration-fast whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary active:scale-[0.985] disabled:opacity-45 disabled:cursor-not-allowed disabled:pointer-events-none ${
                active
                  ? 'border-secondary text-primary'
                  : 'border-transparent text-on-surface-variant hover:text-primary hover:border-outline-variant'
              }`}
            >
              {opt.label}
              {typeof opt.count === 'number' && (
                <span className="ml-1 font-telemetry-sm text-outline">({opt.count})</span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex items-center gap-1 p-1 rounded bg-surface-container border border-outline-variant/80 ${className}`.trim()}
    >
      {options.map((opt, idx) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={opt.disabled}
            tabIndex={active ? 0 : -1}
            onClick={() => !opt.disabled && onChange(opt.value)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`px-3 py-2 rounded-sm text-xs font-semibold transition-[color,background-color,transform] duration-fast whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary active:scale-[0.985] disabled:opacity-45 disabled:cursor-not-allowed disabled:pointer-events-none ${
              active
                ? 'bg-primary text-on-primary'
                : 'text-on-surface-variant hover:text-primary hover:bg-surface-container-lowest active:bg-surface-container-high'
            }`}
          >
            {opt.label}
            {typeof opt.count === 'number' && (
              <span
                className={`ml-1 font-telemetry-sm ${
                  active ? 'text-secondary-fixed' : 'text-outline'
                }`}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export interface NavItemProps {
  label: string;
  ariaLabel?: string;
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  variant?: 'sidebar' | 'mobile';
  surface?: 'light' | 'dark';
  badgeCount?: number;
  disabled?: boolean;
}

export const NavItem: React.FC<NavItemProps> = ({
  label,
  ariaLabel,
  active,
  onClick,
  icon,
  variant = 'sidebar',
  surface = 'dark',
  badgeCount = 0,
  disabled = false,
}) => {
  if (variant === 'mobile') {
    const computedAria = ariaLabel
      ? badgeCount > 0
        ? `${ariaLabel} (${badgeCount} open)`
        : ariaLabel
      : undefined;

    return (
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        aria-label={computedAria}
        aria-current={active ? 'page' : undefined}
        className={`relative min-h-14 py-2 px-1 flex flex-col items-center justify-center gap-1 transition-[color,background-color,border-color,transform] duration-fast cursor-pointer border-t-2 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-secondary active:scale-[0.97] disabled:opacity-45 disabled:cursor-not-allowed disabled:pointer-events-none ${
          active
            ? 'border-secondary text-secondary bg-secondary-fixed/15 font-semibold'
            : 'border-transparent text-on-surface-variant hover:text-primary hover:bg-surface-container-low/60 active:bg-surface-container'
        }`}
      >
        <span className="relative inline-flex items-center justify-center">
          {icon}
          {badgeCount > 0 && (
            <span
              aria-hidden="true"
              className="absolute -top-1.5 -right-2.5 min-w-[1.125rem] min-h-[1.125rem] px-1 rounded-sm bg-secondary text-on-secondary text-micro font-bold flex items-center justify-center leading-none tabular-nums"
            >
              {badgeCount}
            </span>
          )}
        </span>
        <span className="text-2xs leading-tight text-center break-words">{label}</span>
      </button>
    );
  }

  const sidebarClasses =
    surface === 'dark'
      ? active
        ? 'bg-surface-container-high text-on-surface font-semibold focus-visible:outline-secondary-fixed'
        : 'text-primary-fixed-dim hover:bg-surface-container-high/15 hover:text-on-primary active:bg-surface-container-high/25 focus-visible:outline-secondary-fixed'
      : active
      ? 'bg-primary text-on-primary font-semibold focus-visible:outline-secondary'
      : 'text-on-surface-variant hover:bg-surface-container hover:text-primary active:bg-surface-container-high focus-visible:outline-secondary';

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel}
      aria-current={active ? 'page' : undefined}
      className={`w-full flex items-center gap-space-md px-space-md py-space-sm rounded transition-[color,background-color,transform] duration-fast text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-[0.985] disabled:opacity-45 disabled:cursor-not-allowed disabled:pointer-events-none ${sidebarClasses}`}
    >
      {icon}
      <span className="font-label-md flex-1 min-w-0 break-words">{label}</span>
      {badgeCount > 0 && (
        <span
          className={`font-telemetry-sm tabular-nums ${
            active
              ? surface === 'dark'
                ? 'text-secondary font-bold'
                : 'text-secondary-fixed font-bold'
              : surface === 'dark'
              ? 'text-secondary-fixed/90'
              : 'text-outline'
          }`}
          aria-label={`${badgeCount} open`}
        >
          {badgeCount}
        </span>
      )}
    </button>
  );
};

export interface SearchFilterBarProps {
  query: string;
  onQueryChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
  filters?: React.ReactNode;
  activeFilterCount?: number;
  onResetFilters?: () => void;
  loading?: boolean;
  disabled?: boolean;
  validationState?: ValidationState;
  className?: string;
}

export const SearchFilterBar: React.FC<SearchFilterBarProps> = ({
  query,
  onQueryChange,
  placeholder = 'Search…',
  ariaLabel = 'Search',
  inputRef,
  onKeyDown,
  filters,
  activeFilterCount = 0,
  onResetFilters,
  loading = false,
  disabled = false,
  validationState = 'default',
  className = '',
}) => {
  const isDisabled = disabled || loading;

  const stateClasses =
    validationState === 'error'
      ? 'bg-error-container/15 border-error focus:border-error focus-visible:outline-error'
      : validationState === 'success'
      ? 'bg-success-container/20 border-success focus:border-success focus-visible:outline-success'
      : 'bg-surface-container-low border-control-border hover:border-primary/70 focus:border-secondary focus-visible:outline-secondary disabled:hover:border-control-border';

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`.trim()}>
      <div className="relative flex-1 min-w-[12rem]">
        {loading ? (
          <span
            aria-hidden="true"
            className="w-4 h-4 rounded-full border-2 border-secondary border-t-transparent animate-spin absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          />
        ) : (
          <Icon
            icon={Search}
            size="sm"
            className="text-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          />
        )}
        <input
          ref={inputRef}
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          disabled={isDisabled}
          aria-busy={loading || undefined}
          aria-invalid={validationState === 'error' || undefined}
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          aria-label={ariaLabel}
          className={`w-full pl-9 pr-8 py-2 rounded border text-sm text-primary placeholder:text-outline transition-colors duration-fast focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50 disabled:cursor-not-allowed ${stateClasses}`}
        />
        {query && !isDisabled && (
          <button
            type="button"
            onClick={() => onQueryChange('')}
            aria-label="Clear search"
            title="Clear search"
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-outline hover:text-primary hover:bg-surface-container active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-secondary transition-[color,background-color,transform] cursor-pointer"
          >
            <Icon icon={X} size="xs" />
          </button>
        )}
      </div>
      {filters}
      {activeFilterCount > 0 && onResetFilters && (
        <button
          type="button"
          disabled={isDisabled}
          onClick={onResetFilters}
          className="px-3 py-2 rounded bg-surface-container hover:bg-surface-container-high active:bg-surface-dim active:scale-[0.985] text-xs font-semibold text-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary transition-[color,background-color,transform] cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Reset ({activeFilterCount})
        </button>
      )}
    </div>
  );
};
