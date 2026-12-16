import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { fabric as fabricModule } from 'fabric';
import { listBrandKits } from '../api/brandkits';
import { getCurrentOrg } from '../api/orgs';
import { createAsset, getAsset, updateAsset } from '../api/assets';
import useFabricCanvas from '../hooks/useFabricCanvas';

const LETTERHEAD_SIZE = { width: 1240, height: 1754 };

const fabric = fabricModule?.fabric || fabricModule;
const FabricRect = fabric.Rect;
const FabricTextbox = fabric.Textbox;
const FabricImage = fabric.Image;

function dataUrlToFileName(name) {
  return `${(name || 'letterhead').replace(/[^a-zA-Z0-9 _-]/g, '').trim() || 'letterhead'}.png`;
}

export default function LetterheadCanvasEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isNew = !id;
  const { canvasRef, canvas } = useFabricCanvas();
  const editor = useMemo(() => ({ canvas }), [canvas]);

  const [kits, setKits] = useState([]);
  const [selectedKit, setSelectedKit] = useState('');
  const [assetId, setAssetId] = useState(id || '');
  const [companyName, setCompanyName] = useState('Acme Corp');
  const [addressLine, setAddressLine] = useState('123 Business Street, Mumbai - 400001');
  const [contactInfo, setContactInfo] = useState('+91 98765 43210 | hello@acme.demo');
  const [footerNote, setFooterNote] = useState('Thank you for your business.');
  const [logoUrl, setLogoUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const activeKit = useMemo(() => kits.find((kit) => kit._id === selectedKit), [kits, selectedKit]);

  const isSafeImageUrl = (url) => {
    if (!url) return false;
    return /^https?:\/\//i.test(url) || /^data:image\//i.test(url) || /^blob:/i.test(url);
  };

  const renderLetterhead = async () => {
    if (!editor?.canvas) return;
    const c = editor.canvas;
    const isReady = !!(c && c.lowerCanvasEl && c.lowerCanvasEl.getContext && c.lowerCanvasEl.getContext('2d'));
    if (!isReady) {
      console.debug('renderLetterhead: canvas not fully ready yet, queuing render');
      return;
    }
    const kit = activeKit;
    const primary = kit?.colors?.[0] || '#1A1A1A';
    const accent = kit?.colors?.[1] || primary;
    const headingFont = kit?.fonts?.heading || 'Poppins';
    const bodyFont = kit?.fonts?.body || 'Inter';

    editor.canvas.clear();
    if (typeof editor.canvas.setWidth === 'function' && typeof editor.canvas.setHeight === 'function') {
      editor.canvas.setWidth(LETTERHEAD_SIZE.width);
      editor.canvas.setHeight(LETTERHEAD_SIZE.height);
    }

    editor.canvas.add(new FabricRect({
      left: 0,
      top: 0,
      width: LETTERHEAD_SIZE.width,
      height: LETTERHEAD_SIZE.height,
      fill: '#FFFFFF',
    }));

    editor.canvas.add(new FabricRect({
      left: 0,
      top: 0,
      width: LETTERHEAD_SIZE.width,
      height: 28,
      fill: primary,
    }));

    editor.canvas.add(new FabricRect({
      left: 80,
      top: 250,
      width: LETTERHEAD_SIZE.width - 160,
      height: 10,
      fill: accent,
      rx: 5,
    }));

    editor.canvas.add(new FabricTextbox(companyName || 'Company Name', {
      left: 80,
      top: 120,
      width: 840,
      fontSize: 56,
      fontFamily: headingFont,
      fontWeight: 800,
      fill: primary,
      textAlign: 'left',
    }));

    editor.canvas.add(new FabricTextbox(addressLine || 'Address line', {
      left: 80,
      top: 320,
      width: 800,
      fontSize: 28,
      fontFamily: bodyFont,
      fontWeight: 500,
      fill: '#222222',
      textAlign: 'left',
      lineHeight: 1.4,
    }));

    editor.canvas.add(new FabricTextbox(contactInfo || 'Contact details', {
      left: 80,
      top: 500,
      width: 760,
      fontSize: 24,
      fontFamily: bodyFont,
      fontWeight: 600,
      fill: accent,
      textAlign: 'left',
    }));

    editor.canvas.add(new FabricTextbox(footerNote || 'Footer note', {
      left: 80,
      top: 1560,
      width: 1080,
      fontSize: 22,
      fontFamily: bodyFont,
      fontWeight: 500,
      fill: '#555555',
      textAlign: 'left',
    }));

    const imageUrl = logoUrl || kit?.logoUrl;
    if (isSafeImageUrl(imageUrl)) {
      try {
        const image = await FabricImage.fromURL(imageUrl);
        const maxWidth = 220;
        const maxHeight = 110;
        const scale = Math.min(maxWidth / (image.width || maxWidth), maxHeight / (image.height || maxHeight));
        image.set({ left: 80, top: 48, scaleX: scale, scaleY: scale });
        editor.canvas.add(image);
      } catch (err) {
        console.warn('Failed to load letterhead logo:', err);
      }
    } else if (imageUrl) {
      console.debug('Skipping unsupported logo URL in browser:', imageUrl);
    }

    editor.canvas.renderAll();
  };

  useEffect(() => {
    Promise.all([listBrandKits(), getCurrentOrg()])
      .then(([kitsRes, orgRes]) => {
        const kitList = kitsRes.data || [];
        setKits(kitList);
        const activeKitId = orgRes.data?.activeBrandKit?._id || orgRes.data?.activeBrandKit || '';
        setSelectedKit(activeKitId || kitList[0]?._id || '');
      })
      .catch(() => {
        listBrandKits().then(({ data }) => {
          setKits(data);
          if (data.length > 0) setSelectedKit(data[0]._id);
        });
      });
  }, []);

  useEffect(() => {
    if (!isNew) {
      getAsset(id)
        .then(({ data }) => {
          setAssetId(data._id);
          setSelectedKit(data.brandKit?._id || '');
          setCompanyName(data.data?.companyName || 'Acme Corp');
          setAddressLine(data.data?.addressLine || '123 Business Street, Mumbai - 400001');
          setContactInfo(data.data?.contactInfo || '+91 98765 43210 | hello@acme.demo');
          setFooterNote(data.data?.footerNote || 'Thank you for your business.');
          setLogoUrl(data.brandKit?.logoUrl || '');
        })
        .catch(() => navigate('/assets'));
    }
  }, [id]);

  useEffect(() => {
    if (!editor?.canvas || !selectedKit) return;
    renderLetterhead();
  }, [editor, selectedKit, companyName, addressLine, contactInfo, footerNote, logoUrl]);

  useEffect(() => {
    if (editor?.canvas) {
      try {
        console.debug('LetterheadCanvasEditor: Fabric canvas ready', editor.canvas);
      } catch (e) {
        // ignore
      }
    }
  }, [editor?.canvas]);

  const getPayload = () => ({
    brandKit: selectedKit,
    type: 'letterhead',
    name: companyName ? `${companyName} Letterhead` : 'Untitled Letterhead',
    data: {
      companyName,
      addressLine,
      contactInfo,
      footerNote,
    },
  });

  const handleSaveAndExport = async () => {
    if (!selectedKit) {
      setError('Select a brand kit');
      return;
    }
    setSaving(true);
    setError('');
    try {
      let nextAssetId = assetId;
      if (isNew || !assetId) {
        const { data } = await createAsset(getPayload());
        nextAssetId = data._id;
        setAssetId(nextAssetId);
      } else {
        await updateAsset(assetId, getPayload());
      }

      const canvas = editor?.canvas;
      if (!canvas) throw new Error('Canvas not ready');
      canvas.renderAll();
      const png = canvas.toDataURL({ format: 'png', multiplier: 2, quality: 1 });
      const link = document.createElement('a');
      link.href = png;
      link.download = dataUrlToFileName(companyName || 'letterhead');
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      if (isNew) {
        navigate('/editor/letterhead/' + nextAssetId, { replace: true });
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Save & export failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">{isNew ? 'New Letterhead' : 'Edit Letterhead'}</h1>
      </div>

      {error && <div className="error">{error}</div>}

      <div className="flex gap-8" style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div className="card" style={{ width: 360, padding: 16 }}>
          <div className="form-group">
            <label className="form-label">Brand Kit</label>
            <select className="form-input" value={selectedKit} onChange={(e) => setSelectedKit(e.target.value)}>
              <option value="">Select kit</option>
              {kits.map((kit) => <option key={kit._id} value={kit._id}>{kit.name}</option>)}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Company Name</label>
            <input className="form-input" value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="Company Name" />
          </div>

          <div className="form-group">
            <label className="form-label">Address Line</label>
            <textarea className="form-input" rows={4} value={addressLine} onChange={(e) => setAddressLine(e.target.value)} placeholder="Street, city, state" />
          </div>

          <div className="form-group">
            <label className="form-label">Contact Info</label>
            <textarea className="form-input" rows={3} value={contactInfo} onChange={(e) => setContactInfo(e.target.value)} placeholder="Phone | email | website" />
          </div>

          <div className="form-group">
            <label className="form-label">Footer Note</label>
            <textarea className="form-input" rows={3} value={footerNote} onChange={(e) => setFooterNote(e.target.value)} placeholder="Optional note" />
          </div>

          <div className="flex gap-8">
            <button className="btn btn-primary" onClick={handleSaveAndExport} disabled={saving}>
              {saving ? 'Saving…' : 'Save & Export PNG'}
            </button>
            <button className="btn btn-secondary" onClick={() => navigate('/assets')}>Back</button>
          </div>
        </div>

        <div className="card" style={{ padding: 16, overflow: 'auto' }}>
          <div className="canvas-container" style={{ width: 620, height: 860 }}>
            <canvas
              ref={canvasRef}
              width={1240}
              height={1754}
              style={{ width: '100%', height: '100%', display: 'block' }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}