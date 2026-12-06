import { forwardRef, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes, useId } from "react";

interface FieldProps {
  label: ReactNode;
  error?: string;
  hint?: ReactNode;
}

function describedBy(id: string, error?: string, hint?: ReactNode) {
  return [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;
}

function FieldMeta({ id, error, hint }: { id: string; error?: string; hint?: ReactNode }) {
  return (
    <>
      {hint && (
        <div id={`${id}-hint`} className="ce-field__hint">
          {hint}
        </div>
      )}
      {error && (
        <div id={`${id}-error`} className="ce-field__error" role="alert">
          {error}
        </div>
      )}
    </>
  );
}

export const TextField = forwardRef<HTMLInputElement, FieldProps & InputHTMLAttributes<HTMLInputElement>>(function TextField(
  { label, error, hint, id: idProp, ...rest },
  ref,
) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <div className="ce-field">
      <label htmlFor={id}>{label}</label>
      <input ref={ref} id={id} className="ce-input" aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, error, hint)} {...rest} />
      <FieldMeta id={id} error={error} hint={hint} />
    </div>
  );
});

export const SelectField = forwardRef<HTMLSelectElement, FieldProps & SelectHTMLAttributes<HTMLSelectElement> & { options: readonly { value: string; label: string }[] }>(
  function SelectField({ label, error, hint, options, id: idProp, ...rest }, ref) {
    const auto = useId();
    const id = idProp ?? auto;
    return (
      <div className="ce-field">
        <label htmlFor={id}>{label}</label>
        <select ref={ref} id={id} className="ce-select" aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, error, hint)} {...rest}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <FieldMeta id={id} error={error} hint={hint} />
      </div>
    );
  },
);

export const TextAreaField = forwardRef<HTMLTextAreaElement, FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>>(function TextAreaField(
  { label, error, hint, id: idProp, ...rest },
  ref,
) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <div className="ce-field">
      <label htmlFor={id}>{label}</label>
      <textarea ref={ref} id={id} className="ce-textarea" aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, error, hint)} {...rest} />
      <FieldMeta id={id} error={error} hint={hint} />
    </div>
  );
});

export const CheckboxField = forwardRef<HTMLInputElement, FieldProps & InputHTMLAttributes<HTMLInputElement>>(function CheckboxField(
  { label, error, hint, id: idProp, ...rest },
  ref,
) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <div>
      <div className="ce-checkbox">
        <input ref={ref} type="checkbox" id={id} aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, error, hint)} {...rest} />
        <label htmlFor={id}>{label}</label>
      </div>
      <FieldMeta id={id} error={error} hint={hint} />
    </div>
  );
});
