"use client";

import { useId, type InputHTMLAttributes, type ReactNode } from "react";

const inputBase = `
  w-full rounded-lg border bg-background px-3 py-2 text-body-sm text-foreground
  outline-none placeholder:text-foreground-muted
  disabled:cursor-not-allowed disabled:opacity-50
`;

function inputClass(invalid: boolean) {
  return `${inputBase} ${invalid ? "border-error" : "border-border focus:border-primary"}`;
}

type FieldShellProps = {
  label: string;
  hint?: string;
  error?: string | null;
  children: (ids: { id: string; describedBy: string | undefined }) => ReactNode;
  className?: string;
};

function FieldShell({ label, hint, error, children, className }: FieldShellProps) {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error ?? hint;

  return (
    <div className={`flex flex-col gap-1.5 ${className ?? ""}`}>
      <label htmlFor={id} className="text-label text-foreground-secondary">
        {label}
      </label>
      {children({ id, describedBy: note ? noteId : undefined })}
      {note && (
        <p
          id={noteId}
          className={`text-caption ${error ? "text-error" : "text-foreground-muted"}`}
        >
          {note}
        </p>
      )}
    </div>
  );
}

type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "className"> & {
  label: string;
  hint?: string;
  error?: string | null;
  className?: string;
};

export function TextField({
  label,
  hint,
  error,
  className,
  ...input
}: TextFieldProps) {
  return (
    <FieldShell label={label} hint={hint} error={error} className={className}>
      {({ id, describedBy }) => (
        <input
          {...input}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={inputClass(Boolean(error))}
        />
      )}
    </FieldShell>
  );
}

type TextAreaFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
  hint?: string;
  error?: string | null;
  disabled?: boolean;
  rows?: number;
};

export function TextAreaField({
  label,
  value,
  onChange,
  maxLength,
  hint,
  error,
  disabled,
  rows = 3,
}: TextAreaFieldProps) {
  return (
    <FieldShell label={label} hint={hint} error={error}>
      {({ id, describedBy }) => (
        <textarea
          id={id}
          value={value}
          rows={rows}
          maxLength={maxLength}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onChange={(event) => onChange(event.target.value)}
          className={`${inputClass(Boolean(error))} resize-none`}
        />
      )}
    </FieldShell>
  );
}

type SelectFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  hint?: string;
  error?: string | null;
  disabled?: boolean;
  className?: string;
};

export function SelectField({
  label,
  value,
  onChange,
  options,
  hint,
  error,
  disabled,
  className,
}: SelectFieldProps) {
  return (
    <FieldShell label={label} hint={hint} error={error} className={className}>
      {({ id, describedBy }) => (
        <select
          id={id}
          value={value}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onChange={(event) => onChange(event.target.value)}
          className={`${inputClass(Boolean(error))} [color-scheme:dark] hover:cursor-pointer`}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </FieldShell>
  );
}

type ButtonProps = {
  children: ReactNode;
  onClick?: () => void;
  type?: "button" | "submit";
  variant?: "primary" | "secondary" | "danger" | "ghost";
  size?: "md" | "sm";
  disabled?: boolean;
  busy?: boolean;
  className?: string;
};

const buttonVariants = {
  primary:
    "bg-primary text-background hover:bg-primary-hover",
  secondary:
    "border border-border text-foreground-secondary hover:bg-elevated",
  danger: "bg-error text-foreground hover:bg-error/80",
  ghost: "text-foreground-muted hover:bg-elevated hover:text-foreground",
} as const;

export function Button({
  children,
  onClick,
  type = "button",
  variant = "secondary",
  size = "md",
  disabled,
  busy,
  className,
}: ButtonProps) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={`
        inline-flex items-center justify-center gap-2 rounded-lg text-btn
        hover:cursor-pointer disabled:cursor-not-allowed disabled:opacity-50
        ${size === "sm" ? "px-2.5 py-1" : "px-3 py-2"}
        ${buttonVariants[variant]} ${className ?? ""}
      `}
    >
      {busy && (
        <span className="size-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
      )}
      {children}
    </button>
  );
}

export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "primary" | "warning" | "error" | "success";
}) {
  const tones = {
    neutral: "border-border text-foreground-muted",
    primary: "border-primary-outline text-primary",
    warning: "border-warning/50 text-warning",
    error: "border-error/50 text-error",
    success: "border-success/50 text-success",
  } as const;

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-caption whitespace-nowrap ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

/** A message the user must notice; announced to screen readers. */
export function Notice({
  children,
  tone = "error",
}: {
  children: ReactNode;
  tone?: "error" | "success" | "info";
}) {
  const tones = {
    error: "border-error/40 bg-error/10 text-error",
    success: "border-success/40 bg-success/10 text-success",
    info: "border-border bg-background text-foreground-secondary",
  } as const;

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-lg border px-3 py-2 text-body-sm ${tones[tone]}`}
    >
      {children}
    </div>
  );
}
