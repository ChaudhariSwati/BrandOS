import api from './client';

export const getInventory = () => api.get('/inventory');
export const createWarehouse = (data) => api.post('/inventory/warehouses', data);
export const createInventoryProduct = (data) => api.post('/inventory/products', data);
export const updateInventoryProduct = (id, data) => api.put(`/inventory/products/${id}`, data);
export const recordInventoryMovement = (productId, warehouseId, data) =>
  api.post(`/inventory/products/${productId}/warehouses/${warehouseId}/movements`, data);
