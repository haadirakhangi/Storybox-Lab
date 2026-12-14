"use client";

import { useId } from "react";

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format = (v) => String(v),
  color = "var(--accent)",
  hint,
  className = "",
}: {
  label: React.ReactNode;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
  color?: string;
  hint?: string;
  className?: string;
}) {
  const id = useId();
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className={`min-w-0 ${className}`}>
      <div className="flex items-baseline justify-between gap-3 text-[14px]">
        <label htmlFor={id} className="text-ink-2">
          {label}
        </label>
        <output htmlFor={id} className="font-mono text-[14px] tabular-nums text-ink">
          {format(value)}
        </output>
      </div>
      <input
        id={id}
        type="range"
        className="sb-range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ ["--pct" as string]: `${pct}%`, ["--track-fill" as string]: color }}
        aria-describedby={hint ? `${id}-hint` : undefined}
      />
      {hint && (
        <p id={`${id}-hint`} className="text-[12.5px] leading-snug text-ink-3">
          {hint}
        </p>
      )}
    </div>
  );
}

export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
  size = "md",
}: {
  label?: React.ReactNode;
  value: T;
  options: { value: T; label: React.ReactNode; title?: string }[];
  onChange: (v: T) => void;
  size?: "sm" | "md";
}) {
  return (
    <div className="min-w-0">
      {label && <div className="mb-1 text-[14px] text-ink-2">{label}</div>}
      <div role="radiogroup" className="inline-flex flex-wrap rounded-lg border border-line bg-surface-2 p-0.5">
        {options.map((o) => {
          const active = o.value === value;
          return (
            <button
              key={String(o.value)}
              role="radio"
              aria-checked={active}
              title={o.title}
              onClick={() => onChange(o.value)}
              className={`sb-focus rounded-md ${size === "sm" ? "px-2.5 py-1 text-[13px]" : "px-3 py-1.5 text-[14px]"} transition-colors ${
                active ? "bg-surface text-ink shadow-sm ring-1 ring-line" : "text-ink-2 hover:text-ink"
              }`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
  color = "var(--accent)",
}: {
  label: React.ReactNode;
  checked: boolean;
  onChange: (v: boolean) => void;
  color?: string;
}) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="sb-focus group inline-flex items-center gap-2.5 rounded-md py-1 text-left text-[14px] text-ink"
    >
      <span
        className="relative inline-block h-[22px] w-[38px] shrink-0 rounded-full transition-colors"
        style={{ background: checked ? color : "var(--axis)" }}
      >
        <span
          className="absolute top-[3px] h-4 w-4 rounded-full bg-white shadow transition-[left]"
          style={{ left: checked ? 19 : 3 }}
        />
      </span>
      <span>{label}</span>
    </button>
  );
}

export function Button({
  children,
  onClick,
  variant = "default",
  disabled,
  title,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  variant?: "default" | "primary" | "ghost";
  disabled?: boolean;
  title?: string;
}) {
  const styles = {
    default: "border border-line bg-surface text-ink hover:bg-surface-2",
    primary: "border border-accent bg-accent text-white hover:opacity-90",
    ghost: "text-ink-2 hover:text-ink",
  }[variant];
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`sb-focus inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[14px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${styles}`}
    >
      {children}
    </button>
  );
}

export function StatTile({ label, value, sub }: { label: React.ReactNode; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-lg border border-line bg-surface px-3.5 py-2.5">
      <div className="text-[12.5px] uppercase tracking-wide text-ink-3">{label}</div>
      <div className="mt-0.5 text-[22px] font-semibold leading-tight text-ink">{value}</div>
      {sub && <div className="text-[12.5px] text-ink-2">{sub}</div>}
    </div>
  );
}

/** A coloured role word: <Q>query</Q>, <K>key</K>, <V>value</V>. */
export function Q({ children }: { children: React.ReactNode }) {
  return <span className="role-q">{children}</span>;
}
export function K({ children }: { children: React.ReactNode }) {
  return <span className="role-k">{children}</span>;
}
export function V({ children }: { children: React.ReactNode }) {
  return <span className="role-v">{children}</span>;
}
