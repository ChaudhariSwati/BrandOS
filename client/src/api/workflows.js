import api from './client';

export const listWorkflows = () => api.get('/workflows');
export const createWorkflow = (data) => api.post('/workflows', data);
export const updateWorkflow = (id, data) => api.put(`/workflows/${id}`, data);
export const runWorkflow = (id, subjectId) => api.post(`/workflows/${id}/run`, { subjectId });
export const approveWorkflow = (auditId) => api.post(`/workflows/approvals/${auditId}/approve`);
