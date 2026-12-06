import { useState } from 'react';
import { ClipboardList, Eye, Package, Pencil, Plus, ReceiptText, Trash2, Users } from 'lucide-react';
import { Empty, ErrorMessage, formatDate, matches, Modal, money, numberCode, ProductMark, rounded, SearchField } from './ui.jsx';

export function RecordsPage({ type, collection, clients, isAdmin, onEdit, onRemove, onView, onNew }) {
  const [search, setSearch] = useState('');
  const isProduct = type === 'productos';
  const isInvoice = type === 'facturas';
  const Icons = { productos: Package, clientes: Users, facturas: ReceiptText };
  const names = new Map(clients.map((client) => [client.codigo, client.nombre]));
  const displayed = collection.records.filter((item) => isInvoice
    ? matches(search, item.codigo, names.get(item.cod_cliente), item.cod_cliente)
    : matches(search, item.codigo, item.nombre, item.correo, item.descripcion, item.telefono));
  displayed.sort((a, b) => isInvoice ? new Date(b.fecha) - new Date(a.fecha) : a.nombre.localeCompare(b.nombre, 'es'));
  const title = { productos: 'Productos', clientes: 'Clientes', facturas: 'Facturas' }[type];
  const description = {
    productos: 'Consulta existencias y mantén al día el catálogo de la tienda.',
    clientes: 'Registra los datos de tus clientes y actualiza su información de contacto.',
    facturas: 'Consulta el historial de ventas y el detalle de cada factura.',
  }[type];
  const add = { productos: 'Nuevo producto', clientes: 'Nuevo cliente', facturas: 'Nueva venta' }[type];

  return (
    <>
      <div className="page-heading">
        <div><h1>{title}</h1><p>{description}</p></div>
        {!isAdmin && <button className="button primary" onClick={onNew}><Plus size={19} />{add}</button>}
      </div>
      <section className="panel records-panel" aria-label={title}>
        <div className="panel-heading records-heading">
          <div><h2>{isInvoice ? 'Historial de ventas' : `Listado de ${type}`}</h2><p>{collection.records.length} {collection.records.length === 1 ? 'registro' : 'registros'}</p></div>
          <SearchField label={`Buscar ${type}`} placeholder={`Buscar ${type}…`} value={search} onChange={setSearch} />
        </div>
        <ErrorMessage>{collection.error}</ErrorMessage>
        {collection.status === 'loading' && !collection.records.length ? (
          <div className="loading-line" role="status">Cargando {type}…</div>
        ) : displayed.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th scope="col">{isInvoice ? 'Factura' : isProduct ? 'Producto' : 'Cliente'}</th>
                  {isInvoice ? <><th scope="col">Fecha</th><th scope="col">Cliente</th><th scope="col" className="align-right">Total</th></>
                    : isProduct ? <><th scope="col">Código</th><th scope="col">Existencias</th><th scope="col" className="align-right">Precio</th></>
                    : <><th scope="col">Código</th><th scope="col">Correo</th><th scope="col">Teléfono</th></>}
                  <th scope="col" className="align-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {displayed.map((item) => (
                  <tr key={item.codigo}>
                    <th scope="row">
                      {isInvoice ? <span className="code">{item.codigo}</span> : (
                        <div className="record-name">
                          {isProduct ? <ProductMark product={item} /> : <span className="product-mark green"><Users size={20} /></span>}
                          <div><strong>{item.nombre}</strong>{(isProduct ? item.descripcion : item.direccion) && <small>{isProduct ? item.descripcion : item.direccion}</small>}</div>
                        </div>
                      )}
                    </th>
                    {isInvoice ? <><td>{formatDate(item.fecha)}</td><td>{names.get(item.cod_cliente) ?? `Cliente ${numberCode(item.cod_cliente)}`}</td><td className="align-right amount">{money(item.total_a_pagar)}</td></>
                      : isProduct ? <><td className="code">{numberCode(item.codigo)}</td><td><span className={`stock ${item.stock ? 'in-stock' : 'out-of-stock'}`}>{item.stock ? `${item.stock} en stock` : 'Sin stock'}</span></td><td className="align-right amount">{money(item.precio)}</td></>
                      : <><td className="code">{numberCode(item.codigo)}</td><td>{item.correo || '—'}</td><td>{item.telefono || '—'}</td></>}
                    <td>
                      <div className="row-actions">
                        {isInvoice && <button className="button secondary compact" onClick={() => onView(item.codigo)}><Eye size={17} />Ver detalle</button>}
                        {!isAdmin && <button className="icon-button" aria-label={`Editar ${item.nombre ?? item.codigo}`} onClick={() => onEdit(item)}><Pencil size={17} /></button>}
                        {isAdmin && <button className="icon-button danger-icon" aria-label={`Eliminar ${item.nombre ?? item.codigo}`} onClick={() => onRemove(item)}><Trash2 size={17} /></button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : collection.status !== 'error' && (
          <Empty icon={Icons[type]} title={search.trim() ? 'Sin resultados' : `Todavía no hay ${type}`}>
            {search.trim() ? 'Prueba con otro nombre o código.' : 'Los registros aparecerán aquí cuando los guardes.'}
          </Empty>
        )}
      </section>
    </>
  );
}

const namePattern = /^\p{L}[\p{L}\p{M}]*(?:[ '\u2019-]\p{L}[\p{L}\p{M}]*)*$/u;

function clientFields(form, record) {
  const nombre = form.get('nombre').trim();
  if (!namePattern.test(nombre) || nombre.length < 2) {
    throw new Error('Escribe un nombre de al menos dos letras. Puedes usar espacios, guiones y apóstrofos.');
  }
  const data = { nombre };
  for (const [field, label] of [['correo', 'correo'], ['telefono', 'teléfono'], ['direccion', 'dirección']]) {
    const value = form.get(field).trim();
    if (value) data[field] = value;
    else if (record?.[field]) throw new Error(`Conserva el campo de ${label} o escribe un valor nuevo.`);
  }
  return data;
}

function productFields(form) {
  const nombre = form.get('nombre').trim();
  const descripcion = form.get('descripcion').trim();
  const precio = Number(form.get('precio'));
  const stock = Number(form.get('stock'));
  if (!nombre || !descripcion) throw new Error('Completa el nombre y la descripción del producto.');
  if (!Number.isFinite(precio) || precio < 0) throw new Error('El precio debe ser mayor o igual a cero.');
  if (!Number.isSafeInteger(stock) || stock < 0) throw new Error('Las existencias deben ser un número entero mayor o igual a cero.');
  return { nombre, descripcion, precio: rounded(precio), stock };
}

export function RecordForm({ type, record, onSave, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isProduct = type === 'productos';
  const noun = isProduct ? 'producto' : 'cliente';

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    try {
      const form = new FormData(event.currentTarget);
      const data = isProduct ? productFields(form) : clientFields(form, record);
      setBusy(true);
      await onSave(data);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={record ? `Editar ${noun}` : `Nuevo ${noun}`} onClose={onClose} busy={busy}>
      <form className="record-form" onSubmit={handleSubmit}>
        <fieldset disabled={busy}>
          <label>Nombre<input name="nombre" defaultValue={record?.nombre ?? ''} maxLength={80} required autoFocus /></label>
          {isProduct ? <>
            <label>Descripción<textarea name="descripcion" defaultValue={record?.descripcion ?? ''} maxLength={100} rows={3} required /></label>
            <div className="form-grid">
              <label>Precio unitario (USD)<input name="precio" type="number" min="0" step="0.01" defaultValue={record?.precio ?? ''} required /></label>
              <label>Existencias<input name="stock" type="number" min="0" step="1" defaultValue={record?.stock ?? ''} required /></label>
            </div>
          </> : <>
            <label>Correo electrónico <small>Opcional</small><input name="correo" type="email" maxLength={254} defaultValue={record?.correo ?? ''} /></label>
            <label>Teléfono <small>Opcional</small><input name="telefono" type="tel" inputMode="numeric" pattern="[0-9]{10}" title="Escribe diez dígitos" defaultValue={record?.telefono ?? ''} /></label>
            <label>Dirección <small>Opcional</small><input name="direccion" minLength={3} maxLength={150} defaultValue={record?.direccion ?? ''} /></label>
          </>}
        </fieldset>
        <ErrorMessage>{error}</ErrorMessage>
        <div className="dialog-actions">
          <button type="button" className="button secondary" onClick={onClose} disabled={busy}>Cancelar</button>
          <button type="submit" className="button primary" disabled={busy}>{busy ? 'Guardando…' : 'Guardar cambios'}</button>
        </div>
      </form>
    </Modal>
  );
}

export function ConfirmRemoval({ record, onRemove, onClose, children }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function remove() {
    setBusy(true);
    setError('');
    try {
      await onRemove();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title="Eliminar registro" onClose={onClose} busy={busy}>
      <p className="dialog-copy">¿Quieres eliminar <strong>{record.nombre ?? record.codigo}</strong>? {children}</p>
      <ErrorMessage>{error}</ErrorMessage>
      <div className="dialog-actions">
        <button className="button secondary" autoFocus onClick={onClose} disabled={busy}>Cancelar</button>
        <button className="button danger" onClick={remove} disabled={busy}>{busy ? 'Eliminando…' : 'Eliminar'}</button>
      </div>
    </Modal>
  );
}

export function InvoiceDetail({ invoice, error, clients, products, onClose }) {
  const clientName = clients.find((client) => client.codigo === invoice?.cod_cliente)?.nombre;
  const names = new Map(products.map((product) => [product.codigo, product.nombre]));
  return (
    <Modal title="Detalle de factura" onClose={onClose}>
      {error ? <ErrorMessage>{error}</ErrorMessage> : !invoice ? <p className="loading-line" role="status">Cargando factura…</p> : (
        <>
          <div className="invoice-heading">
            <span className="product-mark green"><ClipboardList size={23} /></span>
            <div><strong className="code">{invoice.codigo}</strong><p>{formatDate(invoice.fecha)}</p></div>
          </div>
          <p className="invoice-client">Cliente <strong>{clientName ?? numberCode(invoice.cod_cliente)}</strong></p>
          {invoice.detalles?.length ? (
            <div className="table-scroll">
              <table className="invoice-table">
                <thead><tr><th scope="col">Producto</th><th scope="col" className="align-right">Cantidad</th><th scope="col" className="align-right">Subtotal</th></tr></thead>
                <tbody>{invoice.detalles.map((line) => (
                  <tr key={line.codigo}><th scope="row">{names.get(line.cod_producto) ?? `Producto ${numberCode(line.cod_producto)}`}</th><td className="align-right">{line.cantidad}</td><td className="align-right">{money(line.subtotal)}</td></tr>
                ))}</tbody>
              </table>
            </div>
          ) : <p className="muted">Esta factura no tiene productos registrados.</p>}
          <dl className="totals invoice-totals">
            <div><dt>Subtotal</dt><dd>{money(invoice.total)}</dd></div>
            <div><dt>IVA</dt><dd>{money(invoice.iva)}</dd></div>
            {invoice.descuento > 0 && <div><dt>Descuento</dt><dd>−{money(invoice.descuento)}</dd></div>}
            <div className="total-row"><dt>Total</dt><dd>{money(invoice.total_a_pagar)}</dd></div>
          </dl>
        </>
      )}
      <div className="dialog-actions"><button className="button secondary" onClick={onClose}>Cerrar</button></div>
    </Modal>
  );
}
