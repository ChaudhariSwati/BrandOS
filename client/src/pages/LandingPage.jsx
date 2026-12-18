import { Link } from 'react-router-dom';
import { useSeo } from '../utils/seo';

const organizationSchema = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'BrandOS',
  url: 'https://brand-os-beige.vercel.app',
  description: 'Business operations and branded document platform for Indian SMEs.',
};

const softwareSchema = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'BrandOS',
  applicationCategory: 'BusinessApplication',
  operatingSystem: 'Web',
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
};

const faqSchema = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: [
    {
      '@type': 'Question',
      name: 'Is BrandOS built for Indian GST workflows?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'BrandOS supports GSTIN, place-of-supply, CGST/SGST and IGST calculations, invoice numbering and GSTR-style CSV exports.',
      },
    },
    {
      '@type': 'Question',
      name: 'Can I use BrandOS without a credit card?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Yes. You can start with the free plan and try the demo workspace.',
      },
    },
  ],
};

export default function LandingPage() {
  useSeo({
    title: 'BrandOS — GST Invoices, Quotations and Business Documents',
    description: 'Create GST invoices, quotations, offer letters, purchase orders and branded business documents for Indian SMEs.',
    canonicalPath: '/',
    structuredData: [organizationSchema, softwareSchema, faqSchema],
  });

  return (
    <main className="marketing-page">
      <header className="marketing-nav">
        <Link className="marketing-logo" to="/" aria-label="BrandOS home">Brand<span>OS</span></Link>
        <nav aria-label="Marketing navigation">
          <Link to="/tools/gst-invoice">GST invoice</Link>
          <Link to="/tools/quotation">Quotation</Link>
          <Link to="/tools/offer-letter">Offer letter</Link>
          <Link className="btn btn-primary btn-sm" to="/signup">Try BrandOS</Link>
        </nav>
      </header>
      <section className="marketing-hero">
        <p className="eyebrow">Built for Indian SMEs</p>
        <h1>Run sales, documents and operations from one branded workspace.</h1>
        <p>Create GST-ready invoices, quotations, HR letters, purchase orders and stock records without designing every document again.</p>
        <div className="flex gap-8 marketing-actions">
          <Link className="btn btn-primary" to="/signup">Start free</Link>
          <Link className="btn btn-secondary" to="/login">Try demo</Link>
        </div>
      </section>
      <section className="marketing-grid" aria-labelledby="features-heading">
        <h2 id="features-heading">Everything your business sends, tracks and exports</h2>
        <article><h3>GST invoicing</h3><p>CGST/SGST or IGST, invoice numbering, UPI QR, payments and credit notes.</p></article>
        <article><h3>Sales documents</h3><p>Quotations, sales orders, purchase orders and delivery challans.</p></article>
        <article><h3>HR letters</h3><p>Offer, appointment, experience, NDA and internship documents with variables.</p></article>
        <article><h3>Inventory and CRM</h3><p>SKUs, warehouses, stock movements, parties, ledgers and document history.</p></article>
      </section>
      <section className="marketing-faq" aria-labelledby="faq-heading">
        <h2 id="faq-heading">Frequently asked questions</h2>
        <details><summary>Is BrandOS built for Indian GST workflows?</summary><p>BrandOS supports GSTIN, place-of-supply, CGST/SGST and IGST calculations, invoice numbering and GSTR-style CSV exports.</p></details>
        <details><summary>Can I use BrandOS without a credit card?</summary><p>Yes. You can start with the free plan and try the demo workspace.</p></details>
        <details><summary>Does every document use my brand kit?</summary><p>The document engine applies your selected brand kit colours, fonts and logo.</p></details>
      </section>
      <footer className="marketing-footer"><span>© {new Date().getFullYear()} BrandOS</span><Link to="/login">Sign in</Link></footer>
    </main>
  );
}
