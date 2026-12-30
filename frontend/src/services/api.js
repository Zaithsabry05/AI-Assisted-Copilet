import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('surge_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const isAuthRoute = error.config?.url?.includes('/auth/login') || error.config?.url?.includes('/auth/register');
      if (!isAuthRoute) {
        const hadToken = Boolean(localStorage.getItem('surge_token'));
        localStorage.removeItem('surge_token');
        localStorage.removeItem('surge_user');
        if (hadToken) {
          window.dispatchEvent(new Event('surge:unauthorized'));
        }
      }
    }
    return Promise.reject(error);
  }
);

export const authAPI = {
  login: (payload) => api.post('/auth/login', payload),
  register: (payload) => api.post('/auth/register', payload),
  forgotPassword: (payload) => api.post('/auth/forgot-password', payload, { timeout: 45000 }),
  resetPassword: (payload) => api.post('/auth/reset-password', payload),
  getProfile: () => api.get('/auth/profile'),
  updateProfile: (payload) => api.put('/auth/profile', payload),
  changePassword: (payload) => api.put('/auth/change-password', payload),
  getUsers: (params) => api.get('/auth/users', { params }),
  createUser: (payload) => api.post('/auth/users', payload),
  updateUser: (id, payload) => api.put(`/auth/users/${id}`, payload),
  deleteUser: (id) => api.delete(`/auth/users/${id}`),
  resetUserPassword: (id, payload) => api.post(`/auth/users/${id}/reset-password`, payload, { timeout: 45000 }),
  getPasswordResetRequests: (params) => api.get('/auth/password-reset-requests', { params }),
  completePasswordResetRequest: (id, payload) => api.post(`/auth/password-reset-requests/${id}/complete`, payload, { timeout: 45000 }),
  rejectPasswordResetRequest: (id, payload) => api.post(`/auth/password-reset-requests/${id}/reject`, payload),
  deletePasswordResetRequest: (id) => api.delete(`/auth/password-reset-requests/${id}`)
};

export const vacancyAPI = {
  list: (params) => api.get('/vacancies', { params }),
  getById: (id) => api.get(`/vacancies/${id}`),
  create: (payload) => api.post('/vacancies', payload),
  update: (id, payload) => api.put(`/vacancies/${id}`, payload),
  updateStatus: (id, payload) => api.put(`/vacancies/${id}/status`, payload),
  close: (id) => api.delete(`/vacancies/${id}`),
  permanentDelete: (id) => api.delete(`/vacancies/${id}/permanent`),
  generateWithAI: (payload) => api.post('/vacancies/generate-ai', payload, { timeout: 60000 })
};

export const vacancyRequestAPI = {
  create: (payload) => api.post('/vacancy-requests', payload),
  list: (params) => api.get('/vacancy-requests', { params }),
  getById: (id) => api.get(`/vacancy-requests/${id}`),
  generate: (id) => api.post(`/vacancy-requests/${id}/generate`, {}, { timeout: 60000 }),
  delete: (id) => api.delete(`/vacancy-requests/${id}`)
};

export const applicationAPI = {
  submit: (formData) =>
    api.post('/applications', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    }),
  list: (params) => api.get('/applications', { params }),
  listMine: () => api.get('/applications/my'),
  getById: (id) => api.get(`/applications/${id}`),
  updateStatus: (id, payload) => api.put(`/applications/${id}/status`, payload),
  delete: (id) => api.delete(`/applications/${id}`),
  downloadCV: (id) => api.get(`/applications/${id}/cv`, { responseType: 'blob' })
};

export const screeningAPI = {
  rescreen: (applicationId) => api.post(`/screening/rescreen/${applicationId}`),
  getRankedByVacancy: (vacancyId) => api.get(`/screening/vacancy/${vacancyId}`),
  batchScreen: (vacancyId) => api.post(`/screening/batch/${vacancyId}`)
};

export default api;
