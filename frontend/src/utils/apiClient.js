/**
 * Centralized API Client with Auth Token & 401 Interceptor for KhetSetu
 */

// Helper to retrieve token if stored in local storage
export const getAuthToken = () => {
  try {
    return localStorage.getItem('khetsetu_auth_token') || '';
  } catch (e) {
    return '';
  }
};

// Helper to clear session data and redirect to login on 401
export const handleUnauthorized = (message = 'Your session has expired. Please log in again.') => {
  const currentPath = window.location.pathname;
  // Never wipe session or force page reload if user is already on auth/login pages
  if (currentPath === '/' || currentPath === '/login' || currentPath === '/profile-completion') {
    console.warn(`[handleUnauthorized Notice]: ${message} (Suppressed on ${currentPath})`);
    return;
  }

  try {
    localStorage.removeItem('khetsetu_auth_token');
    localStorage.removeItem('khetsetu_user_profile');
  } catch (e) {
    console.warn(e);
  }

  // Prevent multiple consecutive redirects
  if (!window._isRedirectingToLogin) {
    window._isRedirectingToLogin = true;
    window.location.href = '/login';
  }
};

/**
 * Core API Request Wrapper
 * Automatically handles:
 * 1. HTTP-Only Cookies (credentials: 'include')
 * 2. Bearer Token Authorization header
 * 3. 401/403 Unauthorized session expiration interceptor & auto-redirect
 */
export const apiFetch = async (url, options = {}) => {
  const headers = new Headers(options.headers || {});

  // Add JSON content type by default for payloads unless uploading FormData
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  // Attach Bearer token if present in localStorage
  const token = getAuthToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const config = {
    credentials: 'include', // Ensures HTTP-only cookies are included in request
    ...options,
    headers,
  };

  try {
    const response = await fetch(url, config);

    // Intercept 401 Unauthorized or 403 Forbidden without consuming the body.
    if (response.status === 401 || response.status === 403) {
      const errorData = await response.clone().json().catch(() => ({}));
      const reason = errorData.message || 'Session expired or not authorized';
      handleUnauthorized(`Session Expired: ${reason}`);
    }

    return response;
  } catch (error) {
    console.warn(`API Error [${url}]:`, error.message);
    throw error;
  }
};

const parseApiResponse = async (response) => {
  const text = await response.text();

  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }

  if (response.status === 204) {
    return { success: true };
  }

  if (!response.ok) {
    return payload && typeof payload === 'object'
      ? payload
      : {
        success: false,
        error: `API request failed (${response.status} ${response.statusText || 'HTTP error'}).`,
      };
  }

  if (payload === null) {
    return {
      success: false,
      error: 'API returned an empty or non-JSON response.',
    };
  }

  return payload;
};

// Convenience HTTP Methods
export const apiClient = {
  get: async (url, options = {}) => {
    try {
      const res = await apiFetch(url, { ...options, method: 'GET' });
      return await parseApiResponse(res);
    } catch (err) {
      console.warn(`apiClient.get failed for [${url}]:`, err.message);
      return { success: false, error: err.message || 'Network error' };
    }
  },

  post: async (url, body, options = {}) => {
    try {
      const isFormData = body instanceof FormData;
      const res = await apiFetch(url, {
        ...options,
        method: 'POST',
        body: isFormData ? body : JSON.stringify(body),
      });
      return await parseApiResponse(res);
    } catch (err) {
      console.warn(`apiClient.post failed for [${url}]:`, err.message);
      return { success: false, error: err.message || 'Network error' };
    }
  },

  put: async (url, body, options = {}) => {
    try {
      const isFormData = body instanceof FormData;
      const res = await apiFetch(url, {
        ...options,
        method: 'PUT',
        body: isFormData ? body : JSON.stringify(body),
      });
      return await parseApiResponse(res);
    } catch (err) {
      console.warn(`apiClient.put failed for [${url}]:`, err.message);
      return { success: false, error: err.message || 'Network error' };
    }
  },

  delete: async (url, options = {}) => {
    try {
      const res = await apiFetch(url, { ...options, method: 'DELETE' });
      return await parseApiResponse(res);
    } catch (err) {
      console.warn(`apiClient.delete failed for [${url}]:`, err.message);
      return { success: false, error: err.message || 'Network error' };
    }
  },
};

export default apiClient;
