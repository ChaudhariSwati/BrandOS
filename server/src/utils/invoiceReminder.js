const { calculateInvoiceTotals } = require('./gst');
const { createUpiPaymentUri } = require('./upi');

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[character]));
}

function buildInvoicePaymentReminder(invoiceData, businessName) {
  const customerEmail = typeof invoiceData?.customerEmail === 'string'
    ? invoiceData.customerEmail.trim()
    : '';
  if (customerEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
    return { error: 'Add a valid customer email address before sending a reminder.', status: 400 };
  }

  const totals = calculateInvoiceTotals(invoiceData);
  const amountPaid = Number(invoiceData.amountPaid) || 0;
  const balance = Math.round((totals.total - amountPaid + Number.EPSILON) * 100) / 100;
  if (!Number.isFinite(balance)) {
    return { error: 'Invoice total is invalid and a reminder cannot be sent.', status: 400 };
  }
  if (balance <= 0) {
    return { error: 'This invoice has no outstanding balance.', status: 409 };
  }

  const invoiceNumber = String(invoiceData.invoiceNumber || 'Invoice').replace(/[\r\n]/g, '').slice(0, 100);
  const sender = String(businessName || 'Your supplier').replace(/[\r\n]/g, ' ').trim().slice(0, 120) || 'Your supplier';
  const customerName = String(invoiceData.customerName || 'Customer').trim().slice(0, 120);
  const paymentUri = createUpiPaymentUri({
    upiId: invoiceData.sellerUpiId,
    payeeName: sender,
    amount: balance,
    invoiceNumber,
  });
  const paymentLink = paymentUri
    ? `<p><a href="${escapeHtml(paymentUri)}" style="display:inline-block;padding:12px 18px;background:#ff4d4d;color:#fff;text-decoration:none;border:2px solid #1a1a1a;font-weight:700;">Pay using UPI</a></p>`
    : '';
  const formattedBalance = `INR ${balance.toFixed(2)}`;
  const subject = `Payment reminder: ${invoiceNumber} from ${sender}`;
  const text = `Hello ${customerName},\n\nThis is a reminder that invoice ${invoiceNumber} from ${sender} has an outstanding balance of ${formattedBalance}.\n\nPlease arrange payment at your convenience.`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:3px solid #1a1a1a;"><h2>Payment reminder</h2><p>Hello ${escapeHtml(customerName)},</p><p>Invoice <strong>${escapeHtml(invoiceNumber)}</strong> from ${escapeHtml(sender)} has an outstanding balance of <strong>${formattedBalance}</strong>.</p><p>Please arrange payment at your convenience.</p>${paymentLink}<p style="color:#666;font-size:12px;">If you have already paid, please disregard this message.</p></div>`;

  return {
    value: { to: customerEmail, subject, text, html },
  };
}

module.exports = { buildInvoicePaymentReminder };
