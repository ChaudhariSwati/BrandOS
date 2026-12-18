const Asset = require('../models/Asset');
const ExportEvent = require('../models/ExportEvent');
const User = require('../models/User');
const Organization = require('../models/Organization');
const PDFDocument = require('pdfkit');
const cloudinary = require('../config/cloudinary');
const demoStore = require('../utils/demoStore');
const { PassThrough } = require('stream');
const { calculateInvoiceTotals } = require('../utils/gst');
const { amountInIndianWords } = require('../utils/amountInWords');
const QRCode = require('qrcode');
const { createUpiPaymentUri } = require('../utils/upi');

// Helper — send a raw buffer as a downloadable response (used when Cloudinary
// uploads are unavailable / fail, so Export buttons never return a 500).
function sendBufferResponse(res, buffer, contentType, filename) {
  const safeName = String(filename || 'export').replace(/[^a-zA-Z0-9 _-]/g, '').trim() || 'export';
  const encoded = encodeURIComponent(safeName);
  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"; filename*=UTF-8''${encoded}`);
  res.setHeader('Content-Length', Buffer.isBuffer(buffer) ? buffer.length : Buffer.byteLength(buffer));
  res.end(buffer);
}

// ─── Demo Mode Helpers ──────────────────────────────────────────────────
// When a demo user hits the export endpoints, MongoDB may be unavailable or
// the demo assets are in-memory only. These helpers let demo users export
// the pre-seeded demo assets without touching the database.
const DEMO_KIT = {
  _id: '507f1f77bcf86cd799439013',
  name: 'Acme Brand Kit',
  colors: ['#FF4D4D', '#1A1A1A', '#FAFAFA', '#FFD166', '#06D6A0'],
  fonts: { heading: 'Poppins', body: 'Inter' },
  logoUrl: 'https://placehold.co/200x80/FF4D4D/FFFFFF?text=ACME',
};

const DEMO_ASSETS = [
  {
    _id: '507f1f77bcf86cd799439014',
    org: '507f1f77bcf86cd799439012',
    brandKit: DEMO_KIT,
    type: 'card',
    name: 'Welcome Card',
    data: {
      dimensions: { width: 1200, height: 675 },
      elements: [
        { type: 'rect', left: 0, top: 0, width: 1200, height: 675, fill: '#FF4D4D' },
        { type: 'text', left: 100, top: 200, fontSize: 64, fontFamily: 'Poppins', fill: '#FFFFFF', fontWeight: 800, text: 'Welcome to Acme Corp', width: 1000 },
      ],
    },
    exportUrl: '',
  },
  {
    _id: '507f1f77bcf86cd799439015',
    org: '507f1f77bcf86cd799439012',
    brandKit: DEMO_KIT,
    type: 'invoice',
    name: 'Invoice #001',
    data: {
      invoiceData: {
        gstin: '27AAAAA0000A1Z5',
        supplierGstin: '27AAAAA0000A1Z5',
        supplierName: 'Acme Corp',
        sellerUpiId: 'acme@okaxis',
        supplierStateCode: '27',
        placeOfSupplyCode: '27',
        gstRate: 18,
        hsnCodes: '8471',
        isGstEnabled: true,
        lineItems: [
          { description: 'Website Design', quantity: 1, rate: 25000 },
          { description: 'Logo Design', quantity: 2, rate: 5000 },
        ],
      },
    },
    exportUrl: '',
  },
  {
    _id: '507f1f77bcf86cd799439016',
    org: '507f1f77bcf86cd799439012',
    brandKit: DEMO_KIT,
    type: 'letterhead',
    name: 'Company Letterhead',
    data: {
      header: 'Acme Corp\n123 Business Street, Mumbai - 400001\n+91 98765 43210',
      body: 'Dear Sir/Madam,\n\nThis is to certify that...\n\nThank you,\nDemo User',
      footer: 'info@acme.demo | www.acme.demo',
    },
    exportUrl: '',
  },
];

// Look up an asset — works for both real (MongoDB) and demo (in-memory) users
async function findAssetForUser(req, assetId) {
  if (req.user && req.user.isDemo) {
    return demoStore.findDemoAsset(assetId);
  }
  // Real (DB) path — but if MongoDB is disconnected (server started without a
  // database), fall back to the demo store so export buttons still work.
  const mongoose = require('mongoose');
  if (mongoose.connection.readyState !== 1) {
    return demoStore.findDemoAsset(assetId);
  }
  return Asset.findOne({ _id: assetId, org: req.orgId }).populate('brandKit');
}

async function getInvoiceExportData(req, asset) {
  const data = asset.data || {};
  if (asset.type !== 'invoice') return data;
  const invoiceData = data.invoiceData || {};
  if (Object.prototype.hasOwnProperty.call(invoiceData, 'sellerUpiId')
    && Object.prototype.hasOwnProperty.call(invoiceData, 'supplierName')) return data;

  let seller = null;
  if (req.user?.isDemo) {
    seller = demoStore.getDemoOrg();
  } else {
    const mongoose = require('mongoose');
    if (mongoose.connection.readyState === 1) {
      seller = await Organization.findById(req.orgId).select('name sellerUpiId').lean();
    }
  }
  return {
    ...data,
    invoiceData: {
      ...invoiceData,
      supplierName: invoiceData.supplierName || seller?.name || '',
      sellerUpiId: invoiceData.sellerUpiId || seller?.sellerUpiId || '',
    },
  };
}

function getInvoicePaymentUri(invoiceData) {
  if (invoiceData.reversedByCreditNote) return null;
  const totals = calculateInvoiceTotals(invoiceData);
  const balance = Math.max(0, Math.round((totals.total - (Number(invoiceData.amountPaid) || 0) + Number.EPSILON) * 100) / 100);
  return createUpiPaymentUri({
    upiId: invoiceData.sellerUpiId,
    payeeName: invoiceData.supplierName,
    amount: balance,
    invoiceNumber: invoiceData.invoiceNumber,
  });
}

function createInvoiceQrBuffer(invoiceData) {
  const uri = getInvoicePaymentUri(invoiceData);
  return uri ? QRCode.toBuffer(uri, { type: 'png', errorCorrectionLevel: 'M', width: 180, margin: 1 }) : Promise.resolve(null);
}

function createInvoiceQrDataUrl(invoiceData) {
  const uri = getInvoicePaymentUri(invoiceData);
  return uri ? QRCode.toDataURL(uri, { errorCorrectionLevel: 'M', width: 180, margin: 1 }) : Promise.resolve('');
}

// Demo assets are plain objects (no .save()) — persist only when it's a real Mongo doc
async function saveAssetIfPossible(asset) {
  if (asset && typeof asset.save === 'function') {
    return asset.save();
  }
  return null;
}

// Demo users bypass the free-tier limit (they get a fixed export quota anyway)
async function checkExportLimit(orgId, isDemo) {
  if (isDemo) return true;
  const org = await Organization.findById(orgId);
  if (org && org.tier === 'free') {
    const thisMonth = new Date();
    thisMonth.setDate(1);
    thisMonth.setHours(0, 0, 0, 0);
    const exportCount = await ExportEvent.countDocuments({ org: orgId, createdAt: { $gte: thisMonth } });
    if (exportCount >= 10) {
      return false;
    }
  }
  return true;
}

async function recordExport(req, asset) {
  const mongoose = require('mongoose');
  if ((req.user && req.user.isDemo) || mongoose.connection.readyState !== 1 || !req.orgId || !asset?._id) return;
  try {
    await ExportEvent.create({
      org: req.orgId,
      asset: asset._id,
      user: req.user?._id,
      type: asset.type,
    });
  } catch (err) {
    console.error('Failed to record asset export:', err.message);
  }
}

/**
 * Upload a buffer to Cloudinary and return the secure URL.
 */
function uploadToCloudinary(buffer, folder, publicId) {
  return new Promise((resolve, reject) => {
    // Guard against a failed/corrupt cloudinary package load or missing creds.
    if (!cloudinary || !cloudinary.isConfigured || !cloudinary.isConfigured()) {
      return reject(new Error('Cloudinary is not configured'));
    }
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: `brandos/${folder}`,
        public_id: publicId,
        resource_type: 'auto',
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result.secure_url);
      }
    );
    const bufferStream = new PassThrough();
    bufferStream.end(buffer);
    bufferStream.pipe(uploadStream);
  });
}

/**
 * Generate a PDF buffer using PDFKit (no Chromium needed).
 */
function generatePdfBuffer(asset, kit, canvasData, elements) {
  return new Promise((resolve, reject) => {
    try {
      const chunks = [];
      const doc = new PDFDocument({
        size: 'A4',
        margins: { top: 40, right: 40, bottom: 40, left: 40 },
        info: { Title: asset.name, Author: 'BrandOS' },
      });

      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const bgColor = kit?.colors?.[0] || '#FFFFFF';
      const accentColor = kit?.colors?.[1] || '#1A1A1A';
      const headingFont = kit?.fonts?.heading || 'Helvetica-Bold';
      const bodyFont = kit?.fonts?.body || 'Helvetica';

      if (asset.type === 'invoice' || asset.type === 'credit-note') {
        const qrBufferPromise = asset.type === 'invoice'
          ? createInvoiceQrBuffer(canvasData.invoiceData || {})
          : Promise.resolve(null);
        qrBufferPromise.then((qrBuffer) => {
          buildInvoicePdf(doc, kit, elements, canvasData, bgColor, accentColor, headingFont, bodyFont, qrBuffer);
          doc.end();
        }).catch((error) => {
          doc.end();
          reject(error);
        });
        return;
      } else if (asset.type === 'delivery-challan') {
        buildDeliveryChallanPdf(doc, kit, canvasData, accentColor, headingFont, bodyFont);
      } else if (asset.type === 'purchase-order') {
        buildPurchaseOrderPdf(doc, kit, canvasData, accentColor, headingFont, bodyFont);
      } else if (asset.type === 'quotation' || asset.type === 'sales-order') {
        buildQuotationPdf(doc, kit, asset, canvasData, accentColor, headingFont, bodyFont);
      } else if (asset.type === 'letterhead') {
        buildLetterheadPdf(doc, kit, elements, canvasData, bgColor, accentColor, headingFont, bodyFont);
      } else {
        buildCardPdf(doc, kit, elements, canvasData, bgColor, accentColor, headingFont, bodyFont);
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

// POST /api/export/render-card — renders a card to PNG, uploads to Cloudinary
const renderCard = async (req, res, next) => {
  try {
    const { assetId } = req.body;
    if (!assetId) {
      res.status(400);
      throw new Error('assetId is required');
    }

    const asset = await findAssetForUser(req, assetId);
    if (!asset) {
      res.status(404);
      throw new Error('Asset not found');
    }

    const withinLimit = await checkExportLimit(req.orgId, !!(req.user && req.user.isDemo));
    if (!withinLimit) {
      res.status(403);
      throw new Error('Free tier limited to 10 exports per month. Upgrade to Pro for unlimited exports.');
    }

    const kit = asset.brandKit;
    const canvasData = asset.data || {};
    const dimensions = canvasData.dimensions || { width: 1200, height: 675 };
    const elements = canvasData.elements || [];

    const html = buildCardHtml(kit, elements, dimensions);

    let browser;
    try {
      const puppeteer = require('puppeteer');
      browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      });
      const page = await browser.newPage();
      await page.setContent(html, { waitUntil: 'networkidle0' });
      await page.setViewport({ width: dimensions.width, height: dimensions.height, deviceScaleFactor: 2 });

      const screenshot = await page.screenshot({ type: 'png' });
      const buffer = Buffer.from(screenshot);

      const publicId = `card-${asset._id}-${Date.now()}`;
      const exportUrl = await uploadToCloudinary(buffer, 'exports/cards', publicId);

      asset.exportUrl = exportUrl;
      await saveAssetIfPossible(asset);

      await recordExport(req, asset);
      res.json({ exportUrl, assetId: asset._id });
    } catch (puppeteerErr) {
      console.warn('Puppeteer render failed:', puppeteerErr.message);
      const placeholder = `https://placehold.co/${dimensions.width}x${dimensions.height}?text=Card:+${encodeURIComponent(asset.name)}&font=poppins`;
      asset.exportUrl = placeholder;
      await saveAssetIfPossible(asset);
      await recordExport(req, asset);
      res.json({
        exportUrl: placeholder,
        assetId: asset._id,
        note: 'Server-side rendering unavailable. Install Chromium for full card export.',
      });
    } finally {
      if (browser) await browser.close();
    }
  } catch (err) {
    next(err);
  }
};

// POST /api/export/render-pdf — renders any asset to PDF, uploads to Cloudinary
const renderPdf = async (req, res, next) => {
  try {
    const { assetId } = req.body;
    if (!assetId) {
      res.status(400);
      throw new Error('assetId is required');
    }

    const asset = await findAssetForUser(req, assetId);
    if (!asset) {
      res.status(404);
      throw new Error('Asset not found');
    }

    const withinLimit = await checkExportLimit(req.orgId, !!(req.user && req.user.isDemo));
    if (!withinLimit) {
      res.status(403);
      throw new Error('Free tier limited to 10 exports per month. Upgrade to Pro for unlimited exports.');
    }

    const kit = asset.brandKit;
    const canvasData = await getInvoiceExportData(req, asset);
    const elements = canvasData.elements || [];

    if (asset.type === 'quotation' || asset.type === 'sales-order' || asset.type === 'delivery-challan' || asset.type === 'purchase-order') {
      const pdfBuffer = await generatePdfBuffer(asset, kit, canvasData, elements);
      let exportUrl = null;
      if (cloudinary.isConfigured && cloudinary.isConfigured()) {
        try {
          exportUrl = await uploadToCloudinary(pdfBuffer, 'exports/pdfs', `${asset.type}-${asset._id}-${Date.now()}`);
        } catch (uploadErr) {
          console.warn('Cloudinary upload failed, using direct PDF download:', uploadErr.message);
        }
      }
      if (exportUrl) {
        asset.exportUrl = exportUrl;
        await saveAssetIfPossible(asset);
      }
      await recordExport(req, asset);
      return res.json({
        exportUrl,
        downloadUrl: exportUrl ? undefined : `/api/export/download/${asset._id}`,
        assetId: asset._id,
      });
    }

    let browser;
    try {
      const puppeteer = require('puppeteer');
      let html;
      if (asset.type === 'invoice' || asset.type === 'credit-note') {
        const qrDataUrl = asset.type === 'invoice'
          ? await createInvoiceQrDataUrl(canvasData.invoiceData || {})
          : '';
        html = buildInvoiceHtml(kit, elements, canvasData, qrDataUrl);
      } else {
        html = buildLetterheadHtml(kit, elements, canvasData);
      }

      if (!html || !html.trim()) {
        throw new Error('Failed to build HTML');
      }

      browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
        timeout: 60000,
      });

      const page = await browser.newPage();
      await page.setContent(html, { waitUntil: 'networkidle0', timeout: 60000 });
      await page.setViewport({ width: 1240, height: 1754, deviceScaleFactor: 2 });

      const pdfBuffer = await page.pdf({
        format: 'A4',
        printBackground: true,
        margin: { top: '10mm', right: '8mm', bottom: '10mm', left: '8mm' },
      });

      const publicId = `${asset.type}-${asset._id}-${Date.now()}`;
      const exportUrl = await uploadToCloudinary(Buffer.from(pdfBuffer), 'exports/pdfs', publicId);

      asset.exportUrl = exportUrl;
      await saveAssetIfPossible(asset);

      await recordExport(req, asset);
      res.json({ exportUrl, assetId: asset._id });
    } catch (puppeteerErr) {
      console.warn('Puppeteer PDF render failed, using PDFKit fallback:', puppeteerErr.message);
      try {
        const pdfBuffer = await generatePdfBuffer(asset, kit, canvasData, elements);

        // Try Cloudinary upload; if unavailable/misconfigured, stream the PDF
        // directly back to the client so the Export buttons always work.
        let exportUrl = null;
        if (cloudinary.isConfigured && cloudinary.isConfigured()) {
          try {
            const publicId = `${asset.type}-${asset._id}-${Date.now()}-pdfkit`;
            exportUrl = await uploadToCloudinary(pdfBuffer, 'exports/pdfs', publicId);
          } catch (uploadErr) {
            console.warn('Cloudinary upload failed, streaming PDF directly:', uploadErr.message);
          }
        }

        if (exportUrl) {
          asset.exportUrl = exportUrl;
          await saveAssetIfPossible(asset);
          await recordExport(req, asset);
          res.json({
            exportUrl,
            assetId: asset._id,
            note: 'Generated with PDFKit fallback (plain text, no rich styling)',
          });
        } else {
          // Cloudinary unavailable — return a download URL for the client to
          // hit. The /export/download/:assetId endpoint streams the buffer.
          res.json({
            downloadUrl: `/api/export/download/${asset._id}`,
            assetId: asset._id,
            note: 'Cloudinary is not configured — the PDF will be streamed directly as a download.',
          });
        }
      } catch (pdfkitErr) {
        console.error('PDFKit fallback also failed:', pdfkitErr.message);
        res.status(500);
        throw new Error('PDF export failed. Please try downloading instead.');
      }
    } finally {
      if (browser) await browser.close();
    }
  } catch (err) {
    next(err);
  }
};

// PDFKit only bundles standard AFM fonts. Custom Google fonts like
// 'Poppins' / 'Inter' are NOT available, and calling doc.font('Poppins')
// throws a synchronous error. Map unknown font names to safe built-ins.
const PDFKIT_SAFE_FONTS = [
  'Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique',
  'Times-Roman', 'Times-Bold', 'Times-Italic', 'Times-BoldItalic',
  'Courier', 'Courier-Bold', 'Courier-Oblique', 'Courier-BoldOblique',
  'Symbol', 'ZapfDingbats',
];

function safePdfFont(fontName, fallback) {
  if (!fontName) return fallback || 'Helvetica';
  if (PDFKIT_SAFE_FONTS.indexOf(fontName) !== -1) return fontName;


  // Map any custom brand font (Poppins, Inter, Montserrat…) to Helvetica
  if (fontName.toLowerCase().indexOf('bold') !== -1) return 'Helvetica-Bold';
  return 'Helvetica';
}

// GET /api/export/download/:assetId — streams PDF for download, uses Cloudinary if available
const downloadAsset = async (req, res, next) => {
  try {
    const { assetId } = req.params;
    if (!assetId) {
      res.status(400);
      throw new Error('assetId is required');
    }

    const asset = await findAssetForUser(req, assetId);
    if (!asset) {
      res.status(404);
      throw new Error('Asset not found');
    }

    const withinLimit = await checkExportLimit(req.orgId, !!(req.user && req.user.isDemo));
    if (!withinLimit) {
      res.status(403);
      throw new Error('Free tier limited to 10 exports per month. Upgrade to Pro for unlimited exports.');
    }

    const kit = asset.brandKit;
    const canvasData = await getInvoiceExportData(req, asset);
    const elements = canvasData.elements || [];

    // If there's already a Cloudinary export URL, proxy it through our server
    // (avoids CORS issues and keeps the Authorization header flow consistent)
    if (asset.type !== 'invoice' && asset.exportUrl && asset.exportUrl.startsWith('https://res.cloudinary.com/')) {
      try {
        const https = require('https');
        const safeName = asset.name.replace(/[^a-zA-Z0-9 _-]/g, '');
        const filename = encodeURIComponent(safeName) + '.pdf';
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}.pdf"; filename*=UTF-8''${filename}`);

        const proxyReq = https.get(asset.exportUrl, (proxyRes) => {
          if (proxyRes.statusCode === 200) {
            recordExport(req, asset);
            proxyRes.pipe(res);
          } else {
            res.status(502);
            res.json({ message: 'Failed to fetch exported file from Cloudinary' });
          }
        });
        proxyReq.on('error', (err) => {
          console.warn('Cloudinary proxy failed:', err.message);
          res.status(502);
          res.json({ message: 'Failed to fetch exported file from Cloudinary' });
        });
        return;
      } catch (proxyErr) {
        console.warn('Cloudinary proxy error:', proxyErr.message);
        // Fall through to PDFKit generation
      }
    }

    // Generate the full PDF buffer FIRST (catches font/PDFKit errors safely),
    // THEN send the response. This avoids "headers already sent" crashes.
    const pdfBuffer = await generatePdfBuffer(asset, kit, canvasData, elements);

    const safeName = asset.name.replace(/[^a-zA-Z0-9 _-]/g, '');
    const filename = encodeURIComponent(safeName) + '.pdf';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}.pdf"; filename*=UTF-8''${filename}`);
    res.setHeader('Content-Length', pdfBuffer.length);
    await recordExport(req, asset);
    res.end(pdfBuffer);

    // Also upload to Cloudinary asynchronously for future use
    uploadToCloudinary(pdfBuffer, 'exports/pdfs', `${asset.type}-${asset._id}-${Date.now()}`)
      .then((exportUrl) => {
        asset.exportUrl = exportUrl;
        return saveAssetIfPossible(asset).catch(() => {});
      })
      .catch((err) => console.warn('Cloudinary background upload failed:', err.message));
  } catch (err) {
    next(err);
  }
};

// ─── HTML Builders ──────────────────────────────────────────────────────

function buildCardHtml(kit, elements, dimensions) {
  const bgColor = kit.colors?.[0] || '#FFFFFF';
  const headingFont = kit.fonts?.heading || 'Poppins';
  const bodyFont = kit.fonts?.body || 'Inter';

  let bodyContent = '';
  for (const el of elements || []) {
    switch (el.type) {
      case 'text':
        bodyContent += `<div style="position:absolute;left:${el.left || 0}px;top:${el.top || 0}px;font-family:${el.fontFamily || headingFont};font-size:${el.fontSize || 32}px;color:${el.fill || '#000000'};font-weight:${el.fontWeight || 700};text-align:${el.textAlign || 'center'};width:${el.width || 'auto'};transform:rotate(${el.angle || 0}deg);">${el.text || ''}</div>`;
        break;
      case 'image':
        if (el.src) {
          bodyContent += `<img src="${el.src}" style="position:absolute;left:${el.left || 0}px;top:${el.top || 0}px;width:${el.width || 100}px;height:${el.height || 100}px;transform:rotate(${el.angle || 0}deg);" />`;
        }
        break;
      case 'rect':
        bodyContent += `<div style="position:absolute;left:${el.left || 0}px;top:${el.top || 0}px;width:${el.width || 100}px;height:${el.height || 100}px;background:${el.fill || bgColor};border-radius:${el.rx || 0}px;transform:rotate(${el.angle || 0}deg);"></div>`;
        break;
    }
  }

  return `<!DOCTYPE html><html><head><link href="https://fonts.googleapis.com/css2?family=${headingFont.replace(' ', '+')}:wght@400;700&family=${bodyFont.replace(' ', '+')}:wght@400;600&display=swap" rel="stylesheet"><style>*{margin:0;padding:0;box-sizing:border-box;}</style></head><body style="width:${dimensions.width}px;height:${dimensions.height}px;background:${bgColor};position:relative;overflow:hidden;font-family:${bodyFont},sans-serif;">${bodyContent}</body></html>`;
}

function buildLetterheadHtml(kit, elements, data) {
  const bgColor = kit.colors?.[0] || '#FFFFFF';
  const accentColor = kit.colors?.[1] || '#333333';
  const headingFont = kit.fonts?.heading || 'Poppins';
  const bodyFont = kit.fonts?.body || 'Inter';
  const companyName = (data && (data.companyName || data.header?.split('\n')[0])) || '';
  const addressLine = (data && (data.addressLine || data.header?.split('\n').slice(1).join('\n') || data.body)) || '';
  const contactInfo = (data && (data.contactInfo || data.body || data.footer)) || '';
  const footerNote = (data && (data.footerNote || data.footer)) || '';

  let bodyContent = '';

  if (!elements || elements.length === 0) {
    if (companyName) {
      bodyContent += `<div style="font-family:${headingFont};font-size:18px;font-weight:700;margin-bottom:24px;border-bottom:2px solid ${accentColor};padding-bottom:12px;white-space:pre-line;">${companyName}</div>`;
    }
    if (addressLine) {
      bodyContent += `<div style="font-family:${bodyFont};font-size:14px;line-height:1.8;white-space:pre-line;min-height:400px;">${addressLine}</div>`;
    }
    if (contactInfo) {
      bodyContent += `<div style="font-family:${bodyFont};font-size:12px;color:#666;margin-top:16px;white-space:pre-line;">${contactInfo}</div>`;
    }
    if (footerNote) {
      bodyContent += `<div style="font-family:${bodyFont};font-size:12px;color:#888;margin-top:48px;border-top:2px solid ${accentColor};padding-top:12px;white-space:pre-line;">${footerNote}</div>`;
    }
  } else {
    for (const el of elements || []) {
      switch (el.type) {
        case 'text':
          bodyContent += `<div style="position:absolute;left:${el.left || 0}px;top:${el.top || 0}px;font-family:${el.fontFamily || headingFont};font-size:${el.fontSize || 16}px;color:${el.fill || '#000000'};font-weight:${el.fontWeight || 400};line-height:1.5;width:${el.width || 'auto'};">${el.text || ''}</div>`;
          break;
        case 'image':
          if (el.src) {
            bodyContent += `<img src="${el.src}" style="position:absolute;left:${el.left || 0}px;top:${el.top || 0}px;width:${el.width || 150}px;height:${el.height || 60}px;" />`;
          }
          break;
        case 'line':
          bodyContent += `<div style="position:absolute;left:${el.left || 0}px;top:${el.top || 0}px;width:${el.width || 700}px;height:2px;background:${accentColor};"></div>`;
          break;
      }
    }
  }

  return `<!DOCTYPE html><html><head><link href="https://fonts.googleapis.com/css2?family=${headingFont.replace(' ', '+')}:wght@400;700&family=${bodyFont.replace(' ', '+')}:wght@400;600&display=swap" rel="stylesheet"><style>*{margin:0;padding:0;box-sizing:border-box;}</style></head><body style="width:1240px;min-height:1754px;background:${bgColor};font-family:${bodyFont},sans-serif;padding:60px;">${bodyContent}</body></html>`;
}

function buildInvoiceHtml(kit, elements, data, qrDataUrl = '') {
  const bgColor = kit.colors?.[0] || '#FFFFFF';
  const accentColor = kit.colors?.[1] || '#333333';
  const headingFont = kit.fonts?.heading || 'Poppins';
  const bodyFont = kit.fonts?.body || 'Inter';

  const invoiceData = data.invoiceData || {};
  const isCreditNote = invoiceData.documentType === 'credit-note';
  const lineItems = invoiceData.lineItems || [];
  const gstin = invoiceData.supplierGstin || invoiceData.gstin || '';
  const hsnCodes = invoiceData.hsnCodes || '';
  const customerName = invoiceData.customerName || '';
  const customerEmail = invoiceData.customerEmail || '';
  const customerAddress = invoiceData.customerAddress || '';
  const invoiceNumber = invoiceData.invoiceNumber || '';
  const creditNoteNumber = invoiceData.creditNoteNumber || '';
  const reversedByCreditNote = invoiceData.reversedByCreditNote || '';
  const amountPaid = Number(invoiceData.amountPaid) || 0;
  const paymentStatus = invoiceData.paymentStatus || 'unpaid';
  const totals = calculateInvoiceTotals(invoiceData);
  const { subtotal, discount, taxableSubtotal, cgst, sgst, igst, gstRate, taxType, total } = totals;
  let itemsHtml = '';
  lineItems.forEach((item, i) => {
    const amount = (item.quantity || 0) * (item.rate || 0);
    itemsHtml += `<tr>
      <td style="padding:8px;border-bottom:1px solid #ddd;text-align:center">${i + 1}</td>
      <td style="padding:8px;border-bottom:1px solid #ddd">${escapeHtml(item.description || '')}</td>
      ${hsnCodes ? `<td style="padding:8px;border-bottom:1px solid #ddd;text-align:center">${escapeHtml(hsnCodes)}</td>` : ''}
      <td style="padding:8px;border-bottom:1px solid #ddd;text-align:center">${item.quantity || 0}</td>
      <td style="padding:8px;border-bottom:1px solid #ddd;text-align:right">₹ ${(item.rate || 0).toFixed(2)}</td>
      <td style="padding:8px;border-bottom:1px solid #ddd;text-align:right">₹ ${amount.toFixed(2)}</td>
    </tr>`;
  });

  let bodyContent = '';
  for (const el of elements || []) {
    if (el.type === 'text') {
      bodyContent += `<div style="position:absolute;left:${el.left || 0}px;top:${el.top || 0}px;font-family:${el.fontFamily || headingFont};font-size:${el.fontSize || 16}px;color:${el.fill || '#000000'};font-weight:${el.fontWeight || 400};">${el.text || ''}</div>`;
    } else if (el.type === 'image' && el.src) {
      bodyContent += `<img src="${el.src}" style="position:absolute;left:${el.left || 0}px;top:${el.top || 0}px;width:${el.width || 150}px;height:${el.height || 60}px;" />`;
    }
  }

  return `<!DOCTYPE html>
<html><head>
  <link href="https://fonts.googleapis.com/css2?family=${headingFont.replace(' ', '+')}:wght@400;700&family=${bodyFont.replace(' ', '+')}:wght@400;600&display=swap" rel="stylesheet">
  <style>*{margin:0;padding:0;box-sizing:border-box;}</style>
</head><body style="
  width: 1240px;
  min-height: 1754px;
  background: ${bgColor};
  font-family: ${bodyFont}, sans-serif;
  padding: 40px 60px;
  position: relative;
">
  ${bodyContent}
  <h1 style="font-size:24px;margin-top:20px;">${isCreditNote ? 'CREDIT NOTE' : 'INVOICE'}</h1>
  <div style="margin-top:40px;">
    ${isCreditNote
    ? `<p style="font-size:14px;font-weight:700;margin-bottom:8px;">Credit note number: ${escapeHtml(creditNoteNumber)}</p><p style="font-size:12px;color:#666;">Original invoice: ${escapeHtml(invoiceData.originalInvoiceNumber || '')}</p><p style="font-size:12px;color:#666;">Reason: ${escapeHtml(invoiceData.creditNoteReason || '')}</p><p style="font-size:12px;color:#666;">Credit note date: ${escapeHtml(invoiceData.creditNoteDate || '')}</p>`
    : (invoiceNumber ? `<p style="font-size:14px;font-weight:700;margin-bottom:8px;">Invoice number: ${escapeHtml(invoiceNumber)}</p>` : '')}
    ${invoiceData.isGstEnabled !== false && gstin ? `<p style="font-size:12px;color:#666;margin-bottom:4px;">GSTIN: ${escapeHtml(gstin)}</p>` : ''}
    ${invoiceData.supplierStateCode ? `<p style="font-size:12px;color:#666;">Supplier state code: ${escapeHtml(invoiceData.supplierStateCode)} · Place of supply: ${escapeHtml(invoiceData.placeOfSupplyCode || '')}</p>` : ''}
    ${customerName || customerEmail || customerAddress ? `<div style="font-size:13px;line-height:1.6;margin:14px 0;"><strong>Bill to: ${escapeHtml(customerName)}</strong><br>${escapeHtml(customerEmail)}<br>${escapeHtml(customerAddress).replace(/\n/g, '<br>')}</div>` : ''}
    <table style="width:100%;border-collapse:collapse;margin-top:20px;">
      <thead>
        <tr style="background:${accentColor};color:#fff;">
          <th style="padding:10px;text-align:center">#</th>
          <th style="padding:10px;text-align:left">Description</th>
          ${hsnCodes ? '<th style="padding:10px;text-align:center">HSN</th>' : ''}
          <th style="padding:10px;text-align:center">Qty</th>
          <th style="padding:10px;text-align:right">Rate</th>
          <th style="padding:10px;text-align:right">Amount</th>
        </tr>
      </thead>
      <tbody>
        ${itemsHtml || '<tr><td colspan="6" style="padding:20px;text-align:center;color:#999">No items added</td></tr>'}
      </tbody>
    </table>
    <div style="margin-top:20px;text-align:right;font-size:16px;">
      <p>Subtotal: ₹ ${subtotal.toFixed(2)}</p>
      ${discount > 0 ? `<p>Discount (${invoiceData.discountPercent}%): -₹ ${discount.toFixed(2)}</p><p>Taxable amount: ₹ ${taxableSubtotal.toFixed(2)}</p>` : ''}
      ${taxType === 'igst' ? `<p>IGST (${gstRate}%): ₹ ${igst.toFixed(2)}</p>` : ''}
      ${taxType === 'cgst-sgst' ? `<p>CGST (${gstRate / 2}%): ₹ ${cgst.toFixed(2)}</p><p>SGST (${gstRate / 2}%): ₹ ${sgst.toFixed(2)}</p>` : ''}
      ${reversedByCreditNote ? `<p>Reversed by credit note: ${escapeHtml(reversedByCreditNote)}</p>` : (!isCreditNote ? `<p>Payment status: ${escapeHtml(paymentStatus)}</p><p>Amount paid: ₹ ${amountPaid.toFixed(2)}</p><p>Balance due: ₹ ${Math.max(0, total - amountPaid).toFixed(2)}</p>` : '')}
      ${!isCreditNote && !reversedByCreditNote && qrDataUrl ? `<div style="margin-top:16px;text-align:right;"><img src="${qrDataUrl}" alt="UPI payment QR code" width="120" height="120"><p>Scan with a UPI app to pay</p></div>` : ''}
      <p style="font-size:20px;font-weight:700;margin-top:8px;color:${accentColor};">${isCreditNote ? 'Total credit' : 'Total'}: ₹ ${total.toFixed(2)}</p>
      <p style="margin-top:6px;text-align:left;font-size:12px;">Amount in words: ${escapeHtml(amountInIndianWords(total))}</p>
    </div>
  </div>
</body></html>`;
}

// ─── PDF Builder Functions (PDFKit) ──────────────────────────────────────

/**
 * Build an invoice PDF using PDFKit.
 * Uses safePdfFont() so custom brand fonts (Poppins/Inter) don't crash PDFKit.
 */
function buildInvoicePdf(doc, kit, elements, data, bgColor, accentColor, headingFont, bodyFont, qrBuffer) {
  const invoiceData = data.invoiceData || {};
  const isCreditNote = invoiceData.documentType === 'credit-note';
  const lineItems = invoiceData.lineItems || [];
  const gstin = invoiceData.supplierGstin || invoiceData.gstin || '';
  const customerName = invoiceData.customerName || '';
  const customerEmail = invoiceData.customerEmail || '';
  const customerAddress = invoiceData.customerAddress || '';
  const invoiceNumber = invoiceData.invoiceNumber || '';
  const reversedByCreditNote = invoiceData.reversedByCreditNote || '';
  const amountPaid = Number(invoiceData.amountPaid) || 0;
  const paymentStatus = invoiceData.paymentStatus || 'unpaid';
  const totals = calculateInvoiceTotals(invoiceData);
  const { subtotal, discount, taxableSubtotal, cgst, sgst, igst, gstRate, taxType, total } = totals;
  const hFont = safePdfFont(headingFont, 'Helvetica-Bold');
  const bFont = safePdfFont(bodyFont, 'Helvetica');

  doc.fontSize(24).font(hFont).fillColor('#000').text(isCreditNote ? 'CREDIT NOTE' : 'INVOICE', { align: 'center' });
  doc.moveDown(0.5);
  if (isCreditNote) {
    doc.fontSize(11).font(hFont).fillColor('#444').text(`Credit note number: ${invoiceData.creditNoteNumber || ''}`, { align: 'center' });
    doc.moveDown(0.3);
    doc.fontSize(9).font(bFont).fillColor('#666').text(`Original invoice: ${invoiceData.originalInvoiceNumber || ''}`);
    doc.text(`Reason: ${invoiceData.creditNoteReason || ''}`);
    doc.text(`Credit note date: ${invoiceData.creditNoteDate || ''}`);
    doc.moveDown(0.3);
  } else if (invoiceNumber) {
    doc.fontSize(11).font(hFont).fillColor('#444').text(`Invoice number: ${invoiceNumber}`, { align: 'center' });
    doc.moveDown(0.3);
  }

  if (gstin && invoiceData.isGstEnabled !== false) {
    doc.fontSize(10).font(bFont).fillColor('#666').text(`GSTIN: ${gstin}`, { align: 'center' });
    doc.moveDown(0.3);
  }
  if (invoiceData.supplierStateCode) {
    doc.fontSize(9).font(bFont).fillColor('#666')
      .text(`Supplier state: ${invoiceData.supplierStateCode}  |  Place of supply: ${invoiceData.placeOfSupplyCode || ''}`);
    doc.moveDown(0.3);
  }

  if (customerName || customerEmail || customerAddress) {
    doc.moveDown(0.5).fontSize(10).font(hFont).fillColor('#222').text('Bill to');
    doc.fontSize(10).font(bFont).fillColor('#444');
    if (customerName) doc.text(customerName);
    if (customerEmail) doc.text(customerEmail);
    if (customerAddress) doc.text(customerAddress);
  }

  doc.moveDown(1);
  doc.fontSize(10).font(hFont).fillColor('#fff');
  doc.rect(doc.x, doc.y, 500, 20).fill(accentColor);

  const colX = [40, 110, 280, 340, 410];
  const headers = ['#', 'Description', 'Qty', 'Rate', 'Amount'];
  doc.fillColor('#fff');
  headers.forEach((h, i) => {
    doc.text(h, colX[i], doc.y - 15, { width: 80, align: i >= 2 ? 'right' : 'left' });
  });
  doc.moveDown(1);

  doc.fontSize(10).font(bFont).fillColor('#000');
  lineItems.forEach((item, i) => {
    const amount = (item.quantity || 0) * (item.rate || 0);
    const y = doc.y;
    doc.text(String(i + 1), colX[0], y);
    doc.text(item.description || '', colX[1], y, { width: 160 });
    doc.text(String(item.quantity || 0), colX[2], y, { width: 60, align: 'right' });
    doc.text(`₹${(item.rate || 0).toFixed(2)}`, colX[3], y, { width: 70, align: 'right' });
    doc.text(`₹${amount.toFixed(2)}`, colX[4], y, { width: 70, align: 'right' });
    doc.moveDown(1.2);
  });

  doc.moveDown(1);
  doc.fontSize(11).font(bFont);
  doc.text(`Subtotal: ₹${subtotal.toFixed(2)}`, { align: 'right' });
  if (discount > 0) {
    doc.text(`Discount (${invoiceData.discountPercent}%): -₹${discount.toFixed(2)}`, { align: 'right' });
    doc.text(`Taxable amount: ₹${taxableSubtotal.toFixed(2)}`, { align: 'right' });
  }
  if (taxType === 'igst') doc.text(`IGST (${gstRate}%): ₹${igst.toFixed(2)}`, { align: 'right' });
  if (taxType === 'cgst-sgst') {
    doc.text(`CGST (${gstRate / 2}%): ₹${cgst.toFixed(2)}`, { align: 'right' });
    doc.text(`SGST (${gstRate / 2}%): ₹${sgst.toFixed(2)}`, { align: 'right' });
  }
  if (reversedByCreditNote) {
    doc.fontSize(10).font(bFont).fillColor('#444')
      .text(`Reversed by credit note: ${reversedByCreditNote}`, { align: 'right' });
  } else if (!isCreditNote) {
    doc.fontSize(10).font(bFont).fillColor('#444');
    doc.text(`Payment status: ${paymentStatus}`, { align: 'right' });
    doc.text(`Amount paid: ₹${amountPaid.toFixed(2)}`, { align: 'right' });
    doc.text(`Balance due: ₹${Math.max(0, total - amountPaid).toFixed(2)}`, { align: 'right' });
  }
  if (!isCreditNote && !reversedByCreditNote && qrBuffer) {
    if (doc.y > doc.page.height - doc.page.margins.bottom - 125) doc.addPage();
    const qrY = doc.y + 10;
    doc.image(qrBuffer, 40, qrY, { width: 100, height: 100 });
    doc.fontSize(9).fillColor('#444').text('Scan with a UPI app to pay the outstanding balance.', 150, qrY + 35, { width: 360 });
    doc.y = qrY + 110;
  }
  doc.fontSize(16).font(hFont).fillColor(accentColor);
  doc.text(`${isCreditNote ? 'Total credit' : 'Total'}: ₹${total.toFixed(2)}`, { align: 'right' });
  doc.moveDown(0.4).fontSize(9).font(bFont).fillColor('#444')
    .text(`Amount in words: ${amountInIndianWords(total)}`);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[character]));
}

function buildQuotationPdf(doc, kit, asset, data, accentColor, headingFont, bodyFont) {
  const quote = data.quoteData || {};
  const hFont = safePdfFont(headingFont, 'Helvetica-Bold');
  const bFont = safePdfFont(bodyFont, 'Helvetica');
  const subtotal = (quote.lineItems || []).reduce((sum, item) => sum + item.quantity * item.rate, 0);
  const discount = subtotal * ((quote.discountPercent || 0) / 100);
  const total = subtotal - discount;
  const title = asset.type === 'sales-order' ? 'SALES ORDER' : 'QUOTATION';
  const formatCurrency = (amount) => `INR ${amount.toFixed(2)}`;

  doc.fontSize(22).font(hFont).fillColor(accentColor).text(title, { align: 'right' });
  doc.moveDown(0.7);
  doc.fontSize(12).font(hFont).fillColor('#111').text(kit?.name || 'BrandOS');
  doc.fontSize(10).font(bFont).fillColor('#444').text(`Customer: ${quote.customerName || ''}`);
  if (quote.customerEmail) doc.text(`Email: ${quote.customerEmail}`);
  if (quote.customerAddress) doc.text(`Address: ${quote.customerAddress}`);
  doc.moveDown(0.5);
  doc.text(`Date: ${quote.issueDate || ''}`);
  if (asset.type === 'quotation') doc.text(`Valid until: ${quote.validUntil || ''}`);
  doc.moveDown(1);

  const columns = { number: 42, description: 76, quantity: 345, rate: 410, amount: 490 };
  const headerY = doc.y;
  doc.rect(40, headerY, 515, 22).fill(accentColor);
  doc.fontSize(9).font(hFont).fillColor('#fff');
  doc.text('#', columns.number, headerY + 6, { width: 24 });
  doc.text('Description', columns.description, headerY + 6, { width: 255 });
  doc.text('Qty', columns.quantity, headerY + 6, { width: 45, align: 'right' });
  doc.text('Rate', columns.rate, headerY + 6, { width: 65, align: 'right' });
  doc.text('Amount', columns.amount, headerY + 6, { width: 65, align: 'right' });
  doc.y = headerY + 30;
  doc.fontSize(9).font(bFont).fillColor('#111');
  (quote.lineItems || []).forEach((item, index) => {
    const rowY = doc.y;
    doc.text(String(index + 1), columns.number, rowY, { width: 24 });
    doc.text(item.description, columns.description, rowY, { width: 250 });
    doc.text(String(item.quantity), columns.quantity, rowY, { width: 45, align: 'right' });
    doc.text(formatCurrency(item.rate), columns.rate, rowY, { width: 65, align: 'right' });
    doc.text(formatCurrency(item.quantity * item.rate), columns.amount, rowY, { width: 65, align: 'right' });
    doc.moveDown(1.5);
    doc.moveTo(40, doc.y).lineTo(555, doc.y).strokeColor('#ddd').stroke();
    doc.moveDown(0.4);
  });

  doc.moveDown(0.5);
  doc.fontSize(10).font(bFont).fillColor('#111').text(`Subtotal: ${formatCurrency(subtotal)}`, { align: 'right' });
  if (discount > 0) doc.text(`Discount (${quote.discountPercent}%): -${formatCurrency(discount)}`, { align: 'right' });
  doc.fontSize(14).font(hFont).fillColor(accentColor).text(`Total: ${formatCurrency(total)}`, { align: 'right' });
  if (quote.terms) {
    doc.moveDown(1.5);
    doc.fontSize(10).font(hFont).fillColor('#111').text('Terms and conditions');
    doc.fontSize(9).font(bFont).fillColor('#444').text(quote.terms, { width: 515 });
  }
}

function buildDeliveryChallanPdf(doc, kit, data, accentColor, headingFont, bodyFont) {
  const challan = data.deliveryChallan || {};
  const hFont = safePdfFont(headingFont, 'Helvetica-Bold');
  const bFont = safePdfFont(bodyFont, 'Helvetica');
  const reasonLabels = {
    sale: 'Sale',
    sample: 'Sample',
    job_work: 'Job work',
    repair: 'Repair',
    stock_transfer: 'Stock transfer',
    other: 'Other',
  };
  const columns = { number: 42, description: 72, hsn: 330, quantity: 420, unit: 500 };

  const drawTableHeader = () => {
    const headerY = doc.y;
    doc.rect(40, headerY, 515, 22).fill(accentColor);
    doc.fontSize(9).font(hFont).fillColor('#fff');
    doc.text('#', columns.number, headerY + 6, { width: 24 });
    doc.text('Description', columns.description, headerY + 6, { width: 245 });
    doc.text('HSN', columns.hsn, headerY + 6, { width: 65, align: 'right' });
    doc.text('Qty', columns.quantity, headerY + 6, { width: 45, align: 'right' });
    doc.text('Unit', columns.unit, headerY + 6, { width: 50, align: 'right' });
    doc.y = headerY + 30;
  };

  doc.fontSize(22).font(hFont).fillColor(accentColor).text('DELIVERY CHALLAN', { align: 'center' });
  doc.moveDown(0.35);
  doc.fontSize(9).font(bFont).fillColor('#666').text('Goods movement document · Not a tax invoice', { align: 'center' });
  doc.moveDown(1);
  doc.fontSize(10).font(hFont).fillColor('#111').text(`Challan number: ${challan.challanNumber || ''}`);
  doc.fontSize(9).font(bFont).fillColor('#444').text(`Challan date: ${challan.issueDate || ''}`);
  doc.moveDown(0.6);

  doc.fontSize(11).font(hFont).fillColor('#111').text(challan.senderName || kit?.name || 'Sender');
  if (challan.senderAddress) doc.fontSize(9).font(bFont).fillColor('#444').text(challan.senderAddress);
  doc.moveDown(0.6);
  doc.fontSize(9).font(hFont).fillColor('#111').text('Deliver to');
  doc.fontSize(10).font(bFont).fillColor('#444').text(challan.recipientName || '');
  if (challan.recipientAddress) doc.text(challan.recipientAddress);
  if (challan.recipientGstin) doc.text(`GSTIN: ${challan.recipientGstin}`);
  doc.moveDown(0.6);
  doc.text(`Reason for movement: ${reasonLabels[challan.reason] || challan.reason || ''}`);
  if (challan.referenceNumber) doc.text(`Reference: ${challan.referenceNumber}`);
  if (challan.transporterName) doc.text(`Transporter: ${challan.transporterName}`);
  if (challan.vehicleNumber) doc.text(`Vehicle number: ${challan.vehicleNumber}`);
  if (challan.transportDocumentNumber) doc.text(`Transport document: ${challan.transportDocumentNumber}`);
  doc.moveDown(0.8);

  drawTableHeader();
  doc.fontSize(9).font(bFont).fillColor('#111');
  (challan.lineItems || []).forEach((item, index) => {
    const descriptionHeight = doc.heightOfString(item.description || '', { width: 245 });
    const rowHeight = Math.max(28, descriptionHeight + 10);
    if (doc.y + rowHeight > 745) {
      doc.addPage();
      drawTableHeader();
      doc.fontSize(9).font(bFont).fillColor('#111');
    }
    const rowY = doc.y;
    doc.text(String(index + 1), columns.number, rowY, { width: 24 });
    doc.text(item.description || '', columns.description, rowY, { width: 245 });
    doc.text(item.hsnCode || '—', columns.hsn, rowY, { width: 65, align: 'right' });
    doc.text(String(item.quantity), columns.quantity, rowY, { width: 45, align: 'right' });
    doc.text(item.unit || '—', columns.unit, rowY, { width: 50, align: 'right' });
    doc.y = rowY + rowHeight;
    doc.moveTo(40, doc.y).lineTo(555, doc.y).strokeColor('#ddd').stroke();
    doc.moveDown(0.35);
  });

  if (challan.terms) {
    doc.moveDown(0.8);
    doc.fontSize(9).font(hFont).fillColor('#111').text('Notes');
    doc.fontSize(9).font(bFont).fillColor('#444').text(challan.terms, { width: 515 });
  }
  doc.moveDown(2);
  if (doc.y > 720) doc.addPage();
  const signatureY = doc.y;
  doc.fontSize(9).font(bFont).fillColor('#444');
  doc.text('Prepared by: ____________________', 40, signatureY, { width: 240 });
  doc.text('Received by: ____________________', 315, signatureY, { width: 240, align: 'right' });
}

function buildPurchaseOrderPdf(doc, kit, data, accentColor, headingFont, bodyFont) {
  const po = data.purchaseOrder || {};
  const hFont = safePdfFont(headingFont, 'Helvetica-Bold');
  const bFont = safePdfFont(bodyFont, 'Helvetica');
  const subtotal = (po.lineItems || []).reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.rate) || 0), 0);
  const discount = subtotal * (Number(po.discountPercent) || 0) / 100;
  const total = subtotal - discount;
  const formatCurrency = (amount) => `INR ${amount.toFixed(2)}`;

  doc.fontSize(22).font(hFont).fillColor(accentColor).text('PURCHASE ORDER', { align: 'right' });
  doc.moveDown(0.5);
  doc.fontSize(12).font(hFont).fillColor('#111').text(po.poNumber || 'Purchase order');
  doc.fontSize(10).font(bFont).fillColor('#444').text(`Date: ${po.issueDate || ''}`);
  if (po.expectedDate) doc.text(`Expected: ${po.expectedDate}`);
  doc.moveDown(0.8);
  doc.fontSize(10).font(hFont).fillColor('#111').text('Vendor');
  doc.fontSize(10).font(bFont).fillColor('#444').text(po.vendorName || '');
  if (po.vendorEmail) doc.text(po.vendorEmail);
  if (po.vendorAddress) doc.text(po.vendorAddress);
  if (po.shipTo) {
    doc.moveDown(0.5);
    doc.font(hFont).text('Ship to');
    doc.font(bFont).text(po.shipTo);
  }
  doc.moveDown(1);

  const columns = { number: 42, description: 72, hsn: 315, quantity: 385, unit: 445, rate: 490, amount: 540 };
  const headerY = doc.y;
  doc.rect(40, headerY, 515, 22).fill(accentColor);
  doc.fontSize(8).font(hFont).fillColor('#fff');
  doc.text('#', columns.number, headerY + 6, { width: 22 });
  doc.text('Description', columns.description, headerY + 6, { width: 235 });
  doc.text('HSN', columns.hsn, headerY + 6, { width: 60, align: 'right' });
  doc.text('Qty', columns.quantity, headerY + 6, { width: 45, align: 'right' });
  doc.text('Unit', columns.unit, headerY + 6, { width: 40, align: 'right' });
  doc.text('Rate', columns.rate, headerY + 6, { width: 45, align: 'right' });
  doc.text('Amount', columns.amount, headerY + 6, { width: 15, align: 'right' });
  doc.y = headerY + 30;

  doc.fontSize(8).font(bFont).fillColor('#111');
  (po.lineItems || []).forEach((item, index) => {
    const rowY = doc.y;
    doc.text(String(index + 1), columns.number, rowY, { width: 22 });
    doc.text(item.description || '', columns.description, rowY, { width: 230 });
    doc.text(item.hsnCode || '—', columns.hsn, rowY, { width: 60, align: 'right' });
    doc.text(String(item.quantity), columns.quantity, rowY, { width: 45, align: 'right' });
    doc.text(item.unit || '—', columns.unit, rowY, { width: 40, align: 'right' });
    doc.text(formatCurrency(item.rate), columns.rate, rowY, { width: 45, align: 'right' });
    doc.text(formatCurrency(item.quantity * item.rate), 540, rowY, { width: 15, align: 'right' });
    doc.moveDown(1.5);
    doc.moveTo(40, doc.y).lineTo(555, doc.y).strokeColor('#ddd').stroke();
    doc.moveDown(0.4);
  });

  doc.moveDown(0.5);
  doc.fontSize(10).font(bFont).fillColor('#111').text(`Subtotal: ${formatCurrency(subtotal)}`, { align: 'right' });
  if (discount > 0) doc.text(`Discount (${po.discountPercent}%): -${formatCurrency(discount)}`, { align: 'right' });
  doc.fontSize(14).font(hFont).fillColor(accentColor).text(`Total: ${formatCurrency(total)}`, { align: 'right' });
  if (po.terms) {
    doc.moveDown(1.2);
    doc.fontSize(10).font(hFont).fillColor('#111').text('Terms and conditions');
    doc.fontSize(9).font(bFont).fillColor('#444').text(po.terms, { width: 515 });
  }
  doc.moveDown(1);
  doc.fontSize(9).font(bFont).fillColor('#444').text(`Status: ${(po.status || 'draft').toUpperCase()}`);
}

/**
 * Build a letterhead PDF using PDFKit.
 */
function buildLetterheadPdf(doc, kit, elements, data, bgColor, accentColor, headingFont, bodyFont) {
  const companyName = (data && (data.companyName || data.header?.split('\n')[0])) || '';
  const addressLine = (data && (data.addressLine || data.header?.split('\n').slice(1).join('\n') || data.body)) || '';
  const contactInfo = (data && (data.contactInfo || data.body || data.footer)) || '';
  const footerNote = (data && (data.footerNote || data.footer)) || '';
  const hFont = safePdfFont(headingFont, 'Helvetica-Bold');
  const bFont = safePdfFont(bodyFont, 'Helvetica');

  if (companyName) {
    doc.fontSize(16).font(hFont).fillColor('#000');
    doc.text(companyName, { align: 'left' });
    doc.moveDown(0.5);
    doc.moveTo(doc.x, doc.y).lineTo(doc.x + 500, doc.y).strokeColor(accentColor).stroke();
    doc.moveDown(1);
  }

  if (addressLine) {
    doc.fontSize(12).font(bFont).fillColor('#000');
    doc.text(addressLine, { align: 'left', lineGap: 6 });
  }

  if (contactInfo) {
    doc.moveDown(0.5);
    doc.fontSize(10).font(bFont).fillColor('#666');
    doc.text(contactInfo, { align: 'left', lineGap: 4 });
  }

  if (footerNote) {
    doc.moveDown(3);
    doc.moveTo(doc.x, doc.y).lineTo(doc.x + 500, doc.y).strokeColor(accentColor).stroke();
    doc.moveDown(0.5);
    doc.fontSize(10).font(bFont).fillColor('#888');
    doc.text(footerNote, { align: 'center' });
  }
}

/**
 * Build a simplified card PDF using PDFKit.
 */
function buildCardPdf(doc, kit, elements, data, bgColor, accentColor, headingFont, bodyFont) {
  const hFont = safePdfFont(headingFont, 'Helvetica-Bold');
  const bFont = safePdfFont(bodyFont, 'Helvetica');

  doc.fontSize(24).font(hFont).fillColor(accentColor);
  doc.text('BrandOS Card Export', { align: 'center' });
  doc.moveDown(1);

  doc.fontSize(12).font(bFont).fillColor('#000');
  if (elements && elements.length > 0) {
    elements.forEach((el) => {
      if (el.type === 'text') {
        const elFont = safePdfFont(el.fontFamily || headingFont, 'Helvetica');
        doc.fontSize(el.fontSize || 16).font(elFont).fillColor(el.fill || '#000');
        doc.text(el.text || '', { align: 'center' });
        doc.moveDown(0.5);
      }
    });
  } else {
    doc.text('Card content not available for direct PDF export.', { align: 'center' });
    doc.moveDown(0.5);
    doc.fontSize(10).fillColor('#888');
    doc.text('Use the "Export" button for a full rendered version.', { align: 'center' });
  }
}

/**
 * GET /api/export/fetch?url=... — proxies an exported file (e.g. Cloudinary URL)
 * through our server so the client can download it as a blob without CORS issues.
 * Only allows Cloudinary URLs to prevent SSRF.
 */
const fetchExportedFile = async (req, res, next) => {
  try {
    const { url } = req.query;
    if (!url) {
      return res.status(400).json({ message: 'url query param is required' });
    }

    // Only allow Cloudinary URLs to prevent SSRF
    const isCloudinary = url.startsWith('https://res.cloudinary.com/');
const isPlaceholder =
  req.user?.isDemo &&
  url.startsWith('https://placehold.co/');

if (!isCloudinary && !isPlaceholder) {
  return res.status(400).json({
    message: 'Only approved image hosts are allowed'
  });
}

    const https = require('https');
    const proxyReq = https.get(url, (proxyRes) => {
      if (proxyRes.statusCode === 200) {
        // Forward content-type and content-disposition if present
        if (proxyRes.headers['content-type']) {
          res.setHeader('Content-Type', proxyRes.headers['content-type']);
        }
        proxyRes.pipe(res);
      } else {
        res.status(proxyRes.statusCode || 502);
        res.json({ message: 'Failed to fetch file from Cloudinary' });
      }
    });

    proxyReq.on('error', (err) => {
      console.warn('Cloudinary fetch proxy failed:', err.message);
      if (!res.headersSent) {
        res.status(502);
        res.json({ message: 'Failed to fetch file from Cloudinary' });
      }
    });
  } catch (err) {
    next(err);
  }
};

module.exports = { renderCard, renderPdf, downloadAsset, fetchExportedFile, generatePdfBuffer, buildInvoiceHtml };

