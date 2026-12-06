'use client';

import React, {
  cloneElement,
  createContext,
  isValidElement,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from 'react';
import dynamic from 'next/dynamic';
import { useGlassAppearance } from '@/lib/glass-mode';
import type { GlassButtonProps, GlassButtonSize } from '@/components/liquid-glass/glass-button';
import type { GlassTabsProps, GlassTabOption } from '@/components/liquid-glass/glass-tabs';
import type { RangeSliderProps } from '@/components/liquid-glass/controls/RangeSlider';
import type { SwitchProps } from '@/components/liquid-glass/controls/Switch';

const LiquidGlassButton = dynamic(
  () => import('@/components/liquid-glass').then((m) => m.GlassButton),
  { ssr: false }
);

const LiquidGlassTabs = dynamic(
  () => import('@/components/liquid-glass').then((m) => m.GlassTabs),
  { ssr: false }
) as <T extends string>(props: GlassTabsProps<T>) => ReactElement;

const LiquidGlassButtonGroup = dynamic(
  () => import('@/components/liquid-glass').then((m) => m.GlassButtonGroup),
  { ssr: false }
);

const LiquidGlassButtonGroupItem = dynamic(
  () => import('@/components/liquid-glass').then((m) => m.GlassButtonGroupItem),
  { ssr: false }
);

const LiquidGlassButtonGroupSeparator = dynamic(
  () => import('@/components/liquid-glass').then((m) => m.GlassButtonGroupSeparator),
  { ssr: false }
);

const LiquidGlassDropdownMenu = dynamic(
  () => import('@/components/liquid-glass/glass-dropdown-menu').then((m) => m.GlassDropdownMenu),
  { ssr: false }
);

const LiquidGlassDropdownMenuTrigger = dynamic(
  () =>
    import('@/components/liquid-glass/glass-dropdown-menu').then(
      (m) => m.GlassDropdownMenuTrigger
    ),
  { ssr: false }
);

const LiquidGlassDropdownMenuContent = dynamic(
  () =>
    import('@/components/liquid-glass/glass-dropdown-menu').then(
      (m) => m.GlassDropdownMenuContent
    ),
  { ssr: false }
);

const LiquidGlassDropdownMenuItem = dynamic(
  () =>
    import('@/components/liquid-glass/glass-dropdown-menu').then(
      (m) => m.GlassDropdownMenuItem
    ),
  { ssr: false }
);

const LiquidRangeSlider = dynamic(
  () => import('@/components/liquid-glass/controls/RangeSlider').then((m) => m.RangeSlider),
  { ssr: false }
);

const LiquidSwitch = dynamic(
  () => import('@/components/liquid-glass/controls/Switch').then((m) => m.Switch),
  { ssr: false }
);

const LazyGlassToaster = dynamic(
  () => import('@/components/liquid-glass/glass-toast').then((m) => m.GlassToaster),
  { ssr: false }
);

function useIsLiquidActive(): boolean {
  const { mode, mounted } = useGlassAppearance();
  const [nativeApp, setNativeApp] = useState(false);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      setNativeApp(Boolean(document.documentElement.getAttribute('data-native-app')));
    }
  }, []);

  if (!mounted) return false;
  return nativeApp || mode === 'liquid';
}

const BTN_SIZES: Record<GlassButtonSize, string> = {
  sm: 'h-8 gap-1.5 px-4 text-[13px] [&_svg]:size-3.5',
  md: 'h-10 gap-2 px-5 text-sm [&_svg]:size-4',
  lg: 'h-12 gap-2 px-6 text-[15px] [&_svg]:size-[18px]',
  xl: 'h-16 gap-2.5 px-8 text-lg [&_svg]:size-5',
};

export function AdaptiveGlassButton({
  children,
  material = 'clear',
  size = 'md',
  icon,
  iconPosition = 'end',
  asChild = false,
  className = '',
  tint: _tint,
  pull: _pull,
  tempo: _tempo,
  type = 'button',
  ...rest
}: GlassButtonProps) {
  const isLiquid = useIsLiquidActive();

  if (isLiquid) {
    return (
      <LiquidGlassButton
        material={material}
        size={size}
        icon={icon}
        iconPosition={iconPosition}
        asChild={asChild}
        className={className}
        type={type}
        {...rest}
      >
        {children}
      </LiquidGlassButton>
    );
  }

  const baseCls =
    `inline-flex items-center justify-center rounded-full font-medium whitespace-nowrap select-none cursor-pointer transition-transform duration-150 active:scale-[0.97] disabled:opacity-45 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
      material === 'clear' ? 'ios-glass-pill text-content' : 'shadow-sm'
    } ${BTN_SIZES[size]} ${className}`.trim();

  const inner = (
    <>
      {icon && iconPosition === 'start' ? icon : null}
      {children}
      {icon && iconPosition !== 'start' ? icon : null}
    </>
  );

  if (asChild && isValidElement(children)) {
    const child = children as ReactElement<{ className?: string }>;
    return cloneElement(child, {
      ...rest,
      className: `${baseCls} ${child.props.className || ''}`.trim(),
    } as Record<string, unknown>);
  }

  return (
    <button type={type} className={baseCls} {...(rest as ComponentProps<'button'>)}>
      {inner}
    </button>
  );
}

const TAB_SIZES = {
  sm: 'h-7 px-3 text-xs gap-1.5 [&_svg]:size-3.5',
  md: 'h-8 px-3.5 text-[13px] gap-1.5 [&_svg]:size-4',
  lg: 'h-10 px-4 text-sm gap-2 [&_svg]:size-4',
};

export function AdaptiveGlassTabs<T extends string>({
  options,
  value,
  onValueChange,
  name,
  size = 'md',
  highlightClassName = 'bg-white dark:bg-zinc-800 shadow-sm ring-1 ring-black/[0.06] dark:ring-white/[0.12]',
  className = '',
  ...aria
}: GlassTabsProps<T>) {
  const isLiquid = useIsLiquidActive();

  if (isLiquid) {
    return (
      <LiquidGlassTabs<T>
        options={options}
        value={value}
        onValueChange={onValueChange}
        name={name}
        size={size}
        highlightClassName={highlightClassName}
        className={className}
        aria-label={aria['aria-label']}
      />
    );
  }

  return (
    <div
      role="radiogroup"
      aria-label={aria['aria-label']}
      className={`ios-glass-pill relative inline-flex items-center gap-1 rounded-full p-1 ${className}`.trim()}
    >
      {options.map((opt: GlassTabOption<T>) => {
        const selected = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={opt['aria-label']}
            onClick={() => onValueChange(opt.value)}
            className={`relative inline-flex items-center justify-center rounded-full font-medium whitespace-nowrap select-none cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${TAB_SIZES[size]} ${
              selected
                ? `text-content ${highlightClassName}`
                : 'text-content-secondary hover:text-content'
            }`}
          >
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function AdaptiveGlassButtonGroup({
  children,
  className = '',
  size: _size,
  material: _material,
  ...rest
}: {
  children?: ReactNode;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  material?: 'clear' | 'tinted';
  'aria-label'?: string;
}) {
  const isLiquid = useIsLiquidActive();
  if (isLiquid) {
    return (
      <LiquidGlassButtonGroup size={_size} material={_material} className={className} {...rest}>
        {children}
      </LiquidGlassButtonGroup>
    );
  }

  return (
    <div
      role="toolbar"
      aria-label={rest['aria-label']}
      className={`ios-glass-pill inline-flex items-center gap-0.5 rounded-full p-1 h-10 ${className}`.trim()}
    >
      {children}
    </div>
  );
}

export function AdaptiveGlassButtonGroupItem({
  children,
  asChild = false,
  className = '',
  title,
  'aria-label': ariaLabel,
  'aria-pressed': ariaPressed,
  onClick,
}: {
  children?: ReactNode;
  asChild?: boolean;
  className?: string;
  title?: string;
  'aria-label'?: string;
  'aria-pressed'?: boolean;
  reveal?: string;
  onClick?: React.MouseEventHandler;
}) {
  const isLiquid = useIsLiquidActive();
  if (isLiquid) {
    return (
      <LiquidGlassButtonGroupItem
        asChild={asChild}
        className={className}
        title={title}
        aria-label={ariaLabel}
        aria-pressed={ariaPressed}
        onClick={onClick}
      >
        {children}
      </LiquidGlassButtonGroupItem>
    );
  }

  const cls =
    `min-w-8 h-8 px-2 rounded-full inline-flex items-center justify-center gap-1 text-xs text-content-secondary hover:text-content hover:bg-black/[0.05] dark:hover:bg-white/[0.08] [&_svg]:size-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${className}`.trim();

  if (asChild && isValidElement(children)) {
    const child = children as ReactElement<{ className?: string }>;
    return cloneElement(child, {
      title,
      'aria-label': ariaLabel,
      'aria-pressed': ariaPressed,
      className: `${cls} ${child.props.className || ''}`.trim(),
    } as Record<string, unknown>);
  }

  return (
    <button
      type="button"
      title={title}
      aria-label={ariaLabel}
      aria-pressed={ariaPressed}
      onClick={onClick}
      className={cls}
    >
      {children}
    </button>
  );
}

export function AdaptiveGlassButtonGroupSeparator({
  className = '',
}: {
  className?: string;
}) {
  const isLiquid = useIsLiquidActive();
  if (isLiquid) {
    return <LiquidGlassButtonGroupSeparator className={className} />;
  }
  return (
    <span
      aria-hidden="true"
      className={`w-px h-4 bg-black/[0.08] dark:bg-white/[0.12] shrink-0 ${className}`.trim()}
    />
  );
}

interface DropdownCtx {
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
}
const DropdownContext = createContext<DropdownCtx>({ open: false, setOpen: () => {} });

export function AdaptiveGlassDropdownMenu({
  children,
  tempo,
}: {
  children?: ReactNode;
  tempo?: 'default' | 'quick';
}) {
  const isLiquid = useIsLiquidActive();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const ctxVal = useMemo(() => ({ open, setOpen }), [open]);

  useEffect(() => {
    if (isLiquid || !open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isLiquid, open]);

  if (isLiquid) {
    return <LiquidGlassDropdownMenu tempo={tempo}>{children}</LiquidGlassDropdownMenu>;
  }

  return (
    <DropdownContext.Provider value={ctxVal}>
      <div ref={rootRef} className="relative inline-flex">
        {children}
      </div>
    </DropdownContext.Provider>
  );
}

export function AdaptiveGlassDropdownMenuTrigger({
  children,
  className = '',
  'aria-label': ariaLabel,
  'data-testid': dataTestId,
}: {
  children?: ReactNode;
  asChild?: boolean;
  className?: string;
  'aria-label'?: string;
  'data-testid'?: string;
}) {
  const isLiquid = useIsLiquidActive();
  const { open, setOpen } = useContext(DropdownContext);

  if (isLiquid) {
    return (
      <LiquidGlassDropdownMenuTrigger
        aria-label={ariaLabel}
        data-testid={dataTestId}
        className={className}
      >
        {children}
      </LiquidGlassDropdownMenuTrigger>
    );
  }

  return (
    <button
      type="button"
      aria-haspopup="menu"
      aria-expanded={open}
      aria-label={ariaLabel}
      data-testid={dataTestId}
      onClick={() => setOpen((v) => !v)}
      className={`ios-glass-pill h-10 px-3.5 rounded-full inline-flex items-center justify-center text-content font-medium transition-transform duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${className}`.trim()}
    >
      {children}
    </button>
  );
}

export function AdaptiveGlassDropdownMenuContent({
  children,
  align = 'end',
  className = '',
}: {
  children?: ReactNode;
  align?: 'start' | 'center' | 'end';
  className?: string;
}) {
  const isLiquid = useIsLiquidActive();
  const { open } = useContext(DropdownContext);

  if (isLiquid) {
    return (
      <LiquidGlassDropdownMenuContent align={align} className={className}>
        {children}
      </LiquidGlassDropdownMenuContent>
    );
  }

  if (!open) return null;

  const alignCls =
    align === 'start' ? 'left-0' : align === 'center' ? 'left-1/2 -translate-x-1/2' : 'right-0';

  return (
    <div
      role="menu"
      className={`ios-glass-card absolute ${alignCls} top-12 z-50 rounded-2xl p-1.5 shadow-elevated ${className}`.trim()}
    >
      <div className="max-h-72 overflow-y-auto flex flex-col gap-0.5">{children}</div>
    </div>
  );
}

export function AdaptiveGlassDropdownMenuItem({
  children,
  onSelect,
  className = '',
}: {
  children?: ReactNode;
  onSelect?: () => void;
  className?: string;
}) {
  const isLiquid = useIsLiquidActive();
  const { setOpen } = useContext(DropdownContext);

  if (isLiquid) {
    return (
      <LiquidGlassDropdownMenuItem onSelect={onSelect} className={className}>
        {children}
      </LiquidGlassDropdownMenuItem>
    );
  }

  return (
    <button
      type="button"
      role="menuitem"
      onClick={() => {
        onSelect?.();
        setOpen(false);
      }}
      className={`w-full px-2.5 rounded-xl flex items-center text-left text-content hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${className}`.trim()}
    >
      {children}
    </button>
  );
}

export function AdaptiveRangeSlider({
  value = 50,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  label = '',
  showValue = false,
  size = 'md',
  ...rest
}: RangeSliderProps) {
  const isLiquid = useIsLiquidActive();

  if (isLiquid) {
    return (
      <LiquidRangeSlider
        value={value}
        onChange={onChange}
        min={min}
        max={max}
        step={step}
        label={label}
        showValue={showValue}
        size={size}
        {...rest}
      />
    );
  }

  const pct = max > min ? Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100)) : 0;

  return (
    <div className="w-full flex items-center gap-3">
      <div className="relative flex-1 h-7 flex items-center">
        <div className="w-full h-2 rounded-full bg-black/[0.08] dark:bg-white/[0.14] overflow-hidden">
          <div
            className="h-full rounded-full bg-brand"
            style={{ width: `${pct}%` }}
          />
        </div>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-label={label || 'Range slider'}
          onChange={(e) => onChange?.(Number(e.target.value))}
          className="peer absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-6 h-4 rounded-full bg-white border border-black/15 shadow-sm peer-focus-visible:ring-2 peer-focus-visible:ring-focus"
          style={{ left: `${pct}%` }}
        />
      </div>
      {showValue && (
        <span className="text-xs font-mono text-content tabular-nums shrink-0">{value}</span>
      )}
    </div>
  );
}

export function AdaptiveSwitch({
  checked = false,
  onChange,
  label = 'Toggle',
  disabled = false,
  ...rest
}: SwitchProps) {
  const isLiquid = useIsLiquidActive();

  if (isLiquid) {
    return (
      <LiquidSwitch
        checked={checked}
        onChange={onChange}
        label={label}
        disabled={disabled}
        {...rest}
      />
    );
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label || 'Toggle setting'}
      disabled={disabled}
      onClick={() => onChange?.(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-50 ${
        checked
          ? 'border-brand bg-brand'
          : 'border-black/[0.12] dark:border-white/[0.16] bg-black/[0.1] dark:bg-white/[0.14]'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

export function AdaptiveGlassToaster({
  side = 'top',
  align = 'end',
}: {
  side?: 'top' | 'bottom';
  align?: 'start' | 'center' | 'end';
}) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(() => setReady(true), { timeout: 1800 });
      return () => win.cancelIdleCallback?.(id);
    }
    const t = setTimeout(() => setReady(true), 900);
    return () => clearTimeout(t);
  }, []);

  if (!ready) return null;
  return <LazyGlassToaster side={side} align={align} />;
}
