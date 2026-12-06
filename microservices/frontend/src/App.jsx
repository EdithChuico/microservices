import { useEffect, useState } from 'react';
import { CheckCircle2, ChevronRight, CircleAlert, Leaf, LogOut, Package, ReceiptText, RefreshCw, ShieldCheck, ShoppingBasket, Users, X } from 'lucide-react';
import { api, setBearerToken } from './api.js';
import Cashiers from './Cashiers.jsx';
import Checkout from './Checkout.jsx';
import { InvoiceForm } from './InvoiceForm.jsx';
import { Login } from './Login.jsx';
import { ConfirmRemoval, InvoiceDetail, RecordForm, RecordsPage } from './Records.jsx';
import { useRecords } from './useRecords.js';

const navigation = [
  { id: 'caja', label: 'Punto de venta', Icon: ShoppingBasket },
  { id: 'productos', label: 'Productos', Icon: Package },
  { id: 'clientes', label: 'Clientes', Icon: Users },
  { id: 'facturas', label: 'Facturas', Icon: ReceiptText },
  { id: 'usuarios', label: 'Cajeros', Icon: ShieldCheck },
];

function readPage(menu, fallback) {
  return menu.find(({ id }) => `#${id}` === window.location.hash)?.id ?? fallback;
}

export default function App() {
  const [session, setSession] = useState(null);
  const [message, setMessage] = useState('');
  const [ending, setEnding] = useState(false);

  function endSession(reason) {
    setBearerToken();
    setSession(null);
    setMessage(reason);
  }

  useEffect(() => {
    if (!session) return;
    const expire = () => endSession('La sesión terminó. Vuelve a ingresar.');
    window.addEventListener('mercado-session-expired', expire);
    const timer = window.setTimeout(expire, session.expiresIn * 1000);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('mercado-session-expired', expire);
    };
  }, [session]);

  async function logout() {
    setEnding(true);
    try {
      await api.auth.logout();
      endSession('Sesión cerrada.');
    } catch {
      endSession('La sesión local se cerró.');
    } finally {
      setEnding(false);
    }
  }

  if (!session) {
    return <Login message={message} onLogin={(nextSession) => {
      setBearerToken(nextSession.token);
      setSession(nextSession);
      setMessage('');
    }} />;
  }

  return <Workspace user={session.usuario} onLogout={logout} ending={ending} />;
}

const adminMenu = navigation.filter(({ id }) => id !== 'caja');
const cashierMenu = navigation.filter(({ id }) => id !== 'usuarios');

function Workspace({ user, onLogout, ending }) {
  const isAdmin = user.role === 'ADMINISTRADOR';
  const menu = isAdmin ? adminMenu : cashierMenu;
  const fallback = isAdmin ? 'usuarios' : 'caja';
  const [page, setPage] = useState(() => readPage(menu, fallback));
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState('');
  const [clientCode, setClientCode] = useState('');
  const products = useRecords(api.productos);
  const clients = useRecords(api.clientes);
  const invoices = useRecords(api.facturas);
  const collections = { productos: products, clientes: clients, facturas: invoices };
  const connection = [products.status, clients.status, invoices.status];
  const loading = connection.includes('loading');
  const failures = connection.filter((status) => status === 'error').length;

  useEffect(() => {
    const handleNavigation = () => setPage(readPage(menu, fallback));
    window.addEventListener('hashchange', handleNavigation);
    return () => window.removeEventListener('hashchange', handleNavigation);
  }, [menu, fallback]);

  function navigate(id) {
    setPage(id);
    window.location.hash = id;
  }

  function openForm(type, record, selectInSale = false) {
    setDialog({ action: 'form', type, record, selectInSale });
  }

  async function saveRecord(data) {
    const { type, record, selectInSale } = dialog;
    const saved = record ? await api[type].update(record.codigo, data) : await api[type].create(data);
    collections[type].save(saved);
    if (selectInSale) setClientCode(String(saved.codigo));
    setDialog(null);
    setNotice(record ? 'Cambios guardados.' : type === 'productos' ? 'Producto registrado.' : 'Cliente registrado.');
  }

  async function removeRecord() {
    const { type, record } = dialog;
    await api[type].remove(record.codigo);
    collections[type].remove(record.codigo);
    if (type === 'clientes' && String(record.codigo) === clientCode) setClientCode('');
    setDialog(null);
    setNotice(type === 'facturas' ? 'Factura eliminada.' : 'Registro eliminado.');
  }

  async function editInvoice(code) {
    const selection = { action: 'editInvoice', code };
    setDialog(selection);
    try {
      const invoice = await api.facturas.get(code);
      setDialog((current) => current === selection ? { ...selection, invoice } : current);
    } catch (failure) {
      setDialog((current) => current === selection ? { ...selection, error: failure.message } : current);
    }
  }

  async function saveInvoice(data) {
    const invoice = await api.facturas.update(dialog.code, data);
    invoices.save(invoice);
    setDialog({ action: 'invoice', invoice });
    setNotice(`Factura ${invoice.codigo} actualizada.`);
  }

  async function viewInvoice(code) {
    const selection = { action: 'invoice', code };
    setDialog(selection);
    try {
      const invoice = await api.facturas.get(code);
      setDialog((current) => current === selection ? { ...selection, invoice } : current);
    } catch (failure) {
      setDialog((current) => current === selection ? { ...selection, error: failure.message } : current);
    }
  }

  function invoiceSaved(invoice) {
    invoices.save(invoice);
    setDialog({ action: 'invoice', invoice });
    setNotice(`Factura ${invoice.codigo} emitida.`);
  }

  function reload() {
    void products.reload();
    void clients.reload();
    void invoices.reload();
  }

  const currentTitle = menu.find((item) => item.id === page).label;
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a href={`#${fallback}`} className="brand" aria-label="Mercado Verde, inicio">
          <span className="brand-mark"><Leaf size={25} aria-hidden="true" /></span>
          <span>Mercado Verde<small>Supermercado</small></span>
        </a>
        <nav aria-label="Operaciones de la tienda">
          {menu.map(({ id, label, Icon }) => (
            <a key={id} href={`#${id}`} aria-current={page === id ? 'page' : undefined}>
              <Icon size={21} strokeWidth={1.8} aria-hidden="true" /><span>{label}</span>
            </a>
          ))}
        </nav>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumbs"><span>Operaciones</span><ChevronRight size={16} aria-hidden="true" /><strong>{currentTitle}</strong></div>
          <div className="header-actions">
            <span className={`connection ${failures ? 'connection-error' : ''}`} role="status"><i aria-hidden="true" />{loading ? 'Conectando…' : failures === 3 ? 'Sin conexión' : failures ? 'Conexión parcial' : 'API conectada'}</span>
            <button type="button" className="icon-button framed" aria-label="Actualizar datos" onClick={reload} disabled={loading}><RefreshCw size={18} /></button>
            <span className="role-label" title={user.nombre}>{isAdmin ? 'Administrador' : 'Cajero'}</span>
            <button type="button" className="icon-button framed" aria-label="Cerrar sesión" title="Cerrar sesión" onClick={onLogout} disabled={ending}><LogOut size={18} /></button>
          </div>
        </header>
        <main className="content">
          {failures > 0 && <div className="service-alert" role="alert"><CircleAlert size={20} /><span>{failures === 3 ? 'No se pudieron cargar los datos del Gateway. Comprueba que Docker esté en ejecución.' : 'Hay servicios que no respondieron. Puedes volver a cargar el listado.'}</span><button className="button secondary compact" onClick={reload} disabled={loading}>Reintentar</button></div>}
          {!isAdmin && <div hidden={page !== 'caja'}>
            <Checkout products={products} clients={clients} clientCode={clientCode} setClientCode={setClientCode}
              onNewClient={() => openForm('clientes', undefined, true)} onNewProduct={() => openForm('productos')} onInvoiced={invoiceSaved} />
          </div>}
          {page === 'usuarios' && <Cashiers />}
          {page !== 'caja' && page !== 'usuarios' && (
            <RecordsPage key={page} type={page} collection={collections[page]} clients={clients.records} isAdmin={isAdmin}
              onEdit={(record) => page === 'facturas' ? editInvoice(record.codigo) : openForm(page, record)}
              onRemove={(record) => setDialog({ action: 'remove', type: page, record })}
              onView={viewInvoice} onNew={page === 'facturas' ? () => navigate('caja') : () => openForm(page)} />
          )}
        </main>
      </div>
      {notice && <div className="toast" role="status"><CheckCircle2 size={21} /><span>{notice}</span><button className="icon-button" aria-label="Cerrar mensaje" onClick={() => setNotice('')}><X size={18} /></button></div>}
      {dialog?.action === 'form' && <RecordForm type={dialog.type} record={dialog.record} onSave={saveRecord} onClose={() => setDialog(null)} />}
      {dialog?.action === 'remove' && (
        <ConfirmRemoval record={dialog.record} onRemove={removeRecord} onClose={() => setDialog(null)}>
          {dialog.type === 'facturas' ? 'Se eliminará el registro de esta venta.' : 'Las facturas existentes conservarán su referencia.'}
        </ConfirmRemoval>
      )}
      {dialog?.action === 'invoice' && <InvoiceDetail invoice={dialog.invoice} error={dialog.error} clients={clients.records} products={products.records} onClose={() => setDialog(null)} />}
      {dialog?.action === 'editInvoice' && <InvoiceForm invoice={dialog.invoice} loadError={dialog.error} clients={clients.records} products={products.records} onSave={saveInvoice} onClose={() => setDialog(null)} />}
    </div>
  );
}
