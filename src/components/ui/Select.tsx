import {
  forwardRef,
  useId,
  type ReactNode,
  type SelectHTMLAttributes,
} from "react";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  hint?: string;
  error?: string;
  hideLabel?: boolean;
  options?: SelectOption[];
  placeholder?: string;
  wrapperClassName?: string;
  children?: ReactNode;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  function Select(
    {
      label,
      hint,
      error,
      hideLabel = false,
      options,
      placeholder,
      id: providedId,
      className = "",
      wrapperClassName = "",
      "aria-describedby": ariaDescribedBy,
      required,
      children,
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

        <select
          ref={ref}
          id={id}
          required={required}
          aria-invalid={error ? "true" : "false"}
          aria-describedby={describedBy}
          className={`h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900 transition-colors duration-150 hover:border-slate-400 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 ${
            error ? "user-invalid-fallback" : ""
          } ${className}`.trim()}
          {...props}
        >
          {placeholder && (
            <option value="" disabled={required}>
              {placeholder}
            </option>
          )}
          {options
            ? options.map((opt) => (
                <option
                  key={opt.value}
                  value={opt.value}
                  disabled={opt.disabled}
                >
                  {opt.label}
                </option>
              ))
            : children}
        </select>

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
