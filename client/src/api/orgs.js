import api from './client';

export const getCurrentOrg = () => api.get('/orgs/current');
export const updateOrg = (data) => api.put('/orgs/current', data);
export const getMembers = () => api.get('/orgs/members');
export const inviteMember = (data) => api.post('/orgs/invites', data);
export const getInvites = () => api.get('/orgs/invites');
export const revokeInvite = (id) => api.delete(`/orgs/invites/${id}`);
export const acceptInvite = (token) => api.post(`/orgs/invites/${token}/accept`);
export const updateMemberRole = (id, role) => api.put(`/orgs/members/${id}/role`, { role });
export const getStats = () => api.get('/orgs/stats');
