const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
const TOKEN_KEY = 'centrify_access_token';

let authFailureHandler = null;

/**
 * Registers a callback invoked whenever an authenticated API call returns
 * 401 or 403 ACCOUNT_DISABLED so disabled accounts are signed out immediately.
 */
export function setAuthFailureHandler(handler) {
  authFailureHandler = typeof handler === 'function' ? handler : null;
}

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function buildApiUrl(path) {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE}${normalized}`;
}

/**
 * Resolves uploaded template asset URLs (/uploads/...) against VITE_API_URL
 * in production when frontend and backend are deployed on separate origins.
 */
export function resolveAssetUrl(url) {
  if (!url) return '';
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  const normalized = url.startsWith('/') ? url : `/${url}`;
  return `${API_BASE}${normalized}`;
}

/**
 * Standard API fetch wrapper that attaches Bearer token, parses JSON,
 * and throws structured errors (including HTTP status and rate-limit retry info).
 */
export async function apiRequest(path, options = {}) {
  const token = options.token ?? getStoredToken();
  const headers = new Headers(options.headers || {});

  if (token && !options.skipAuth) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const isFormData = options.body instanceof FormData;
  if (!isFormData && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(buildApiUrl(path), {
    ...options,
    headers,
    body: isFormData || !options.body || typeof options.body === 'string'
      ? options.body
      : JSON.stringify(options.body),
  });

  let data = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await response.json().catch(() => null);
  } else {
    const text = await response.text().catch(() => '');
    data = text ? { message: text } : null;
  }

  if (!response.ok) {
    const err = new Error(data?.error || data?.message || `Request failed (${response.status})`);
    err.status = response.status;
    err.data = data;
    err.code = data?.code;

    if (
      !options.skipAuth &&
      authFailureHandler &&
      (response.status === 401 || data?.code === 'ACCOUNT_DISABLED')
    ) {
      authFailureHandler(err);
    }

    throw err;
  }

  return data;
}

/**
 * Downloads a printable PDF certificate using authenticated fetch and triggers browser save.
 */
export async function downloadPdfArtifact(certificateId, verificationCode) {
  const token = getStoredToken();
  const response = await fetch(buildApiUrl(`/api/certificates/${certificateId}/pdf`), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => null);
    throw new Error(errData?.error || 'Failed to download certificate PDF.');
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Centrify-${verificationCode || certificateId}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
