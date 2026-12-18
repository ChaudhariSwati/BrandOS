const test = require('node:test');
const assert = require('node:assert/strict');
const {
  getTemplate,
  listTemplates,
  validateHrDocumentInput,
  renderHrDocumentBody,
} = require('../src/utils/hrDocumentTemplates');
const { buildHrDocumentPdfBuffer } = require('../src/utils/hrDocumentPdf');

function validOfferFields() {
  return {
    company_name: 'Acme Works',
    employee_name: 'Asha Rao',
    designation: 'Operations Lead',
    department: 'Operations',
    issue_date: '2026-12-16',
    signatory_name: 'Mira Shah',
    signatory_title: 'Founder',
    employment_type: 'Full-time',
    annual_salary: '850000',
    joining_date: '2027-01-05',
  };
}

test('exposes all supported HR document templates', () => {
  assert.deepEqual(listTemplates().map((template) => template.type), [
    'offer',
    'appointment',
    'experience',
    'nda',
    'internship',
  ]);
});

test('validates required fields, date values, and template variables', () => {
  const template = getTemplate('offer');
  const missingEmployee = validateHrDocumentInput('offer', { ...validOfferFields(), employee_name: '' }, template.body);
  assert.match(missingEmployee.error, /Employee name is required/);

  const invalidDate = validateHrDocumentInput('offer', { ...validOfferFields(), joining_date: '2027-02-30' }, template.body);
  assert.match(invalidDate.error, /Joining date must be a valid date/);

  const unknownVariable = validateHrDocumentInput('offer', validOfferFields(), 'Dear {{employee_name}}, {{untrusted_key}}');
  assert.match(unknownVariable.error, /Unknown template variable/);

  const valid = validateHrDocumentInput('offer', validOfferFields(), template.body);
  assert.equal(valid.error, undefined);
  assert.equal(valid.value.fields.annual_salary, 850000);
});

test('formats salary and optional department variables in the rendered body', () => {
  const body = renderHrDocumentBody('Role {{department}} with pay {{annual_salary}}', {
    department: 'Operations',
    annual_salary: 850000,
  });
  assert.match(body, /in the Operations department/);
  assert.match(body, /8,50,000/);
});

test('generates a valid branded PDF buffer without a remote logo', async () => {
  const pdf = await buildHrDocumentPdfBuffer({
    document: {
      title: 'Offer letter — Asha Rao',
      fields: { issue_date: '16 December 2026' },
      renderedBody: 'Dear Asha Rao,\n\nWe are pleased to offer you a role at Acme Works.',
    },
    organization: { name: 'Acme Works' },
    brandKit: {
      name: 'Acme Brand',
      colors: ['#ffffff', '#ff4d4d'],
      fonts: { heading: 'Poppins', body: 'Inter' },
      logoUrl: '',
    },
    letterhead: { companyName: 'Acme Works', addressLine: 'Mumbai, India', footerNote: 'Acme Works' },
  });
  assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
});
