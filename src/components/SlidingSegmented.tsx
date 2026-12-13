import React, { useLayoutEffect, useRef, useState } from 'react';

export interface SlidingSegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
  icon?: React.ReactNode;
  testId?: string;
  ariaLabel?: string;
}

interface SlidingSegmentedProps<T extends string> {
  options: Array<SlidingSegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  variant: 'web' | 'app';
  layout?: 'grid' | 'grid-2' | 'grid-3' | 'inline';
  size?: 'sm' | 'md';
  tone?: 'tactile' | 'pill';
  testId?: string;
  ariaLabel?: string;
  className?: string;
}

export function SlidingSegmented<T extends string>({
  options,
  value,
  onChange,
  variant,
  layout = 'grid',
  size = 'md',
  tone = 'tactile',
  testId,
  ariaLabel,
  className = '',
}: SlidingSegmentedProps<T>): React.ReactElement {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Partial<Record<T, HTMLButtonElement | null>>>({});
  const [indicator, setIndicator] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
    ready: boolean;
  }>({ left: 0, top: 0, width: 0, height: 0, ready: false });
  const [pulseCount, setPulseCount] = useState(0);
  const prevValueRef = useRef<T>(value);

  useLayoutEffect(() => {
    const update = () => {
      const btn = btnRefs.current[value];
      if (!btn) return;
      setIndicator({
        left: btn.offsetLeft,
        top: btn.offsetTop,
        width: btn.offsetWidth,
        height: btn.offsetHeight,
        ready: true,
      });
    };

    update();
    if (prevValueRef.current !== value) {
      prevValueRef.current = value;
      setPulseCount((c) => c + 1);
    }

    const el = trackRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [value, options.length]);

  const colsClass =
    layout === 'inline'
      ? 'inline-flex items-center gap-1'
      : layout === 'grid-2'
        ? 'grid grid-cols-2 gap-1.5'
        : layout === 'grid-3'
          ? 'grid grid-cols-3 gap-1.5'
          : options.length === 3
            ? 'grid grid-cols-3 gap-1.5'
            : options.length === 4
              ? 'grid grid-cols-4 gap-1.5'
              : 'flex items-center gap-1.5';

  const padClass =
    size === 'sm'
      ? variant === 'app'
        ? 'h-9 px-2.5 text-xs rounded-xl'
        : 'px-2 py-1.5 text-[10.5px] rounded-lg'
      : variant === 'app'
        ? 'h-10 px-2 text-xs rounded-xl'
        : 'py-2 px-2 text-xs rounded-xl';

  return (
    <div
      ref={trackRef}
      role="group"
      aria-label={ariaLabel}
      data-testid={testId}
      className={`seg-track ${variant === 'app' ? 'is-app' : 'is-web'} ${
        tone === 'pill' ? 'is-pill' : 'is-tactile'
      } ${colsClass} ${className}`}
    >
      <span
        key={pulseCount > 0 ? 'settled' : 'init'}
        className={`seg-indicator ${variant === 'app' ? 'is-app' : 'is-web'} ${
          tone === 'pill' ? 'is-pill' : 'is-tactile'
        }`}
        aria-hidden="true"
        style={{
          transform: `translate3d(${indicator.left}px, ${indicator.top}px, 0)`,
          width: `${indicator.width}px`,
          height: `${indicator.height}px`,
          opacity: indicator.ready ? 1 : 0,
        }}
      />
      {options.map((opt) => {
        const isActive = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              btnRefs.current[opt.value] = el;
            }}
            type="button"
            data-testid={opt.testId}
            aria-label={opt.ariaLabel}
            aria-pressed={isActive}
            className={`seg-option ${variant === 'app' ? 'is-app' : 'is-web'} ${
              isActive ? 'is-active' : ''
            } ${padClass}`}
            onClick={() => onChange(opt.value)}
          >
            {opt.icon}
            <span className={typeof opt.label === 'string' && opt.label.includes('x') ? 'tabular-nums' : ''}>
              {opt.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
