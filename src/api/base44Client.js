const API_BASE = '/api';

async function request(url, options = {}, retryCount = 0) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch(url, {
      headers: { 'Content-Type': 'application/json', ...options.headers },
      credentials: 'include',
      ...options,
      signal: controller.signal,
    });
    if (!res.ok) {
      const error = new Error(`API error: ${res.status}`);
      error.status = res.status;
      try { error.data = await res.json(); } catch {}
      throw error;
    }
    return res.json();
  } catch (error) {
    if (error.name === 'TypeError' && retryCount < 1) {
      await new Promise(r => setTimeout(r, 1000));
      return request(url, options, retryCount + 1);
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

function createEntityClient(entityName) {
  return {
    filter: async (params = {}, sort, limit, offset) => {
      const searchParams = new URLSearchParams();
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== null) {
          searchParams.append(key, value);
        }
      }
      if (sort) searchParams.append('_sort', sort);
      if (limit) searchParams.append('_limit', limit);
      if (offset !== undefined) searchParams.append('_offset', offset);
      const qs = searchParams.toString();
      return request(`${API_BASE}/entities/${entityName}${qs ? '?' + qs : ''}`);
    },
    paginate: async (params = {}, { page = 1, pageSize = 50, sort, search, searchFields } = {}) => {
      const searchParams = new URLSearchParams();
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== null) {
          searchParams.append(key, value);
        }
      }
      searchParams.append('_limit', pageSize);
      searchParams.append('_offset', (page - 1) * pageSize);
      if (sort) searchParams.append('_sort', sort);
      if (search) searchParams.append('_search', search);
      if (searchFields) searchParams.append('_search_fields', searchFields);
      const qs = searchParams.toString();
      return request(`${API_BASE}/entities/${entityName}?${qs}`);
    },
    list: async () => {
      return request(`${API_BASE}/entities/${entityName}`);
    },
    create: async (data) => {
      return request(`${API_BASE}/entities/${entityName}`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    update: async (id, data) => {
      return request(`${API_BASE}/entities/${entityName}/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
    delete: async (id) => {
      return request(`${API_BASE}/entities/${entityName}/${id}`, {
        method: 'DELETE',
      });
    },
    bulkCreate: async (dataArray) => {
      return request(`${API_BASE}/entities/${entityName}/bulk`, {
        method: 'POST',
        body: JSON.stringify(dataArray),
      });
    },
    bulkUpdate: async (ids, updates) => {
      return request(`${API_BASE}/entities/${entityName}/bulk-update`, {
        method: 'PUT',
        body: JSON.stringify({ ids, updates }),
      });
    },
    bulkDelete: async (ids) => {
      return request(`${API_BASE}/entities/${entityName}/bulk-delete`, {
        method: 'DELETE',
        body: JSON.stringify({ ids }),
      });
    },
  };
}

const entitiesProxy = new Proxy({}, {
  get(target, entityName) {
    if (typeof entityName !== 'string') return undefined;
    return createEntityClient(entityName);
  }
});

export const base44 = {
  entities: entitiesProxy,
  functions: {
    invoke: async (functionName, data) => {
      const responseData = await request(`${API_BASE}/functions/${functionName}`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
      return { data: responseData };
    },
  },
  auth: {
    me: async () => {
      return request(`${API_BASE}/auth/me`);
    },
    login: async (email, password) => {
      return request(`${API_BASE}/auth/login`, {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
    },
    register: async (email, password, name) => {
      return request(`${API_BASE}/auth/register`, {
        method: 'POST',
        body: JSON.stringify({ email, password, name }),
      });
    },
    logout: async () => {
      return request(`${API_BASE}/auth/logout`, {
        method: 'POST',
      });
    },
    isAuthenticated: async () => {
      try {
        await request(`${API_BASE}/auth/me`);
        return true;
      } catch {
        return false;
      }
    },
    redirectToLogin: () => { window.location.href = '/login'; },
  },
};
