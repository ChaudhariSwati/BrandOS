const Asset = require('../models/Asset');
const BrandKit = require('../models/BrandKit');
const HRDocument = require('../models/HRDocument');
const Organization = require('../models/Organization');
const demoStore = require('../utils/demoStore');
const {
  getTemplate,
  listTemplates: getTemplates,
  validateHrDocumentInput,
  renderHrDocumentBody,
} = require('../utils/hrDocumentTemplates');
const { buildHrDocumentPdfBuffer } = require('../utils/hrDocumentPdf');

function validationError(res, message) {
  return res.status(400).json({ message });
}

function buildTitle(type, employeeName) {
  const template = getTemplate(type);
  return `${template.label} — ${employeeName}`;
}

function validatePayload(req, res, source, type) {
  const validated = validateHrDocumentInput(type || source.type, source.fields, source.body, source.title);
  if (validated.error) {
    validationError(res, validated.error);
    return null;
  }
  return validated.value;
}

async function findBrandKit(req, brandKitId, res) {
  const resolvedId = brandKitId || (req.user?.isDemo ? demoStore.getDemoOrg().activeBrandKit : null);
  if (!resolvedId) {
    validationError(res, 'Choose a brand kit before saving this document.');
    return null;
  }

  if (req.user?.isDemo) {
    const kit = demoStore.findDemoBrandKit(resolvedId);
    if (!kit) validationError(res, 'Brand kit not found in your organization.');
    return kit;
  }

  const kit = await BrandKit.findOne({ _id: resolvedId, org: req.orgId })
    .select('name colors fonts logoUrl org');
  if (!kit) validationError(res, 'Brand kit not found in your organization.');
  return kit;
}

const listTemplates = (req, res) => {
  res.json(getTemplates());
};

const listDocuments = async (req, res, next) => {
  try {
    if (!req.orgId) return res.status(403).json({ message: 'An organization is required to manage HR documents.' });
    if (req.user?.isDemo) return res.json(demoStore.getDemoHRDocuments(req.orgId));

    const documents = await HRDocument.find({ org: req.orgId })
      .populate('brandKit', 'name colors fonts logoUrl')
      .populate('createdBy', 'name')
      .sort('-updatedAt');
    res.json(documents);
  } catch (err) {
    next(err);
  }
};

const createDocument = async (req, res, next) => {
  try {
    if (!req.orgId) return res.status(403).json({ message: 'An organization is required to create HR documents.' });
    const input = validatePayload(req, res, req.body || {});
    if (!input) return;
    const kit = await findBrandKit(req, req.body.brandKit, res);
    if (!kit) return;
    const title = input.title || buildTitle(input.type, input.fields.employee_name);
    const documentData = {
      org: req.orgId,
      brandKit: kit._id,
      type: input.type,
      title,
      fields: input.fields,
      body: input.body,
      createdBy: req.user._id,
    };

    if (req.user?.isDemo) {
      return res.status(201).json(demoStore.createDemoHRDocument({ ...documentData, brandKit: kit }));
    }

    const document = await HRDocument.create(documentData);
    const result = await HRDocument.findOne({ _id: document._id, org: req.orgId })
      .populate('brandKit', 'name colors fonts logoUrl')
      .populate('createdBy', 'name');
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
};

const getDocument = async (req, res, next) => {
  try {
    if (!req.orgId) return res.status(403).json({ message: 'An organization is required to access HR documents.' });
    if (req.user?.isDemo) {
      const document = demoStore.findDemoHRDocument(req.params.id, req.orgId);
      if (!document) return res.status(404).json({ message: 'HR document not found.' });
      return res.json(document);
    }

    const document = await HRDocument.findOne({ _id: req.params.id, org: req.orgId })
      .populate('brandKit', 'name colors fonts logoUrl')
      .populate('createdBy', 'name');
    if (!document) return res.status(404).json({ message: 'HR document not found.' });
    res.json(document);
  } catch (err) {
    next(err);
  }
};

const updateDocument = async (req, res, next) => {
  try {
    if (!req.orgId) return res.status(403).json({ message: 'An organization is required to update HR documents.' });
    const document = req.user?.isDemo
      ? demoStore.findDemoHRDocument(req.params.id, req.orgId)
      : await HRDocument.findOne({ _id: req.params.id, org: req.orgId });
    if (!document) return res.status(404).json({ message: 'HR document not found.' });

    const input = validatePayload(req, res, req.body || {}, document.type);
    if (!input) return;
    const requestedKit = req.body.brandKit || document.brandKit?._id || document.brandKit;
    const kit = await findBrandKit(req, requestedKit, res);
    if (!kit) return;
    const title = input.title || buildTitle(document.type, input.fields.employee_name);

    if (req.user?.isDemo) {
      return res.json(demoStore.updateDemoHRDocument(req.params.id, req.orgId, {
        brandKit: kit,
        title,
        fields: input.fields,
        body: input.body,
      }));
    }

    document.brandKit = kit._id;
    document.title = title;
    document.fields = input.fields;
    document.body = input.body;
    await document.save();
    const result = await HRDocument.findOne({ _id: document._id, org: req.orgId })
      .populate('brandKit', 'name colors fonts logoUrl')
      .populate('createdBy', 'name');
    res.json(result);
  } catch (err) {
    next(err);
  }
};

const deleteDocument = async (req, res, next) => {
  try {
    if (!req.orgId) return res.status(403).json({ message: 'An organization is required to delete HR documents.' });
    if (req.user?.isDemo) {
      const deleted = demoStore.deleteDemoHRDocument(req.params.id, req.orgId);
      if (!deleted) return res.status(404).json({ message: 'HR document not found.' });
      return res.json({ message: 'HR document deleted.' });
    }

    const deleted = await HRDocument.findOneAndDelete({ _id: req.params.id, org: req.orgId });
    if (!deleted) return res.status(404).json({ message: 'HR document not found.' });
    res.json({ message: 'HR document deleted.' });
  } catch (err) {
    next(err);
  }
};

const exportDocument = async (req, res, next) => {
  try {
    if (!req.orgId) return res.status(403).json({ message: 'An organization is required to export HR documents.' });

    let document;
    let organization;
    let kit;
    let letterhead;
    const isDemo = Boolean(req.user?.isDemo);

    if (isDemo) {
      document = demoStore.findDemoHRDocument(req.params.id, req.orgId);
      organization = demoStore.getDemoOrg();
      kit = document?.brandKit;
      letterhead = demoStore.getDemoAssets().find((asset) =>
        asset.type === 'letterhead' && asset.brandKit?._id === kit?._id
      )?.data;
    } else {
      document = await HRDocument.findOne({ _id: req.params.id, org: req.orgId })
        .populate('brandKit', 'name colors fonts logoUrl');
      organization = await Organization.findOne({ _id: req.orgId }).select('name');
      if (document) {
        letterhead = await Asset.findOne({
          org: req.orgId,
          brandKit: document.brandKit?._id,
          type: 'letterhead',
        }).sort('-updatedAt').select('data');
        kit = document.brandKit;
        letterhead = letterhead?.data;
      }
    }

    if (!document || !organization || !kit) return res.status(404).json({ message: 'HR document or its brand kit was not found.' });

    const renderedBody = renderHrDocumentBody(document.body, document.fields);
    const pdf = await buildHrDocumentPdfBuffer({
      document: { ...document.toObject?.() || document, renderedBody },
      organization,
      brandKit: kit,
      letterhead,
      allowDemoHost: isDemo,
    });

    const safeTitle = String(document.title).replace(/[^a-zA-Z0-9 _-]/g, '').trim() || 'hr-document';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}.pdf"; filename*=UTF-8''${encodeURIComponent(safeTitle)}.pdf`);
    res.setHeader('Content-Length', pdf.length);
    res.end(pdf);
  } catch (err) {
    next(err);
  }
};

module.exports = {
  listTemplates,
  listDocuments,
  createDocument,
  getDocument,
  updateDocument,
  deleteDocument,
  exportDocument,
};
