import api from './client';

export const listParties = (type) => api.get('/crm/parties', { params: type ? { type } : undefined });
export const getParty = (id) => api.get(`/crm/parties/${id}`);
export const createParty = (data) => api.post('/crm/parties', data);
export const updateParty = (id, data) => api.put(`/crm/parties/${id}`, data);
export const addPartyLedgerEntry = (id, data) => api.post(`/crm/parties/${id}/ledger`, data);
