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
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
  type PopoverProps,
} from '@ui-sdk/react/popover';
import { useGlassAppearance } from '@/lib/glass-mode';
import type { GlassButtonProps, GlassButtonSize } from '@/components/liquid-glass/glass-button';
import type { GlassTabsProps, GlassTabOption } from '@/components/liquid-glass/glass-tabs';
import type {
  GlassPopoverProps,
  GlassPopoverTriggerProps,
  GlassPopoverContentProps,
  GlassPopoverCloseProps,
} from '@/components/liquid-glass/glass-popover';
import type { RangeSliderProps } from '@/components/liquid-glass/controls/RangeSlider';
import type { SwitchProps } from '@/components/liquid-glass/controls/Switch';

type LiquidGlassModule = typeof import('@/components/liquid-glass');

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

let liquidBundleCache: LiquidGlassModule | null = null;
let liquidBundlePromise: Promise<LiquidGlassModule> | null = null;

function ensureLiquidBundle(): Promise<LiquidGlassModule> {
  if (!liquidBundlePromise) {
    liquidBundlePromise = import('@/components/liquid-glass').then((mod) => {
      liquidBundleCache = mod;
      return mod;
    });
  }
  return liquidBundlePromise;
}

function useLiquidGlassModule(): LiquidGlassModule | null {
  const { mode, mounted } = useGlassAppearance();
  const [nativeApp, setNativeApp] = useState(false);
  const [mod, setMod] = useState<LiquidGlassModule | null>(liquidBundleCache);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      setNativeApp(Boolean(document.documentElement.getAttribute('data-native-app')));
    }
  }, []);

  const wantsLiquid = mounted && (nativeApp || mode === 'liquid');

  useEffect(() => {
    if (!wantsLiquid || mod) return;
    let active = true;
    void ensureLiquidBundle().then((loaded) => {
      if (active) setMod(loaded);
    });
    return () => {
      active = false;
    };
  }, [wantsLiquid, mod]);

  return wantsLiquid ? mod : null;
}

function useIsLiquidActive(): boolean {
  return Boolean(useLiquidGlassModule());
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
  const liquidMod = useLiquidGlassModule();

  if (liquidMod) {
    const LiquidGlassButton = liquidMod.GlassButton;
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
    `inline-flex shrink-0 items-center justify-center rounded-full font-semibold whitespace-nowrap select-none cursor-pointer transition-transform duration-150 active:scale-[0.97] disabled:opacity-45 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus [&_svg]:shrink-0 ${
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
  const liquidMod = useLiquidGlassModule();
  const groupRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Map<T, HTMLButtonElement>>(new Map());
  const [indicator, setIndicator] = useState<{ x: number; w: number; ready: boolean }>({
    x: 0,
    w: 0,
    ready: false,
  });

  useEffect(() => {
    if (liquidMod) return;
    const measure = () => {
      if (value === null) {
        setIndicator({ x: 0, w: 0, ready: false });
        return;
      }
      const btn = btnRefs.current.get(value);
      if (!btn) {
        setIndicator((prev) => (prev.ready ? { x: 0, w: 0, ready: false } : prev));
        return;
      }
      const w = btn.offsetWidth;
      const x = btn.offsetLeft - 4;
      if (w > 0) {
        setIndicator({ x, w, ready: true });
      }
    };
    measure();
    const el = groupRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(el);
    return () => ro.disconnect();
  }, [value, options, size, liquidMod]);

  if (liquidMod) {
    const LiquidGlassTabs = liquidMod.GlassTabs as <U extends string>(props: GlassTabsProps<U>) => ReactElement;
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
      ref={groupRef}
      role="radiogroup"
      aria-label={aria['aria-label']}
      className={`ios-glass-pill relative inline-flex items-center gap-1 rounded-full p-1 ${className}`.trim()}
    >
      {indicator.ready && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-1 bottom-1 left-1 rounded-full transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${highlightClassName}`}
          style={{
            width: `${indicator.w}px`,
            transform: `translate3d(${indicator.x}px, 0, 0)`,
          }}
        />
      )}
      {options.map((opt: GlassTabOption<T>) => {
        const selected = value === opt.value;
        return (
          <button
            key={opt.value}
            ref={(node) => {
              if (node) btnRefs.current.set(opt.value, node);
              else btnRefs.current.delete(opt.value);
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={opt['aria-label']}
            onClick={() => onValueChange(opt.value)}
            className={`relative z-[1] inline-flex items-center justify-center rounded-full font-semibold whitespace-nowrap select-none cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${TAB_SIZES[size]} ${
              selected
                ? `text-content ${indicator.ready ? '' : highlightClassName}`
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
  const liquidMod = useLiquidGlassModule();
  if (liquidMod) {
    const LiquidGlassButtonGroup = liquidMod.GlassButtonGroup;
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
  const liquidMod = useLiquidGlassModule();
  if (liquidMod) {
    const LiquidGlassButtonGroupItem = liquidMod.GlassButtonGroupItem;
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
  const liquidMod = useLiquidGlassModule();
  if (liquidMod) {
    const LiquidGlassButtonGroupSeparator = liquidMod.GlassButtonGroupSeparator;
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
}: {
  children?: ReactNode;
  tempo?: 'default' | 'quick';
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const ctxVal = useMemo(() => ({ open, setOpen }), [open]);

  useEffect(() => {
    if (!open) return;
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
  }, [open]);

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
  const { open, setOpen } = useContext(DropdownContext);

  return (
    <button
      type="button"
      aria-haspopup="menu"
      aria-expanded={open}
      aria-label={ariaLabel}
      data-testid={dataTestId}
      onClick={() => setOpen((v) => !v)}
      className={`ios-glass-pill h-10 px-3.5 rounded-full inline-flex items-center justify-center text-content font-medium transition-transform duration-100 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${className}`.trim()}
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
  const { open } = useContext(DropdownContext);

  if (!open) return null;

  const alignCls =
    align === 'start' ? 'left-0' : align === 'center' ? 'left-1/2 -translate-x-1/2' : 'right-0';

  return (
    <div
      role="menu"
      className={`muxaro-popover-surface muxaro-apple-popup absolute ${alignCls} top-12 z-[90] rounded-2xl p-1.5 ${className}`.trim()}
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
  const { setOpen } = useContext(DropdownContext);

  return (
    <button
      type="button"
      role="menuitem"
      onClick={() => {
        onSelect?.();
        setOpen(false);
      }}
      className={`w-full px-2.5 rounded-xl flex items-center text-left text-content hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors duration-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${className}`.trim()}
    >
      {children}
    </button>
  );
}

export function AdaptiveGlassPopover({
  children,
  from: _from,
  tempo: _tempo,
  ...options
}: GlassPopoverProps & PopoverProps) {
  return <Popover {...options}>{children}</Popover>;
}

export function AdaptiveGlassPopoverTrigger({
  children,
  className = '',
  ...rest
}: GlassPopoverTriggerProps) {
  return (
    <PopoverTrigger
      className={`ios-glass-pill h-9 px-3.5 rounded-full inline-flex items-center justify-center gap-1.5 text-xs font-medium text-content-secondary hover:text-content transition-transform duration-100 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${className}`.trim()}
      {...rest}
    >
      {children}
    </PopoverTrigger>
  );
}

export function AdaptiveGlassPopoverContent({
  children,
  className = '',
  over = 'edge',
  side = 'bottom',
  align = 'end',
  sideOffset = 8,
  ...rest
}: GlassPopoverContentProps) {
  return (
    <PopoverContent
      side={over === 'center' ? 'bottom' : side}
      align={align}
      sideOffset={sideOffset}
      className={`z-[90] muxaro-popover-surface muxaro-apple-popup w-72 max-w-[calc(100vw-1rem)] rounded-3xl p-4 text-content outline-none ${className}`.trim()}
      {...rest}
    >
      {children}
    </PopoverContent>
  );
}

export function AdaptiveGlassPopoverTitle({
  className = '',
  ...rest
}: { className?: string } & Omit<ComponentProps<typeof PopoverTitle>, 'className' | 'render'>) {
  return <PopoverTitle className={`text-xs font-semibold tracking-tight text-content ${className}`.trim()} {...rest} />;
}

export function AdaptiveGlassPopoverDescription({
  className = '',
  ...rest
}: { className?: string } & Omit<ComponentProps<typeof PopoverDescription>, 'className' | 'render'>) {
  return <PopoverDescription className={`text-xs leading-relaxed text-content-secondary ${className}`.trim()} {...rest} />;
}

export function AdaptiveGlassPopoverClose({
  variant: _variant = 'quiet',
  className = '',
  ...rest
}: GlassPopoverCloseProps) {
  return (
    <PopoverClose
      className={`inline-flex items-center justify-center rounded-full transition-colors duration-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${className}`.trim()}
      {...rest}
    />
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
      const id = win.requestIdleCallback(() => setReady(true), { timeout: 5000 });
      return () => win.cancelIdleCallback?.(id);
    }
    const t = setTimeout(() => setReady(true), 3500);
    return () => clearTimeout(t);
  }, []);

  if (!ready) return null;
  return <LazyGlassToaster side={side} align={align} />;
}
