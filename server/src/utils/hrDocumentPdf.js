const PDFDocument = require('pdfkit');
const https = require('https');

const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const allowedLogoHosts = new Set(['res.cloudinary.com']);

function validColor(color, fallback) {
  return typeof color === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(color) ? color : fallback;
}

function downloadBrandLogo(url, allowDemoHost) {
  if (!url) return Promise.resolve(null);
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return Promise.reject(new Error('The active brand kit logo URL is invalid.'));
  }

  const allowed = allowedLogoHosts.has(parsed.hostname) || (allowDemoHost && parsed.hostname === 'placehold.co');
  if (parsed.protocol !== 'https:' || !allowed || parsed.username || parsed.password) {
    return Promise.reject(new Error('The active brand kit logo must use an approved HTTPS image host.'));
  }

  return new Promise((resolve, reject) => {
    const request = https.get(parsed, (response) => {
      if (response.statusCode !== 200) {
        response.resume();
        reject(new Error('The active brand kit logo could not be downloaded.'));
        return;
      }

      const contentType = String(response.headers['content-type'] || '').split(';')[0].toLowerCase();
      if (!['image/png', 'image/jpeg'].includes(contentType)) {
        response.resume();
        reject(new Error('The active brand kit logo must be a PNG or JPEG image.'));
        return;
      }

      const declaredLength = Number(response.headers['content-length'] || 0);
      if (declaredLength > MAX_LOGO_BYTES) {
        response.destroy();
        reject(new Error('The active brand kit logo exceeds the 2 MB limit.'));
        return;
      }

      const chunks = [];
      let totalBytes = 0;
      response.on('data', (chunk) => {
        totalBytes += chunk.length;
        if (totalBytes > MAX_LOGO_BYTES) {
          response.destroy(new Error('The active brand kit logo exceeds the 2 MB limit.'));
          return;
        }
        chunks.push(chunk);
      });
      response.on('end', () => resolve(Buffer.concat(chunks)));
      response.on('error', reject);
    });

    request.setTimeout(5000, () => request.destroy(new Error('Timed out downloading the brand kit logo.')));
    request.on('error', reject);
  });
}

function safeFont(fontName, fallback) {
  const name = String(fontName || '').toLowerCase();
  if (name.includes('times')) return name.includes('bold') ? 'Times-Bold' : 'Times-Roman';
  if (name.includes('courier')) return name.includes('bold') ? 'Courier-Bold' : 'Courier';
  return fallback;
}

function drawHeader(doc, brandKit, organization, letterhead, logoBuffer, accentColor, headingFont, bodyFont) {
  const left = doc.page.margins.left;
  const right = doc.page.width - doc.page.margins.right;
  const companyName = letterhead?.companyName || letterhead?.header?.split('\n')[0] || organization?.name || '';
  const address = letterhead?.addressLine || letterhead?.header?.split('\n').slice(1).join('\n') || '';
  const contact = letterhead?.contactInfo || letterhead?.footer || '';

  doc.save();
  doc.rect(0, 0, doc.page.width, 8).fill(accentColor);

  let textX = left;
  if (logoBuffer) {
    doc.image(logoBuffer, left, 24, { fit: [100, 42] });
    textX = left + 116;
  }
  doc.font(headingFont).fontSize(15).fillColor('#171717').text(companyName, textX, 28, {
    width: right - textX,
    lineBreak: false,
  });
  if (address) {
    doc.font(bodyFont).fontSize(8).fillColor('#555').text(address, textX, 49, {
      width: right - textX,
      height: 22,
      ellipsis: true,
    });
  }
  if (contact) {
    doc.font(bodyFont).fontSize(8).fillColor('#555').text(contact, textX, 72, {
      width: right - textX,
      height: 12,
      ellipsis: true,
    });
  }
  doc.moveTo(left, 94).lineTo(right, 94).lineWidth(1.5).strokeColor(accentColor).stroke();
  doc.restore();
  doc.y = 112;
}

async function buildHrDocumentPdfBuffer({ document, organization, brandKit, letterhead, allowDemoHost = false }) {
  const logoBuffer = await downloadBrandLogo(brandKit.logoUrl, allowDemoHost);
  const primaryColor = validColor(brandKit.colors?.[0], '#ffffff');
  const accentColor = validColor(brandKit.colors?.[1], validColor(brandKit.colors?.[0], '#ff4d4d'));
  const headingFont = safeFont(brandKit.fonts?.heading, 'Helvetica-Bold');
  const bodyFont = safeFont(brandKit.fonts?.body, 'Helvetica');

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margins: { top: 112, right: 56, bottom: 62, left: 56 }, bufferPages: true });
    const chunks = [];
    doc.info.Title = document.title;
    doc.info.Author = organization.name;
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('error', reject);
    doc.on('end', () => resolve(Buffer.concat(chunks)));

    doc.on('pageAdded', () => drawHeader(doc, brandKit, organization, letterhead, logoBuffer, accentColor, headingFont, bodyFont));
    drawHeader(doc, brandKit, organization, letterhead, logoBuffer, accentColor, headingFont, bodyFont);

    doc.fillColor(primaryColor).rect(0, 105, doc.page.width, 7).fill();
    doc.y = 126;
    doc.font(headingFont).fontSize(20).fillColor('#171717').text(document.title, { align: 'center' });
    doc.moveDown(0.35);
    doc.font(bodyFont).fontSize(10).fillColor('#555').text(`Issued ${document.fields.issue_date}`, { align: 'center' });
    doc.moveDown(1.6);
    doc.font(bodyFont).fontSize(11).fillColor('#171717').text(document.renderedBody, {
      align: 'left',
      lineGap: 5,
      paragraphGap: 9,
    });

    const pages = doc.bufferedPageRange();
    for (let index = 0; index < pages.count; index += 1) {
      doc.switchToPage(pages.start + index);
      const y = doc.page.height - 44;
      doc.moveTo(doc.page.margins.left, y - 10)
        .lineTo(doc.page.width - doc.page.margins.right, y - 10)
        .lineWidth(0.5)
        .strokeColor('#c7c7c7')
        .stroke();
      doc.font(bodyFont).fontSize(8).fillColor('#666')
        .text(letterhead?.footerNote || brandKit.name || organization.name, doc.page.margins.left, y, {
          width: 360,
          lineBreak: false,
        });
      doc.text(`Page ${index + 1} of ${pages.count}`, doc.page.width - 130, y, {
        width: 74,
        align: 'right',
        lineBreak: false,
      });
    }

    doc.end();
  });
}

module.exports = { buildHrDocumentPdfBuffer };
