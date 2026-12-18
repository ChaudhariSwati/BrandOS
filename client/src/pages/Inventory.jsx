import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Badge, Button, EmptyState, Input, Modal, Select, Table } from '../components/ui/Primitives';
import {
  createInventoryProduct,
  createWarehouse,
  getInventory,
  recordInventoryMovement,
  updateInventoryProduct,
} from '../api/inventory';

const emptyProduct = {
  name: '',
  sku: '',
  hsnCode: '',
  unit: 'pcs',
  reorderLevel: 0,
  costPrice: 0,
  salePrice: 0,
};

export default function Inventory() {
  const { showToast } = useAuth();
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [productModal, setProductModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [product, setProduct] = useState(emptyProduct);
  const [warehouseModal, setWarehouseModal] = useState(false);
  const [warehouse, setWarehouse] = useState({ name: '', code: '', address: '' });
  const [movementModal, setMovementModal] = useState(false);
  const [movement, setMovement] = useState({ productId: '', warehouseId: '', type: 'in', quantity: 1, reason: '', referenceId: '' });
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await getInventory();
      setWarehouses(data.warehouses || []);
      setProducts(data.products || []);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not load inventory.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const openProduct = (item = null) => {
    setEditingProduct(item);
    setProduct(item ? {
      name: item.name,
      sku: item.sku,
      hsnCode: item.hsnCode || '',
      unit: item.unit || 'pcs',
      reorderLevel: item.reorderLevel || 0,
      costPrice: item.costPrice || 0,
      salePrice: item.salePrice || 0,
    } : emptyProduct);
    setProductModal(true);
  };

  const saveProduct = async () => {
    setSaving(true);
    setError('');
    try {
      if (editingProduct) await updateInventoryProduct(editingProduct._id, product);
      else await createInventoryProduct(product);
      setProductModal(false);
      showToast(editingProduct ? 'Product updated.' : 'Product added.', 'success');
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not save product.');
    } finally {
      setSaving(false);
    }
  };

  const saveWarehouse = async () => {
    setSaving(true);
    setError('');
    try {
      await createWarehouse(warehouse);
      setWarehouseModal(false);
      setWarehouse({ name: '', code: '', address: '' });
      showToast('Warehouse added.', 'success');
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not save warehouse.');
    } finally {
      setSaving(false);
    }
  };

  const openMovement = (item = null) => {
    setMovement({
      productId: item?._id || products[0]?._id || '',
      warehouseId: warehouses[0]?._id || '',
      type: 'in',
      quantity: 1,
      reason: '',
      referenceId: '',
    });
    setMovementModal(true);
  };

  const saveMovement = async () => {
    setSaving(true);
    setError('');
    try {
      await recordInventoryMovement(movement.productId, movement.warehouseId, {
        type: movement.type,
        quantity: Number(movement.quantity),
        reason: movement.reason,
        referenceId: movement.referenceId,
      });
      setMovementModal(false);
      showToast('Stock movement recorded.', 'success');
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not record stock movement.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <header className="page-header">
        <div><p className="eyebrow">Operations</p><h1 className="page-title">Inventory</h1></div>
        <div className="flex gap-8">
          <Button variant="secondary" onClick={() => setWarehouseModal(true)}>＋ Warehouse</Button>
          <Button variant="primary" onClick={() => openProduct()}>＋ Product</Button>
        </div>
      </header>
      {error && <div className="error" role="alert">{error}</div>}

      <section className="card">
        <div className="card-header">
          <h2 className="card-title">Stock</h2>
          <Button size="sm" onClick={() => openMovement()} disabled={!products.length || !warehouses.length}>Record movement</Button>
        </div>
        {loading ? (
          <p role="status">Loading inventory…</p>
        ) : products.length === 0 ? (
          <EmptyState title="No products yet" description="Add a SKU and warehouse to start tracking stock." action={<Button onClick={() => openProduct()}>Add product</Button>} />
        ) : (
          <div className="table-wrap">
            <Table>
              <thead><tr><th>Product / SKU</th><th>Unit</th><th>Stock</th><th>Reorder level</th><th>Cost</th><th>Sale</th><th>Status</th><th /></tr></thead>
              <tbody>
                {products.map((item) => (
                  <tr key={item._id}>
                    <td><strong>{item.name}</strong><br /><small>{item.sku}{item.hsnCode ? ` · HSN ${item.hsnCode}` : ''}</small></td>
                    <td>{item.unit}</td>
                    <td><strong>{item.quantity}</strong></td>
                    <td>{item.reorderLevel}</td>
                    <td>₹ {Number(item.costPrice || 0).toFixed(2)}</td>
                    <td>₹ {Number(item.salePrice || 0).toFixed(2)}</td>
                    <td>{item.lowStock ? <Badge tone="danger">Low stock</Badge> : <Badge tone="success">Healthy</Badge>}</td>
                    <td><div className="flex gap-8"><Button size="sm" onClick={() => openMovement(item)}>Move</Button><Button size="sm" variant="secondary" onClick={() => openProduct(item)}>Edit</Button></div></td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        )}
      </section>

      <section className="card" style={{ marginTop: 20 }}>
        <div className="card-header"><h2 className="card-title">Warehouses ({warehouses.length})</h2></div>
        {warehouses.length === 0 ? <p>No warehouses added.</p> : (
          <div className="flex gap-8" style={{ flexWrap: 'wrap' }}>
            {warehouses.map((item) => (
              <div className="stat-card" key={item._id} style={{ minWidth: 220, padding: 14 }}>
                <strong>{item.name}</strong><br /><small>{item.code}</small>{item.address && <><br /><small>{item.address}</small></>}
              </div>
            ))}
          </div>
        )}
      </section>

      {productModal && (
        <Modal title={editingProduct ? 'Edit product' : 'Add product'} onClose={() => setProductModal(false)}>
          <div className="quotation-form-grid">
            <div className="form-group"><label className="form-label" htmlFor="inventory-name">Product name</label><Input id="inventory-name" value={product.name} maxLength={160} onChange={(event) => setProduct({ ...product, name: event.target.value })} /></div>
            <div className="form-group"><label className="form-label" htmlFor="inventory-sku">SKU</label><Input id="inventory-sku" value={product.sku} maxLength={80} onChange={(event) => setProduct({ ...product, sku: event.target.value.toUpperCase() })} /></div>
            <div className="form-group"><label className="form-label" htmlFor="inventory-hsn">HSN / SAC</label><Input id="inventory-hsn" inputMode="numeric" value={product.hsnCode} maxLength={8} onChange={(event) => setProduct({ ...product, hsnCode: event.target.value })} /></div>
            <div className="form-group"><label className="form-label" htmlFor="inventory-unit">Unit</label><Input id="inventory-unit" value={product.unit} maxLength={20} onChange={(event) => setProduct({ ...product, unit: event.target.value })} /></div>
            <div className="form-group"><label className="form-label" htmlFor="inventory-reorder">Reorder level</label><Input id="inventory-reorder" type="number" min="0" value={product.reorderLevel} onChange={(event) => setProduct({ ...product, reorderLevel: event.target.value })} /></div>
            <div className="form-group"><label className="form-label" htmlFor="inventory-cost">Cost price</label><Input id="inventory-cost" type="number" min="0" step="0.01" value={product.costPrice} onChange={(event) => setProduct({ ...product, costPrice: event.target.value })} /></div>
            <div className="form-group"><label className="form-label" htmlFor="inventory-sale">Sale price</label><Input id="inventory-sale" type="number" min="0" step="0.01" value={product.salePrice} onChange={(event) => setProduct({ ...product, salePrice: event.target.value })} /></div>
          </div>
          <div className="modal-actions"><Button variant="secondary" onClick={() => setProductModal(false)}>Cancel</Button><Button onClick={saveProduct} disabled={saving}>{saving ? 'Saving…' : 'Save product'}</Button></div>
        </Modal>
      )}

      {warehouseModal && (
        <Modal title="Add warehouse" onClose={() => setWarehouseModal(false)}>
          <div className="form-group"><label className="form-label" htmlFor="warehouse-name">Name</label><Input id="warehouse-name" maxLength={160} value={warehouse.name} onChange={(event) => setWarehouse({ ...warehouse, name: event.target.value })} /></div>
          <div className="form-group"><label className="form-label" htmlFor="warehouse-code">Code</label><Input id="warehouse-code" maxLength={20} value={warehouse.code} onChange={(event) => setWarehouse({ ...warehouse, code: event.target.value.toUpperCase() })} /></div>
          <div className="form-group"><label className="form-label" htmlFor="warehouse-address">Address</label><Input id="warehouse-address" maxLength={1000} value={warehouse.address} onChange={(event) => setWarehouse({ ...warehouse, address: event.target.value })} /></div>
          <div className="modal-actions"><Button variant="secondary" onClick={() => setWarehouseModal(false)}>Cancel</Button><Button onClick={saveWarehouse} disabled={saving}>{saving ? 'Saving…' : 'Save warehouse'}</Button></div>
        </Modal>
      )}

      {movementModal && (
        <Modal title="Record stock movement" onClose={() => setMovementModal(false)}>
          <div className="form-group"><label className="form-label" htmlFor="movement-product">Product</label><Select id="movement-product" value={movement.productId} onChange={(event) => setMovement({ ...movement, productId: event.target.value })}>{products.map((item) => <option key={item._id} value={item._id}>{item.name} ({item.sku})</option>)}</Select></div>
          <div className="form-group"><label className="form-label" htmlFor="movement-warehouse">Warehouse</label><Select id="movement-warehouse" value={movement.warehouseId} onChange={(event) => setMovement({ ...movement, warehouseId: event.target.value })}>{warehouses.map((item) => <option key={item._id} value={item._id}>{item.name} ({item.code})</option>)}</Select></div>
          <div className="form-group"><label className="form-label" htmlFor="movement-type">Movement</label><Select id="movement-type" value={movement.type} onChange={(event) => setMovement({ ...movement, type: event.target.value })}><option value="in">Stock in</option><option value="out">Stock out</option><option value="adjustment">Set exact balance</option></Select></div>
          <div className="form-group"><label className="form-label" htmlFor="movement-quantity">Quantity / exact balance</label><Input id="movement-quantity" type="number" min="0.001" step="any" value={movement.quantity} onChange={(event) => setMovement({ ...movement, quantity: event.target.value })} /></div>
          <div className="form-group"><label className="form-label" htmlFor="movement-reason">Reason</label><Input id="movement-reason" maxLength={300} value={movement.reason} onChange={(event) => setMovement({ ...movement, reason: event.target.value })} /></div>
          <div className="form-group"><label className="form-label" htmlFor="movement-ref">Reference</label><Input id="movement-ref" maxLength={80} value={movement.referenceId} onChange={(event) => setMovement({ ...movement, referenceId: event.target.value })} /></div>
          <div className="modal-actions"><Button variant="secondary" onClick={() => setMovementModal(false)}>Cancel</Button><Button onClick={saveMovement} disabled={saving}>{saving ? 'Saving…' : 'Record movement'}</Button></div>
        </Modal>
      )}
    </div>
  );
}
