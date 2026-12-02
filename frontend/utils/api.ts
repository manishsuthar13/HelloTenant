const API_BASE_URL =
  (import.meta as any).env?.VITE_API_URL?.replace(/\/$/, '') ||
  (typeof window !== 'undefined' && window.location.hostname !== 'localhost'
    ? '/api'
    : 'http://localhost:5001/api');

interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
}

export const apiRequest = async <T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> => {
  const token = localStorage.getItem('token');
  
  const headers = new Headers(options.headers);
  const isFormDataBody = typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (!isFormDataBody && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (token && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`);

  const config: RequestInit = { ...options, headers };

  const response = await fetch(`${API_BASE_URL}${endpoint}`, config);
  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : await response.text();

  // Impersonation token expired or was revoked: drop back to the admin session.
  if (response.status === 401 && localStorage.getItem('impersonator')) {
    try {
      const admin = JSON.parse(localStorage.getItem('impersonator') as string);
      localStorage.setItem('token', admin.token);
      localStorage.setItem('user', JSON.stringify(admin.user));
    } finally {
      localStorage.removeItem('impersonator');
      window.location.hash = '#/admin/users';
      window.location.reload();
    }
  }

  if (!response.ok) {
    const message =
      typeof data === 'object' && data && 'message' in data
        ? (data as any).message
        : undefined;
    throw new Error(message || 'API request failed');
  }

  return data;
};

// Common methods
export const api = {
  get: <T>(endpoint: string) => apiRequest<T>(endpoint, { method: 'GET' }),
  post: <T>(endpoint: string, body: any) => 
    apiRequest<T>(endpoint, { method: 'POST', body: JSON.stringify(body) }),
  put: <T>(endpoint: string, body: any) => 
    apiRequest<T>(endpoint, { method: 'PUT', body: JSON.stringify(body) }),
  patch: <T>(endpoint: string, body: any) =>
    apiRequest<T>(endpoint, { method: 'PATCH', body: JSON.stringify(body) }),
  delete: <T>(endpoint: string) => 
    apiRequest<T>(endpoint, { method: 'DELETE' }),
};