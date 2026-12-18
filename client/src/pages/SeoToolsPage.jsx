import { Link, useParams } from 'react-router-dom';
import { useSeo } from '../utils/seo';

const tools = {
  'gst-invoice': {
    title: 'GST Invoice Generator — BrandOS',
    description: 'Generate GST invoices with CGST, SGST or IGST, HSN/SAC codes and UPI payment QR.',
    heading: 'GST invoice generator',
    body: 'Create GST-ready invoices for Indian customers, calculate supply tax by state and export a branded PDF.',
  },
  'offer-letter': {
    title: 'Offer Letter Generator — BrandOS',
    description: 'Create branded Indian offer letters with editable employee variables and PDF export.',
    heading: 'Offer letter generator',
    body: 'Build appointment-ready offer letters with employee name, role, salary, joining date and company branding.',
  },
  quotation: {
    title: 'Quotation Maker — BrandOS',
    description: 'Create branded quotations with line items, discounts, validity dates and sales-order conversion.',
    heading: 'Quotation maker',
    body: 'Prepare customer quotations and convert accepted quotes into sales orders and GST invoices.',
  },
  'brand-kit': {
    title: 'Brand Kit Generator — BrandOS',
    description: 'Build a reusable brand kit with colours, fonts and logo for every business document.',
    heading: 'Brand kit generator',
    body: 'Define one brand identity and apply it across cards, letterheads, quotations and invoices.',
  },
};

export default function SeoToolsPage() {
  const { tool } = useParams();
  const data = tools[tool] || tools.quotation;
  useSeo({
    title: data.title,
    description: data.description,
    canonicalPath: `/tools/${tool}`,
  });

  return (
    <main className="marketing-page tool-page">
      <header className="marketing-nav"><Link className="marketing-logo" to="/">Brand<span>OS</span></Link><Link className="btn btn-primary btn-sm" to="/signup">Try free</Link></header>
      <section className="marketing-hero">
        <p className="eyebrow">Free business tool</p>
        <h1>{data.heading}</h1>
        <p>{data.body}</p>
        <Link className="btn btn-primary" to="/signup">Create your document</Link>
      </section>
    </main>
  );
}
