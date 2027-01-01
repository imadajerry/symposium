import React, { useId } from 'react';
import classNames from 'classnames';

const control =
  'w-full bg-surface border-ui border-line rounded-ctl px-3 text-sm text-ink placeholder:text-ink-subtle ' +
  'outline-none transition focus:shadow-btn disabled:bg-surface-muted';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...rest }, ref) => <input ref={ref} className={classNames(control, 'h-10', className)} {...rest} />,
);
Input.displayName = 'Input';

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...rest }, ref) => <textarea ref={ref} className={classNames(control, 'py-2', className)} {...rest} />,
);
Textarea.displayName = 'Textarea';

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, ...rest }, ref) => <select ref={ref} className={classNames(control, 'h-10', className)} {...rest} />,
);
Select.displayName = 'Select';

interface FieldProps {
  label: string;
  hint?: string;
  children: (id: string) => React.ReactNode;
}

/** Label + control wiring: `<Field label="Email">{(id) => <Input id={id} />}</Field>` */
export const Field: React.FC<FieldProps> = ({ label, hint, children }) => {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-ink mb-1.5">{label}</label>
      {children(id)}
      {hint && <p className="text-xs text-ink-subtle mt-1">{hint}</p>}
    </div>
  );
};
