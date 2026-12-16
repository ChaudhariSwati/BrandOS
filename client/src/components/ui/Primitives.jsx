import { useEffect, useRef } from 'react';

export function Button({ variant = 'secondary', size, className = '', type = 'button', children, ...props }) {
  return (
    <button
      type={type}
      className={`btn btn-${variant}${size ? ` btn-${size}` : ''}${className ? ` ${className}` : ''}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Input({ label, error, id, className = '', ...props }) {
  const inputId = id || props.name;
  return (
    <div className="form-group">
      {label && <label className="form-label" htmlFor={inputId}>{label}</label>}
      <input
        id={inputId}
        className={`form-input${error ? ' input-invalid' : ''}${className ? ` ${className}` : ''}`}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${inputId}-error` : undefined}
        {...props}
      />
      {error && <span className="field-error" id={`${inputId}-error`} role="alert">{error}</span>}
    </div>
  );
}

export function Select({ label, error, id, className = '', children, ...props }) {
  const selectId = id || props.name;
  return (
    <div className="form-group">
      {label && <label className="form-label" htmlFor={selectId}>{label}</label>}
      <select
        id={selectId}
        className={`form-input${error ? ' input-invalid' : ''}${className ? ` ${className}` : ''}`}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${selectId}-error` : undefined}
        {...props}
      >
        {children}
      </select>
      {error && <span className="field-error" id={`${selectId}-error`} role="alert">{error}</span>}
    </div>
  );
}

export function Table({ className = '', children, ...props }) {
  return (
    <div className="table-wrap">
      <table className={className} {...props}>{children}</table>
    </div>
  );
}

export function Modal({ title, children, onClose, className = '' }) {
  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const previousFocus = document.activeElement;
    const dialog = dialogRef.current;
    const focusable = () => dialog?.querySelectorAll(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    ) || [];

    focusable()[0]?.focus();

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onCloseRef.current();
        return;
      }

      if (event.key === 'Tab') {
        const items = Array.from(focusable());
        if (!items.length) {
          event.preventDefault();
          return;
        }
        if (event.shiftKey && document.activeElement === items[0]) {
          event.preventDefault();
          items[items.length - 1].focus();
        } else if (!event.shiftKey && document.activeElement === items[items.length - 1]) {
          event.preventDefault();
          items[0].focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previousFocus?.focus?.();
    };
  }, []);

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section ref={dialogRef} className={`modal-panel${className ? ` ${className}` : ''}`} role="dialog" aria-modal="true" aria-labelledby="modal-title" tabIndex={-1}>
        <div className="modal-header">
          <h2 id="modal-title">{title}</h2>
          <Button className="btn-icon" aria-label="Close dialog" onClick={onClose}>×</Button>
        </div>
        {children}
      </section>
    </div>
  );
}

export function Badge({ children, tone = 'neutral', className = '' }) {
  return <span className={`badge badge-${tone}${className ? ` ${className}` : ''}`}>{children}</span>;
}

export function Skeleton({ className = '', width, height, circle = false }) {
  return (
    <span
      className={`skeleton${circle ? ' skeleton-circle' : ''}${className ? ` ${className}` : ''}`}
      style={{ width, height }}
      aria-hidden="true"
    />
  );
}

export function EmptyState({ title, description, action, className = '' }) {
  return (
    <div className={`empty-state${className ? ` ${className}` : ''}`}>
      <div className="empty-state-mark" aria-hidden="true">✳</div>
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}

export function Tabs({ tabs, value, onChange, label = 'Options' }) {
  const handleKeyDown = (event, index) => {
    let nextIndex = index;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabs.length - 1;
    else return;

    event.preventDefault();
    onChange(tabs[nextIndex].value);
    event.currentTarget.parentElement?.querySelectorAll('.tab')[nextIndex]?.focus();
  };

  return (
    <div className="tabs" role="group" aria-label={label}>
      {tabs.map((tab, index) => (
        <button
          key={tab.value}
          type="button"
          aria-pressed={value === tab.value}
          className={`tab${value === tab.value ? ' active' : ''}`}
          onClick={() => onChange(tab.value)}
          onKeyDown={(event) => handleKeyDown(event, index)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
