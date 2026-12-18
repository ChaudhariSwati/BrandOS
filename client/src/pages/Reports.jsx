import { useEffect, useState } from 'react';
import { Button, Table } from '../components/ui/Primitives';
import { exportReportUrl, getReports } from '../api/reports';

async function downloadCsv(url, filename) {
  const token = localStorage.getItem('accessToken');
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error('Report export failed.');
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}

export default function Reports() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getReports().then(({ data: report }) => {
      if (active) setData(report);
    }).catch((requestError) => {
      if (active) setError(requestError.response?.data?.message || 'Could not load reports.');
    });
    return () => { active = false; };
  }, []);

  const exportCsv = async (report, filename) => {
    setError('');
    try {
      await downloadCsv(exportReportUrl(report), filename);
    } catch (requestError) {
      setError(requestError.message || 'Could not export report.');
    }
  };

  return (
    <div>
      <header className="page-header"><div><p className="eyebrow">Business intelligence</p><h1 className="page-title">Reports</h1></div></header>
      {error && <div className="error" role="alert">{error}</div>}
      {!data ? <p role="status">Loading reports…</p> : (
        <>
          <section className="grid-4 dashboard-stats">
            <div className="card stat-card"><div className="stat-value">₹ {Number(data.gst?.taxable || 0).toFixed(2)}</div><div className="stat-label">Taxable sales</div></div>
            <div className="card stat-card"><div className="stat-value">₹ {Number(data.gst?.cgst + data.gst?.sgst + data.gst?.igst || 0).toFixed(2)}</div><div className="stat-label">GST payable</div></div>
            <div className="card stat-card"><div className="stat-value">₹ {Number(data.stockValuation || 0).toFixed(2)}</div><div className="stat-label">Stock valuation</div></div>
            <div className="card stat-card"><div className="stat-value">₹ {Number(data.receivablesTotal || 0).toFixed(2)}</div><div className="stat-label">Receivables</div></div>
          </section>

          <section className="card" style={{ marginTop: 20 }}>
            <div className="card-header"><h2 className="card-title">Export reports</h2></div>
            <div className="flex gap-8" style={{ flexWrap: 'wrap' }}>
              <Button onClick={() => exportCsv('sales', 'sales.csv')}>Sales CSV</Button>
              <Button onClick={() => exportCsv('gstr1', 'gstr1.csv')}>GSTR-1 style CSV</Button>
              <Button onClick={() => exportCsv('stock', 'stock-valuation.csv')}>Stock valuation CSV</Button>
              <Button onClick={() => exportCsv('receivables', 'receivables.csv')}>Receivables ageing CSV</Button>
            </div>
          </section>

          <section className="card" style={{ marginTop: 20 }}>
            <div className="card-header"><h2 className="card-title">Outstanding receivables</h2></div>
            {data.receivables.length === 0 ? <p>No outstanding invoices.</p> : (
              <Table><thead><tr><th>Invoice</th><th>Customer</th><th>Outstanding</th></tr></thead><tbody>
                {data.receivables.map((row) => <tr key={row.invoiceNumber}><td>{row.invoiceNumber}</td><td>{row.customerName}</td><td>₹ {Number(row.balance).toFixed(2)}</td></tr>)}
              </tbody></Table>
            )}
          </section>
        </>
      )}
    </div>
  );
}
