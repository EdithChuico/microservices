export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

let bearerToken = '';

export function setBearerToken(token = '') {
  bearerToken = token;
}

function readMessage(data) {
  const message = data?.mensaje ?? data?.message ?? data?.detail;
  if (Array.isArray(message)) {
    return message.map((item) => typeof item === 'string'
      ? item
      : `${item.loc?.at(-1) ?? 'Campo'}: ${item.msg}`).join(' · ');
  }
  return typeof message === 'string' ? message : '';
}

async function request(path, { method = 'GET', body, signal, publicRequest = false } = {}) {
  const token = publicRequest ? '' : bearerToken;
  const headers = new Headers();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  let response;
  try {
    response = await fetch(`/api/${path}`, {
      method,
      signal: signal ?? AbortSignal.timeout(8000),
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new ApiError('No se pudo conectar al API Gateway. Comprueba que Docker esté en ejecución.', 0);
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && token && token === bearerToken) {
      window.dispatchEvent(new Event('mercado-session-expired'));
    }
    const message = response.status >= 500
      ? 'El servicio no respondió correctamente. Intenta de nuevo en unos momentos.'
      : readMessage(data) || `La operación no pudo completarse (HTTP ${response.status}).`;
    throw new ApiError(message, response.status);
  }
  if (data === null && response.status !== 204) {
    throw new ApiError('El API Gateway devolvió una respuesta inesperada.', response.status);
  }
  return data;
}

function resource(name) {
  const item = (code) => `${name}/${encodeURIComponent(code)}`;
  return {
    list: (signal) => request(name, { signal }),
    get: (code, signal) => request(item(code), { signal }),
    create: (body) => request(name, { method: 'POST', body }),
    update: (code, body) => request(item(code), { method: 'PATCH', body }),
    remove: (code) => request(item(code), { method: 'DELETE' }),
  };
}

export const api = {
  auth: {
    login: (body) => request('auth/login', { method: 'POST', body, publicRequest: true }),
    logout: () => request('auth/logout', { method: 'POST' }),
  },
  clientes: resource('clientes'),
  productos: resource('productos'),
  facturas: resource('facturas'),
  usuarios: resource('usuarios'),
};
