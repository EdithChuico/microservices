import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { ErrorMessage, Modal, numberCode, SelectField } from './ui.jsx';

export function InvoiceForm({ invoice, loadError, clients, products, onSave, onClose }) {
  if (invoice) return <InvoiceEditor invoice={invoice} clients={clients} products={products} onSave={onSave} onClose={onClose} />;
  return <Modal title="Editar factura" onClose={onClose}>
    {loadError ? <ErrorMessage>{loadError}</ErrorMessage> : <p className="loading-line" role="status">Cargando factura…</p>}
  </Modal>;
}

function lineFields(line) {
  return { codigo: line.codigo, cod_producto: line.cod_producto, cantidad: Number(line.cantidad) };
}

function InvoiceEditor({ invoice, clients, products, onSave, onClose }) {
  const original = (invoice.detalles ?? []).map(lineFields);
  const [lines, setLines] = useState(original);
  const [productCode, setProductCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const productMap = new Map(products.map((product) => [product.codigo, product]));
  const available = products.filter((product) => product.stock > 0 && !lines.some((line) => line.cod_producto === product.codigo));

  function add() {
    if (!productCode || lines.length >= 100) return;
    const codigo = Math.max(0, ...lines.map((line) => line.codigo)) + 1;
    setLines([...lines, { codigo, cod_producto: Number(productCode), cantidad: 1 }]);
    setProductCode('');
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    const fields = new FormData(event.currentTarget);
    const customer = Number(fields.get('cod_cliente'));
    const discount = Number(fields.get('descuento'));
    const data = {};
    if (customer !== invoice.cod_cliente) data.cod_cliente = customer;
    if (discount !== (invoice.descuento ?? 0)) data.descuento = discount;
    const nextLines = lines.map(lineFields);
    if (JSON.stringify(nextLines) !== JSON.stringify(original)) {
      if (!nextLines.length || nextLines.some((line) => !Number.isInteger(line.cantidad) || line.cantidad < 1)) {
        setError('Incluye al menos un producto con una cantidad entera positiva.');
        return;
      }
      data.detalles = nextLines;
    }
    if (!Object.keys(data).length) {
      setError('Modifica al menos un dato de la factura.');
      return;
    }
    setBusy(true);
    try {
      await onSave(data);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Editar factura" onClose={onClose} busy={busy}>
      <form className="record-form" onSubmit={submit}>
        <p className="invoice-code code">{invoice.codigo}</p>
        <fieldset disabled={busy}>
          <label>Cliente<SelectField name="cod_cliente" defaultValue={invoice.cod_cliente} required>
            {!clients.some((client) => client.codigo === invoice.cod_cliente) && <option value={invoice.cod_cliente}>Cliente {numberCode(invoice.cod_cliente)}</option>}
            {clients.map((client) => <option value={client.codigo} key={client.codigo}>{client.nombre}</option>)}
          </SelectField></label>
          <label>Descuento (USD)<input name="descuento" type="number" step="0.01" min="0" defaultValue={invoice.descuento ?? 0} required /></label>
          <div className="edit-lines">
            {lines.map((line) => {
              const name = productMap.get(line.cod_producto)?.nombre ?? `Producto ${numberCode(line.cod_producto)}`;
              return <div className="edit-line" key={line.codigo}>
                <span>{name}</span>
                <input aria-label={`Cantidad de ${name}`} type="number" min="1" max="2147483647" step="1" value={line.cantidad} required
                  onChange={(event) => setLines(lines.map((item) => item.codigo === line.codigo ? { ...item, cantidad: event.target.value } : item))} />
                <button type="button" className="icon-button danger-icon" aria-label={`Quitar ${name}`} onClick={() => setLines(lines.filter((item) => item.codigo !== line.codigo))}><Trash2 size={17} /></button>
              </div>;
            })}
          </div>
          {!!available.length && <div className="edit-line-add">
            <SelectField aria-label="Producto para agregar" value={productCode} onChange={(event) => setProductCode(event.target.value)}>
              <option value="">Selecciona un producto</option>
              {available.map((product) => <option value={product.codigo} key={product.codigo}>{product.nombre}</option>)}
            </SelectField>
            <button type="button" className="button secondary" onClick={add} disabled={!productCode || lines.length >= 100}><Plus size={17} />Agregar</button>
          </div>}
        </fieldset>
        <ErrorMessage>{error}</ErrorMessage>
        <div className="dialog-actions">
          <button type="button" className="button secondary" onClick={onClose} disabled={busy}>Cancelar</button>
          <button type="submit" className="button primary" disabled={busy}>{busy ? 'Guardando…' : 'Guardar factura'}</button>
        </div>
      </form>
    </Modal>
  );
}
