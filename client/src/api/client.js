const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3000/api/v1';

let accessToken = null;
let bootPromise = null;

export function setAccessToken(token) {
  accessToken = token || null;
}

export function resetSession() {
  accessToken = null;
  bootPromise = null;
}

export function getAccessToken() {
  return accessToken;
}

export class ApiError extends Error {
  constructor(status, body) {
    super(body?.message || 'Не удалось выполнить запрос');
    this.name = 'ApiError';
    this.status = status;
    this.code = body?.code || null;
    this.details = Array.isArray(body?.details) ? body.details : [];
  }
}

async function parseBody(response) {
  if (response.status === 204) return null;
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function shouldRefresh(path, auth, retry) {
  if (!retry || !auth) return false;
  return !(
    path.startsWith('/auth/login')
    || path.startsWith('/auth/register')
    || path.startsWith('/auth/refresh')
    || path.startsWith('/auth/logout')
  );
}

export async function api(path, options = {}) {
  const {
    method = 'GET',
    body,
    formData,
    auth = true,
    retry = true,
  } = options;
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth && accessToken) headers.Authorization = `Bearer ${accessToken}`;

  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: formData || (body !== undefined ? JSON.stringify(body) : undefined),
    credentials: 'include',
  });

  if (response.status === 401 && shouldRefresh(path, auth, retry)) {
    const refreshed = await refreshSession();
    if (refreshed?.access_token) {
      return api(path, { method, body, formData, auth, retry: false });
    }
  }

  const data = await parseBody(response);
  if (!response.ok) throw new ApiError(response.status, data);
  return data;
}

export async function refreshSession() {
  const response = await fetch(`${API_BASE}/auth/refresh`, {
    method: 'POST',
    credentials: 'include',
  });
  const data = await parseBody(response);
  if (!response.ok) {
    accessToken = null;
    return null;
  }
  accessToken = data?.access_token || null;
  return data;
}

export async function logoutRequest() {
  try {
    await fetch(`${API_BASE}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    });
  } finally {
    accessToken = null;
  }
}

export function loadSession() {
  if (!bootPromise) {
    bootPromise = (async () => {
      const refreshed = await refreshSession();
      if (!refreshed?.access_token) return null;
      return api('/auth/me');
    })().catch((error) => {
      bootPromise = null;
      accessToken = null;
      throw error;
    });
  }
  return bootPromise;
}

export function toQuery(params) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    query.set(key, String(value));
  });
  const serialized = query.toString();
  return serialized ? `?${serialized}` : '';
}
