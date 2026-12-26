import { forwardRef, useId, type TextareaHTMLAttributes } from "react";

export interface TextareaProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  hint?: string;
  error?: string;
  hideLabel?: boolean;
  wrapperClassName?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  function Textarea(
    {
      label,
      hint,
      error,
      hideLabel = false,
      id: providedId,
      className = "",
      wrapperClassName = "",
      "aria-describedby": ariaDescribedBy,
      required,
      rows = 3,
      ...props
    },
    ref,
  ) {
    const generatedId = useId();
    const id = providedId ?? generatedId;
    const hintId = hint ? `${id}-hint` : undefined;
    const errorId = error ? `${id}-error` : undefined;

    const describedByParts = [
      ariaDescribedBy,
      hintId,
      error ? errorId : undefined,
    ].filter(Boolean);
    const describedBy =
      describedByParts.length > 0 ? describedByParts.join(" ") : undefined;

    return (
      <div className={`flex flex-col gap-1 ${wrapperClassName}`.trim()}>
        <label
          htmlFor={id}
          className={
            hideLabel
              ? "visually-hidden"
              : "text-xs font-medium text-slate-800 tracking-tight"
          }
        >
          {label}
          {required && (
            <span className="ml-0.5 text-red-700" aria-hidden="true">
              *
            </span>
          )}
        </label>

        {hint && (
          <p id={hintId} className="text-xs text-slate-500">
            {hint}
          </p>
        )}

        <textarea
          ref={ref}
          id={id}
          rows={rows}
          required={required}
          aria-invalid={error ? "true" : "false"}
          aria-describedby={describedBy}
          className={`w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors duration-150 hover:border-slate-400 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 ${
            error ? "user-invalid-fallback" : ""
          } ${className}`.trim()}
          {...props}
        />

        {error && (
          <p
            id={errorId}
            role="alert"
            className="text-xs font-medium text-red-700"
          >
            {error}
          </p>
        )}
      </div>
    );
  },
);
