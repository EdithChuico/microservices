import { useRef, useState } from 'react';
import { Grid2X2, Minus, Package, Plus, ReceiptText, ShoppingBasket, Trash2, UserRoundPlus } from 'lucide-react';
import { api } from './api.js';
import { Empty, ErrorMessage, matches, money, numberCode, ProductMark, rounded, SearchField, SelectField } from './ui.jsx';

const filters = [
  ['todos', 'Todos'],
  ['disponibles', 'Disponibles'],
  ['agotados', 'Sin stock'],
];

export default function Checkout({ products, clients, clientCode, setClientCode, onNewClient, onNewProduct, onInvoiced }) {
  const [quantities, setQuantities] = useState({});
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('todos');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const attempt = useRef(null);
  const productMap = new Map(products.records.map((product) => [product.codigo, product]));
  const selectedClient = clients.records.find((client) => String(client.codigo) === clientCode);
  const lines = Object.entries(quantities).map(([code, quantity]) => ({
    code: Number(code),
    product: productMap.get(Number(code)),
    quantity,
  }));
  const cartInvalid = lines.some(({ product, quantity }) => !product || product.stock < quantity);
  const units = lines.reduce((sum, { quantity }) => sum + quantity, 0);
  const subtotal = rounded(lines.reduce((sum, { product, quantity }) => sum + rounded((product?.precio ?? 0) * quantity), 0));
  const iva = rounded(subtotal * 0.15);
  const visibleProducts = products.records.filter((product) => matches(query, product.nombre, product.descripcion, product.codigo)
    && (filter === 'todos' || (filter === 'disponibles' ? product.stock > 0 : product.stock === 0)));

  function changeQuantity(code, difference) {
    setError('');
    setQuantities((previous) => {
      const current = previous[code] ?? 0;
      const available = productMap.get(code)?.stock ?? 0;
      if (difference > 0 && current >= available) return previous;
      const next = { ...previous };
      if (current + difference > 0) next[code] = current + difference;
      else delete next[code];
      return next;
    });
  }

  async function issue(event) {
    event.preventDefault();
    if (busy || !selectedClient || !lines.length || cartInvalid) return;
    setBusy(true);
    setError('');
    const details = lines.map(({ code, quantity }, index) => ({
      codigo: index + 1,
      cod_producto: code,
      cantidad: quantity,
    }));
    const signature = JSON.stringify([selectedClient.codigo, details]);
    if (attempt.current?.signature !== signature) {
      attempt.current = {
        signature,
        payload: {
          codigo: `MV-${Date.now().toString(36).toUpperCase()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
          fecha: new Date().toISOString(),
          cod_cliente: selectedClient.codigo,
          detalles: details,
        },
      };
    }
    const { payload } = attempt.current;
    try {
      const invoice = await api.facturas.create(payload).catch(async (failure) => {
        if (failure.status !== 409 && failure.status !== 0 && failure.status < 500) throw failure;
        return api.facturas.get(payload.codigo).catch(() => { throw failure; });
      });
      setQuantities({});
      setClientCode('');
      attempt.current = null;
      onInvoiced(invoice);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section className="checkout-hero" aria-labelledby="checkout-title">
        <div className="hero-content">
          <span className="hero-label"><ShoppingBasket size={17} aria-hidden="true" />Punto de venta</span>
          <h1 id="checkout-title">Caja de supermercado</h1>
          <p>Agrega productos del catálogo, elige un cliente y emite su factura.</p>
        </div>
      </section>
      <div className="checkout-grid">
        <section className="panel catalog" aria-labelledby="catalog-title">
          <div className="panel-heading">
            <span className="section-icon"><Grid2X2 size={20} aria-hidden="true" /></span>
            <div><h2 id="catalog-title">Catálogo de productos</h2><p>{products.status === 'loading' ? 'Cargando inventario…' : `${products.records.length} ${products.records.length === 1 ? 'producto en el inventario' : 'productos en el inventario'}`}</p></div>
          </div>
          <SearchField label="Buscar en el catálogo" placeholder="Buscar por nombre o código…" value={query} onChange={setQuery} />
          <div className="filter-row" role="group" aria-label="Disponibilidad">
            {filters.map(([id, label]) => <button className="filter" key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>)}
          </div>
          <ErrorMessage>{products.error}</ErrorMessage>
          {visibleProducts.length ? <div className="catalog-list">
            {visibleProducts.map((product) => {
              const soldOut = product.stock < 1;
              const atLimit = (quantities[product.codigo] ?? 0) >= product.stock;
              return (
                <article className="catalog-product" key={product.codigo}>
                  <div className="product-heading"><ProductMark product={product} /><span className={`stock ${soldOut ? 'out-of-stock' : 'in-stock'}`}>{soldOut ? 'Sin stock' : `${product.stock} en stock`}</span></div>
                  <div className="product-info"><h3>{product.nombre}</h3><p>{product.descripcion || numberCode(product.codigo)}</p></div>
                  <div className="product-footer">
                    <strong>{money(product.precio)}</strong>
                    <button className="add-button" type="button" disabled={soldOut || atLimit || busy} aria-label={`Agregar ${product.nombre}`} onClick={() => changeQuantity(product.codigo, 1)}><Plus size={21} /></button>
                  </div>
                </article>
              );
            })}
          </div> : products.status === 'ready' && (products.records.length ? (
            <Empty icon={Package} title="Sin productos para esta búsqueda">Prueba con otro texto o cambia el filtro.</Empty>
          ) : (
            <Empty icon={Package} title="El catálogo está vacío" action={<button className="button secondary compact" onClick={onNewProduct}><Plus size={17} />Nuevo producto</button>}>Agrega un producto para empezar a vender.</Empty>
          ))}
        </section>

        <form className="panel sale" onSubmit={issue} aria-labelledby="sale-title">
          <div className="panel-heading">
            <span className="section-icon"><ShoppingBasket size={21} aria-hidden="true" /></span>
            <div><h2 id="sale-title">Venta actual</h2><p>{units} {units === 1 ? 'unidad en la venta' : 'unidades en la venta'}</p></div>
          </div>
          <div className="client-picker">
            <label htmlFor="sale-client">Cliente</label>
            <div>
              <SelectField id="sale-client" value={selectedClient ? clientCode : ''} onChange={(event) => { setClientCode(event.target.value); setError(''); }} disabled={busy} required>
                <option value="">{clients.status === 'loading' ? 'Cargando clientes…' : 'Selecciona un cliente'}</option>
                {clients.records.map((client) => <option key={client.codigo} value={client.codigo}>{client.nombre} ({numberCode(client.codigo)})</option>)}
              </SelectField>
              <button type="button" className="icon-button framed" aria-label="Registrar cliente" disabled={busy} onClick={onNewClient}><UserRoundPlus size={19} /></button>
            </div>
          </div>
          <ErrorMessage>{clients.error}</ErrorMessage>
          {lines.length ? (
            <ul className="cart-lines">
              {lines.map(({ code, product, quantity }) => (
                <li key={code}>
                  <div className="cart-name"><strong>{product?.nombre ?? `Producto ${numberCode(code)}`}</strong><span>{product ? money(product.precio) : 'Producto no disponible'}</span></div>
                  <div className="quantity" aria-label={`Cantidad de ${product?.nombre ?? code}`}>
                    <button type="button" disabled={busy} onClick={() => changeQuantity(code, -1)} aria-label={`Restar una unidad de ${product?.nombre ?? code}`}><Minus size={14} /></button>
                    <span>{quantity}</span>
                    <button type="button" disabled={busy || quantity >= (product?.stock ?? 0)} onClick={() => changeQuantity(code, 1)} aria-label={`Sumar una unidad de ${product?.nombre ?? code}`}><Plus size={14} /></button>
                  </div>
                  <strong className="amount">{money(rounded((product?.precio ?? 0) * quantity))}</strong>
                  <button type="button" className="icon-button danger-icon" disabled={busy} aria-label={`Quitar ${product?.nombre ?? code}`} onClick={() => changeQuantity(code, -quantity)}><Trash2 size={16} /></button>
                </li>
              ))}
            </ul>
          ) : <Empty icon={ShoppingBasket} title="La venta está vacía">Agrega productos del catálogo para comenzar.</Empty>}
          <ErrorMessage>{cartInvalid ? 'Ajusta las cantidades a las existencias disponibles.' : error}</ErrorMessage>
          <dl className="totals">
            <div><dt>Subtotal</dt><dd>{money(subtotal)}</dd></div>
            <div><dt>IVA (15 %)</dt><dd>{money(iva)}</dd></div>
            <div className="total-row"><dt>Total a pagar</dt><dd>{money(rounded(subtotal + iva))}</dd></div>
          </dl>
          <button type="submit" className="button primary issue-button" disabled={busy || !lines.length || !selectedClient || cartInvalid || products.status !== 'ready' || clients.status !== 'ready'}>
            <ReceiptText size={20} />{busy ? 'Emitiendo factura…' : 'Emitir factura'}
          </button>
        </form>
      </div>
    </>
  );
}
