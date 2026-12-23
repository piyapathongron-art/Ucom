"use client";

import {
  createContext,
  useContext,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";

type FieldContextValue = {
  id: string;
  describedBy?: string;
  hasError: boolean;
};

const FieldContext = createContext<FieldContextValue | null>(null);

export type FormFieldProps = {
  label: string;
  required?: boolean;
  hint?: string;
  error?: string | null;
  htmlFor?: string;
  className?: string;
  children: ReactNode;
};

export function FormField({
  label,
  required = false,
  hint,
  error,
  htmlFor,
  className = "",
  children,
}: FormFieldProps) {
  const generatedId = useId();
  const id = htmlFor ?? generatedId;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <FieldContext.Provider value={{ id, describedBy, hasError: Boolean(error) }}>
      <div className={`space-y-1.5 ${className}`}>
        <label htmlFor={id} className="block text-xs font-semibold text-ink-muted">
          {label}
          {required && (
            <span aria-hidden="true" className="ml-0.5 text-danger">
              *
            </span>
          )}
        </label>
        {children}
        {hint && (
          <p id={hintId} className="text-xs text-ink-faint">
            {hint}
          </p>
        )}
        {error && (
          <p id={errorId} role="alert" className="text-xs font-medium text-danger">
            {error}
          </p>
        )}
      </div>
    </FieldContext.Provider>
  );
}

const ERROR_RING = "!border-danger focus-visible:!border-danger";

export type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  hasError?: boolean;
  numeric?: boolean;
  ref?: Ref<HTMLInputElement>;
};

export function Input({
  hasError,
  numeric = false,
  inputMode,
  id,
  className = "",
  ref,
  ...rest
}: InputProps) {
  const ctx = useContext(FieldContext);
  const invalid = hasError ?? ctx?.hasError ?? false;
  const describedBy = rest["aria-describedby"] ?? ctx?.describedBy;

  return (
    <input
      ref={ref}
      id={id ?? ctx?.id}
      inputMode={numeric ? (inputMode ?? "decimal") : inputMode}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      className={`ucom-field min-h-10 w-full px-3.5 py-2 text-sm placeholder:text-ink-faint ${
        numeric ? "num" : ""
      } ${invalid ? ERROR_RING : ""} ${className}`}
      {...rest}
    />
  );
}

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  hasError?: boolean;
  ref?: Ref<HTMLSelectElement>;
};

export function Select({
  hasError,
  id,
  className = "",
  ref,
  ...rest
}: SelectProps) {
  const ctx = useContext(FieldContext);
  const invalid = hasError ?? ctx?.hasError ?? false;
  const describedBy = rest["aria-describedby"] ?? ctx?.describedBy;

  return (
    <select
      ref={ref}
      id={id ?? ctx?.id}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      className={`ucom-field min-h-10 w-full px-3.5 py-2 text-sm ${
        invalid ? ERROR_RING : ""
      } ${className}`}
      {...rest}
    />
  );
}

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  hasError?: boolean;
  ref?: Ref<HTMLTextAreaElement>;
};

export function Textarea({
  hasError,
  id,
  rows = 3,
  className = "",
  ref,
  ...rest
}: TextareaProps) {
  const ctx = useContext(FieldContext);
  const invalid = hasError ?? ctx?.hasError ?? false;
  const describedBy = rest["aria-describedby"] ?? ctx?.describedBy;

  return (
    <textarea
      ref={ref}
      id={id ?? ctx?.id}
      rows={rows}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      className={`ucom-field w-full px-3.5 py-2.5 text-sm placeholder:text-ink-faint ${
        invalid ? ERROR_RING : ""
      } ${className}`}
      {...rest}
    />
  );
}
