import api from './client';

export const getReports = () => api.get('/reports');
export const exportReportUrl = (report) => {
  const baseUrl = import.meta.env.VITE_API_URL || '/api';
  return `${baseUrl}/reports/${report}/export`;
};
