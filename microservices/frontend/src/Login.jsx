import { useState } from 'react';
import { Leaf, LogIn } from 'lucide-react';
import { api } from './api.js';
import { ErrorMessage } from './ui.jsx';

export function Login({ onLogin, message }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const session = await api.auth.login({ username: fields.get('username').trim(), password: fields.get('password') });
      onLogin(session);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <div className="login-form-wrap">
        <form className="login-card record-form" onSubmit={submit}>
          <div className="brand login-brand">
            <span className="brand-mark"><Leaf size={25} aria-hidden="true" /></span>
            <span>Mercado Verde<small>Supermercado</small></span>
          </div>
          <h1>Iniciar sesión</h1>
          <p>Ingresa con tu cuenta del supermercado.</p>
          {message && <p className="login-notice" role="status">{message}</p>}
          <fieldset disabled={busy}>
            <label>Usuario<input name="username" autoComplete="username" autoCapitalize="none" maxLength={32} required /></label>
            <label>Contraseña<input name="password" type="password" autoComplete="current-password" maxLength={72} required /></label>
          </fieldset>
          <ErrorMessage>{error}</ErrorMessage>
          <button type="submit" className="button primary issue-button" disabled={busy}><LogIn size={19} />{busy ? 'Ingresando…' : 'Ingresar'}</button>
        </form>
      </div>
      <div className="login-image" aria-hidden="true" />
    </main>
  );
}
