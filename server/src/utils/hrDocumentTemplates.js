const commonFields = [
  { key: 'company_name', label: 'Company name', type: 'text', required: true },
  { key: 'employee_name', label: 'Employee name', type: 'text', required: true },
  { key: 'designation', label: 'Designation', type: 'text', required: true },
  { key: 'department', label: 'Department', type: 'text', required: false },
  { key: 'issue_date', label: 'Issue date', type: 'date', required: true },
  { key: 'signatory_name', label: 'Signatory name', type: 'text', required: true },
  { key: 'signatory_title', label: 'Signatory title', type: 'text', required: true },
];

const templates = {
  offer: {
    label: 'Offer letter',
    description: 'Formal employment offer with compensation and joining details.',
    fields: [
      ...commonFields,
      {
        key: 'employment_type',
        label: 'Employment type',
        type: 'select',
        required: true,
        options: ['Full-time', 'Part-time', 'Contract'],
      },
      { key: 'annual_salary', label: 'Annual compensation (₹)', type: 'currency', required: true },
      { key: 'joining_date', label: 'Joining date', type: 'date', required: true },
    ],
    body: 'Dear {{employee_name}},\n\nWe are pleased to offer you the position of {{designation}} at {{company_name}}. This is a {{employment_type}} role{{department}} with annual compensation of {{annual_salary}}, effective {{joining_date}}.\n\nPlease confirm your acceptance of this offer by signing below. We look forward to welcoming you to the team.\n\nSincerely,\n{{signatory_name}}\n{{signatory_title}}',
  },
  appointment: {
    label: 'Appointment letter',
    description: 'Document the terms of an employee’s appointment.',
    fields: [
      ...commonFields,
      { key: 'employment_type', label: 'Employment type', type: 'select', required: true, options: ['Full-time', 'Part-time', 'Contract'] },
      { key: 'annual_salary', label: 'Annual compensation (₹)', type: 'currency', required: true },
      { key: 'joining_date', label: 'Joining date', type: 'date', required: true },
    ],
    body: 'Dear {{employee_name}},\n\nThis letter confirms your appointment as {{designation}} at {{company_name}}{{department}}, effective {{joining_date}}. Your employment is {{employment_type}}, with annual compensation of {{annual_salary}}.\n\nYour role and employment are subject to the policies and terms communicated by {{company_name}}. Please sign below to acknowledge and accept this appointment.\n\nSincerely,\n{{signatory_name}}\n{{signatory_title}}',
  },
  experience: {
    label: 'Experience letter',
    description: 'Certify an employee’s role and tenure.',
    fields: [
      ...commonFields,
      { key: 'joining_date', label: 'Employment start date', type: 'date', required: true },
      { key: 'last_working_date', label: 'Last working date', type: 'date', required: true },
    ],
    body: 'TO WHOM IT MAY CONCERN\n\nThis is to certify that {{employee_name}} was employed with {{company_name}} as {{designation}}{{department}} from {{joining_date}} to {{last_working_date}}.\n\nDuring this period, {{employee_name}} carried out the responsibilities assigned to them. We thank them for their contribution and wish them success in their future endeavours.\n\nSincerely,\n{{signatory_name}}\n{{signatory_title}}',
  },
  nda: {
    label: 'Non-disclosure agreement',
    description: 'A starting-point confidentiality template; review with counsel before use.',
    fields: [
      ...commonFields,
      { key: 'effective_date', label: 'Effective date', type: 'date', required: true },
    ],
    body: 'This confidentiality agreement is between {{company_name}} and {{employee_name}}, {{designation}}, and takes effect on {{effective_date}}.\n\nThe recipient agrees to protect non-public business, customer, product, and technical information received through their work; use it only for authorised business purposes; and not disclose it to unauthorised persons. These obligations do not apply to information that is public through no breach of this agreement or that must be disclosed by law.\n\nThe recipient will return or securely delete confidential material when their engagement ends or when requested. These obligations continue after the engagement ends, subject to applicable law.\n\nThis template is a general starting point and is not legal advice. Have qualified counsel adapt it to the parties, jurisdiction, and applicable law before signing.\n\nFor {{company_name}}:\n{{signatory_name}}\n{{signatory_title}}\n\nAcknowledged by {{employee_name}}:\nSignature: ____________________    Date: ____________________',
  },
  internship: {
    label: 'Internship certificate',
    description: 'Recognise an intern’s role and programme dates.',
    fields: [
      ...commonFields,
      { key: 'joining_date', label: 'Internship start date', type: 'date', required: true },
      { key: 'end_date', label: 'Internship end date', type: 'date', required: true },
    ],
    body: 'INTERNSHIP CERTIFICATE\n\nThis is to certify that {{employee_name}} completed an internship as {{designation}}{{department}} with {{company_name}} from {{joining_date}} to {{end_date}}.\n\nWe appreciate their commitment and contribution during the programme and wish them continued success.\n\nIssued on {{issue_date}}.\n\nSincerely,\n{{signatory_name}}\n{{signatory_title}}',
  },
};

function getTemplate(type) {
  return templates[type] || null;
}

function listTemplates() {
  return Object.entries(templates).map(([type, template]) => ({
    type,
    label: template.label,
    description: template.description,
    fields: template.fields.map((field) => ({ ...field, options: field.options ? [...field.options] : undefined })),
    body: template.body,
  }));
}

function validateHrDocumentInput(type, fields, body, title) {
  const template = getTemplate(type);
  if (!template) return { error: 'Choose a supported HR document type.' };
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) {
    return { error: 'Document fields are required.' };
  }
  if (typeof body !== 'string' || !body.trim() || body.length > 12000) {
    return { error: 'Document content must be between 1 and 12,000 characters.' };
  }
  if (title !== undefined && (typeof title !== 'string' || title.trim().length > 120)) {
    return { error: 'Document title must be 120 characters or fewer.' };
  }

  const allowedFields = new Set(template.fields.map((field) => field.key));
  const unknownFields = Object.keys(fields).filter((key) => !allowedFields.has(key));
  if (unknownFields.length) return { error: `Unsupported document field: ${unknownFields[0]}` };

  const cleanFields = {};
  for (const field of template.fields) {
    const rawValue = fields[field.key];
    if (rawValue === undefined || rawValue === null || rawValue === '') {
      if (field.required) return { error: `${field.label} is required.` };
      cleanFields[field.key] = '';
      continue;
    }

    if (field.type === 'currency') {
      const amount = Number(rawValue);
      if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000000) {
        return { error: `${field.label} must be a positive amount no greater than ₹1,00,00,00,000.` };
      }
      cleanFields[field.key] = amount;
      continue;
    }

    if (typeof rawValue !== 'string' || rawValue.trim().length > 300) {
      return { error: `${field.label} must be 300 characters or fewer.` };
    }
    const value = rawValue.trim();

    if (field.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return { error: `${field.label} must be a valid date.` };
    }
    if (field.type === 'date') {
      const parsed = new Date(`${value}T00:00:00.000Z`);
      if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
        return { error: `${field.label} must be a valid date.` };
      }
    }
    if (field.options && !field.options.includes(value)) {
      return { error: `Choose a valid ${field.label.toLowerCase()}.` };
    }

    cleanFields[field.key] = value;
  }

  const placeholders = [...body.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g)];
  for (const match of placeholders) {
    if (!allowedFields.has(match[1])) return { error: `Unknown template variable: {{${match[1]}}}.` };
    if (!cleanFields[match[1]]) return { error: `${template.fields.find((field) => field.key === match[1]).label} is required by the document content.` };
  }

  return { value: { type, fields: cleanFields, body: body.trim(), title: title?.trim() || '' } };
}

function formatFieldValue(key, value) {
  if (key === 'annual_salary') {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);
  }
  if (/date$/.test(key) && value) {
    return new Date(`${value}T00:00:00.000Z`).toLocaleDateString('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
  }
  return String(value || '');
}

function renderHrDocumentBody(body, fields) {
  return body.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => {
    const value = fields[key];
    if (key === 'department') return value ? ` in the ${value} department` : '';
    return formatFieldValue(key, value);
  });
}

module.exports = { getTemplate, listTemplates, validateHrDocumentInput, renderHrDocumentBody };
