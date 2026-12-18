import api from './client';

export const listHRDocumentTemplates = () => api.get('/hr-documents/templates');
export const listHRDocuments = () => api.get('/hr-documents');
export const createHRDocument = (data) => api.post('/hr-documents', data);
export const getHRDocument = (id) => api.get(`/hr-documents/${id}`);
export const updateHRDocument = (id, data) => api.put(`/hr-documents/${id}`, data);
export const deleteHRDocument = (id) => api.delete(`/hr-documents/${id}`);
export const exportHRDocument = (id) => api.post(`/hr-documents/${id}/export`, {}, { responseType: 'blob' });
