import { useState } from 'react';
import { Pencil, Plus, Trash2, Users } from 'lucide-react';
import { api } from './api.js';
import { ConfirmRemoval } from './Records.jsx';
import { Empty, ErrorMessage, matches, Modal, SearchField } from './ui.jsx';
import { useRecords } from './useRecords.js';

export default function Cashiers() {
  const cashiers = useRecords(api.usuarios);
  const [query, setQuery] = useState('');
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState('');
  const shown = cashiers.records.filter((user) => matches(query, user.username, user.nombre));

  async function save(data) {
    const record = dialog.record;
    cashiers.save(record ? await api.usuarios.update(record.id, data) : await api.usuarios.create(data));
    setDialog(null);
    setNotice(record ? 'Cajero actualizado.' : 'Cajero registrado.');
  }

  async function remove() {
    const id = dialog.record.id;
    await api.usuarios.remove(id);
    cashiers.remove(id);
    setDialog(null);
    setNotice('Cuenta de cajero eliminada.');
  }

  return (
    <>
      <div className="page-heading">
        <div><h1>Cajeros</h1><p>Administra las cuentas que pueden operar la caja del supermercado.</p></div>
        <button className="button primary" onClick={() => setDialog({ action: 'edit' })}><Plus size={19} />Nuevo cajero</button>
      </div>
      {notice && <p className="login-notice" role="status">{notice}</p>}
      <section className="panel records-panel" aria-label="Cuentas de cajeros">
        <div className="panel-heading records-heading">
          <div><h2>Usuarios de caja</h2><p>{cashiers.records.length} {cashiers.records.length === 1 ? 'cuenta' : 'cuentas'}</p></div>
          <SearchField label="Buscar cajeros" placeholder="Buscar por nombre o usuario…" value={query} onChange={setQuery} />
        </div>
        <ErrorMessage>{cashiers.error}</ErrorMessage>
        {cashiers.status === 'error' && <button className="button secondary retry-users" onClick={cashiers.reload}>Reintentar</button>}
        {cashiers.status === 'loading' ? <p className="loading-line">Cargando cajeros…</p> : shown.length ? (
          <div className="table-scroll">
            <table>
              <thead><tr><th scope="col">Nombre</th><th scope="col">Usuario</th><th scope="col" className="align-right">Acciones</th></tr></thead>
              <tbody>{shown.map((user) => (
                <tr key={user.id}>
                  <th scope="row">{user.nombre}</th><td className="code">{user.username}</td>
                  <td><div className="row-actions">
                    <button className="icon-button" aria-label={`Editar cajero ${user.nombre}`} onClick={() => setDialog({ action: 'edit', record: user })}><Pencil size={17} /></button>
                    <button className="icon-button danger-icon" aria-label={`Eliminar cajero ${user.nombre}`} onClick={() => setDialog({ action: 'remove', record: user })}><Trash2 size={17} /></button>
                  </div></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : cashiers.status === 'ready' && <Empty icon={Users} title={query.trim() ? 'Sin resultados' : 'Todavía no hay cajeros'} />}
      </section>
      {dialog?.action === 'edit' && <CashierForm record={dialog.record} onSave={save} onClose={() => setDialog(null)} />}
      {dialog?.action === 'remove' && (
        <ConfirmRemoval record={dialog.record} onRemove={remove} onClose={() => setDialog(null)}>
          Al eliminar esta cuenta, el cajero perderá el acceso al punto de venta.
        </ConfirmRemoval>
      )}
    </>
  );
}

function CashierForm({ record, onSave, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const password = fields.get('password');
    const data = { username: fields.get('username').trim(), nombre: fields.get('nombre').trim() };
    if (password) data.password = password;
    setError('');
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
    <Modal title={record ? 'Editar cajero' : 'Nuevo cajero'} onClose={onClose} busy={busy}>
      <form className="record-form" onSubmit={submit}>
        <fieldset disabled={busy}>
          <label>Nombre<input name="nombre" maxLength={80} required defaultValue={record?.nombre ?? ''} /></label>
          <label>Usuario<input name="username" autoComplete="off" autoCapitalize="none" maxLength={32} minLength={3} required defaultValue={record?.username ?? ''} /></label>
          <label>{record ? 'Nueva contraseña' : 'Contraseña'}<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={72} required={!record} /></label>
          <small className="muted">{record ? 'Déjala vacía para conservar la contraseña actual.' : 'Usa al menos 12 caracteres.'}</small>
        </fieldset>
        <ErrorMessage>{error}</ErrorMessage>
        <div className="dialog-actions">
          <button type="button" className="button secondary" disabled={busy} onClick={onClose}>Cancelar</button>
          <button type="submit" className="button primary" disabled={busy}>{busy ? 'Guardando…' : 'Guardar cajero'}</button>
        </div>
      </form>
    </Modal>
  );
}
