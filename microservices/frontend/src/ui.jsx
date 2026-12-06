import { useEffect, useRef } from 'react';
import { Apple, Beef, ChevronDown, CircleAlert, Croissant, Leaf, Milk, Package, Search, X } from 'lucide-react';

const currency = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' });
const dateTime = new Intl.DateTimeFormat('es-EC', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'America/Guayaquil',
});

export const money = (value) => currency.format(value ?? 0);
export const rounded = (value) => Math.round(value * 100) / 100;
export const numberCode = (number) => `#${String(number).padStart(4, '0')}`;
export const formatDate = (value) => dateTime.format(new Date(value));
export const normalized = (value) => String(value ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export const matches = (query, ...values) => values.some((value) => normalized(value).includes(normalized(query.trim())));

export function ProductMark({ product }) {
  const name = normalized(product.nombre);
  const [Icon, tone] = /manzana|naranja|pera|mango|banana|platano|fruta|uva/.test(name) ? [Apple, 'peach']
    : /leche|yogur|queso|crema|mantequilla/.test(name) ? [Milk, 'blue']
    : /pan|harina|galleta|avena|cereal/.test(name) ? [Croissant, 'yellow']
    : /tomate|lechuga|aguacate|verdura|zanahoria|papa/.test(name) ? [Leaf, 'green']
    : /carne|pollo|cerdo/.test(name) ? [Beef, 'peach'] : [Package, 'green'];
  return <span className={`product-mark ${tone}`}><Icon aria-hidden="true" size={21} /></span>;
}

export function SearchField({ label, placeholder, value, onChange }) {
  return (
    <label className="search-field">
      <Search size={18} aria-hidden="true" />
      <input type="search" aria-label={label} placeholder={placeholder} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

export function SelectField({ children, ...props }) {
  return <span className="select-field"><select {...props}>{children}</select><ChevronDown size={17} aria-hidden="true" /></span>;
}

export function Empty({ icon: Icon, title, children, action }) {
  return (
    <div className="empty">
      <span className="empty-icon"><Icon size={23} aria-hidden="true" /></span>
      <strong>{title}</strong>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function ErrorMessage({ children }) {
  if (!children) return null;
  return <div className="error-message" role="alert"><CircleAlert size={18} aria-hidden="true" />{children}</div>;
}

export function Modal({ title, onClose, busy = false, children }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog ref={dialog} className="dialog" aria-labelledby="modal-title" onCancel={(event) => {
      event.preventDefault();
      if (!busy) onClose();
    }}>
      <div className="dialog-heading">
        <h2 id="modal-title">{title}</h2>
        <button className="icon-button" type="button" aria-label="Cerrar" onClick={onClose} disabled={busy}><X size={21} /></button>
      </div>
      {children}
    </dialog>
  );
}
