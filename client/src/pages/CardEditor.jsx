import { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { fabric as fabricModule } from 'fabric';
import { listBrandKits } from '../api/brandkits';
import { getCurrentOrg } from '../api/orgs';
import { listAssets, getAsset, createAsset, updateAsset } from '../api/assets';
import { generateCardDesign, generateCardCopy } from '../api/ai';
import useFabricCanvas from '../hooks/useFabricCanvas';
import QRCode from 'qrcode';
import cardTemplates from '../templates/cardTemplates';

const CARD_TEMPLATES = {
  business: {
    label: 'Business Card',
    dimensions: { width: 1050, height: 600 },
  },
  social: {
    label: 'Social Card',
    dimensions: { width: 1200, height: 675 },
  },
};

function inferTemplateKey(dimensions) {
  if (!dimensions) return 'business';
  if (dimensions.width === 1200 && dimensions.height === 675) return 'social';
  return 'business';
}

function getTemplate(templateKey) {
  return CARD_TEMPLATES[templateKey] || CARD_TEMPLATES.business;
}

const fabric = fabricModule?.fabric || fabricModule;
const FabricRect = fabric.Rect;
const FabricTextbox = fabric.Textbox;
const FabricIText = fabric.IText;
const FabricImage = fabric.Image;

export default function CardEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isNew = !id;
  const { canvasRef, canvas } = useFabricCanvas();
  const editor = useMemo(() => ({ canvas }), [canvas]);
  const [kits, setKits] = useState([]);
  const [selectedKit, setSelectedKit] = useState('');
  const [name, setName] = useState('');
  const [contactName, setContactName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [company, setCompany] = useState('');
  const [address, setAddress] = useState('');
  const [logoRemoved, setLogoRemoved] = useState(false);
  const [selectedDesign, setSelectedDesign] = useState('minimal');
  const [kitColors, setKitColors] = useState([]);
  const [headingFont, setHeadingFont] = useState('Poppins');
  const [bodyFont, setBodyFont] = useState('Inter');
  const [selectedObject, setSelectedObject] = useState(null);
  const [assetLibrary, setAssetLibrary] = useState([]);
  const [showAssetLibrary, setShowAssetLibrary] = useState(false);
  const fileInputRef = useRef(null);
  const [templateKey, setTemplateKey] = useState(searchParams.get('template') === 'social' ? 'social' : 'business');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const manualEditsRef = useRef(false);
  const renderingTemplateRef = useRef(false);
  const renderRunRef = useRef(0);
  const logoInputRef = useRef(null);

  // AI state
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiTone, setAiTone] = useState('professional');
  const [aiLoading, setAiLoading] = useState(false);
  const [copyLoading, setCopyLoading] = useState(false);
  const [aiNote, setAiNote] = useState('');

  const template = getTemplate(templateKey);
  const [pendingTemplate, setPendingTemplate] = useState(null);

  const getActiveKit = () => kits.find((kit) => kit._id === selectedKit);
  const activeDesign = cardTemplates.find((item) => item.id === selectedDesign) || cardTemplates[0];
  const detailsAreValid = contactName.trim().length >= 2
    && /^[+()\d.\-\s]{7,}$/.test(phone.trim())
    && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    && (!website.trim() || /^(https?:\/\/)?([\da-z.-]+\.[a-z.]{2,})([\/\w .-]*)*\/?$/i.test(website.trim()));

  useEffect(() => {
    if (!editor?.canvas) return undefined;
    const onSelection = (event) => setSelectedObject(event.selected?.[0] || event.target || null);
    const onClearSelection = () => setSelectedObject(null);
    editor.canvas.on('selection:created', onSelection);
    editor.canvas.on('selection:updated', onSelection);
    editor.canvas.on('selection:cleared', onClearSelection);
    return () => {
      editor.canvas.off('selection:created', onSelection);
      editor.canvas.off('selection:updated', onSelection);
      editor.canvas.off('selection:cleared', onClearSelection);
    };
  }, [editor?.canvas]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      const tag = event.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if ((event.key === 'Delete' || event.key === 'Backspace') && editor?.canvas?.getActiveObject()) {
        event.preventDefault();
        deleteSelectedObject();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editor?.canvas]);

  const setCanvasDimensions = (dimensions) => {
    if (!editor?.canvas || !dimensions) return;
    // Defensive: ensure lowerCanvasEl exists and methods are available
    const c = editor.canvas;
    if (typeof c.setWidth !== 'function' || typeof c.setHeight !== 'function' || !c.lowerCanvasEl) {
      console.debug('setCanvasDimensions: canvas not fully initialized yet');
      return;
    }
    c.setWidth(dimensions.width);
    c.setHeight(dimensions.height);
    if (c.calcOffset) c.calcOffset();
    c.renderAll();
  };

  const isCanvasFullyReady = (c) => !!(c && c.lowerCanvasEl && typeof c.getContext === 'function' && c.lowerCanvasEl.getContext && c.lowerCanvasEl.getContext('2d'));

  const safeClearCanvas = (c) => {
    try {
      if (!isCanvasFullyReady(c)) {
        console.debug('safeClearCanvas: canvas not fully ready, skip clear');
        return false;
      }
      c.clear();
      return true;
    } catch (e) {
      console.warn('safeClearCanvas failed', e);
      return false;
    }
  };

  const loadCanvasElements = (elements, shouldClear = false) => {
    if (!editor?.canvas) return;
    if (shouldClear) editor.canvas.clear();
    elements.forEach((el) => {
      try {
        if (el.type === 'text') {
          const text = new FabricTextbox(el.text || '', {
            left: el.left,
            top: el.top,
            fontSize: el.fontSize || 32,
            fontFamily: el.fontFamily,
            fill: el.fill,
            fontWeight: el.fontWeight,
            width: el.width,
            angle: el.angle,
            textAlign: el.textAlign || 'left',
            backgroundColor: el.backgroundColor,
            padding: el.padding,
            opacity: el.opacity,
          });
          if (el.angle) text.set('angle', el.angle);
          editor.canvas.add(text);
        } else if (el.type === 'rect') {
          const rect = new FabricRect({
            left: el.left,
            top: el.top,
            width: el.width || 100,
            height: el.height || 100,
            fill: el.fill,
            rx: el.rx || 0,
          });
          editor.canvas.add(rect);
        } else if (el.type === 'image' && el.src) {
          FabricImage.fromURL(el.src, { crossOrigin: 'anonymous' }).then((image) => {
            image.set({ left: el.left || 40, top: el.top || 40, scaleX: el.scaleX || 0.4, scaleY: el.scaleY || 0.4, angle: el.angle || 0 });
            editor.canvas.add(image);
            editor.canvas.renderAll();
          }).catch(() => console.warn('Failed to load saved image'));
        }
      } catch (e) {
        console.warn('Failed to load element:', e);
      }
    });
    editor.canvas.renderAll();
  };

  const applyTemplate = (nextTemplateKey) => {
    const nextTemplate = getTemplate(nextTemplateKey);
    setTemplateKey(nextTemplateKey);
    setPendingTemplate(null);
    setCanvasDimensions(nextTemplate.dimensions);
  };

  useEffect(() => {
    if (pendingTemplate && editor?.canvas) {
      // Apply previously-queued template once canvas is ready
      applyTemplate(pendingTemplate);
    }
    Promise.all([listBrandKits(), getCurrentOrg()])
      .then(([kitsRes, orgRes]) => {
        const kitList = kitsRes.data || [];
        setKits(kitList);
        if (isNew) {
          const activeKitId = orgRes.data?.activeBrandKit?._id || orgRes.data?.activeBrandKit || '';
          setSelectedKit(activeKitId || kitList[0]?._id || '');
        }
      })
      .catch(() => {
        listBrandKits().then(({ data }) => {
          setKits(data);
          if (data.length > 0 && isNew) setSelectedKit(data[0]._id);
        });
      });
  }, []);

  useEffect(() => {
    if (!isNew) {
      getAsset(id).then(({ data }) => {
        setName(data.name);
        setSelectedKit(data.brandKit?._id || '');
        const savedTemplate = data.data?.template || inferTemplateKey(data.data?.dimensions);
        setTemplateKey(savedTemplate);
        if (data.data?.design) setSelectedDesign(data.data.design);
        if (data.data?.contactInfo) {
          setContactName(data.data.contactInfo.name || '');
          setPhone(data.data.contactInfo.phone || '');
          setEmail(data.data.contactInfo.email || '');
          setJobTitle(data.data.contactInfo.jobTitle || '');
          setCompany(data.data.contactInfo.company || '');
          setWebsite(data.data.contactInfo.website || '');
          setAddress(data.data.contactInfo.address || '');
        }
        if (editor && data.data?.dimensions) {
          setCanvasDimensions(data.data.dimensions);
        }
        if (editor && data.data?.elements) {
          loadCanvasElements(data.data.elements, true);
        }
      }).catch(() => navigate('/assets'));
    }
  }, [id, editor]);

  useEffect(() => {
    if (editor?.canvas) {
      try {
        console.debug('CardEditor: Fabric canvas ready', editor.canvas);
      } catch (e) {
        // ignore
      }
    }
  }, [editor?.canvas]);

  useEffect(() => {
    if (pendingTemplate && editor?.canvas) {
      const next = pendingTemplate;
      setPendingTemplate(null);
      applyTemplate(next);
    }
  }, [pendingTemplate, editor?.canvas]);

  useEffect(() => {
    if (!isNew || !editor?.canvas || !selectedKit) return;
    applyTemplate(templateKey);
  }, [isNew, editor, selectedKit, templateKey, kits]);

  // ─── AI: Generate a complete card design ────────────────────────────
  const handleAiGenerate = async () => {
    if (!aiPrompt.trim()) { setError('Describe the card you want — e.g. "Black Friday sale, bold headline"'); return; }
    if (!selectedKit) { setError('Select a brand kit first so the AI uses your brand colors and fonts'); return; }
    setAiLoading(true);
    setAiNote('');
    setError('');
    try {
      const { data } = await generateCardDesign(aiPrompt.trim(), selectedKit, templateKey);
      if (data.dimensions) {
        setCanvasDimensions(data.dimensions);
      } else {
        setCanvasDimensions(template.dimensions);
      }
      loadCanvasElements(data.elements || [], true);
      if (data.name && !name) setName(data.name);
      if (data.note) setAiNote(data.note);
    } catch (err) {
      setError(err.response?.data?.message || 'AI generation failed. Please try again.');
    } finally {
      setAiLoading(false);
    }
  };

  // ─── AI: Generate headline/subheadline/CTA copy ─────────────────────
  const handleAiCopy = async () => {
    if (!aiPrompt.trim()) { setError('Enter a topic first to generate copy'); return; }
    setCopyLoading(true);
    setAiNote('');
    setError('');
    try {
      const { data } = await generateCardCopy(aiPrompt.trim(), aiTone, selectedKit || undefined, templateKey);
      if (templateKey === 'business') {
        editor?.canvas?.add(
          new FabricTextbox(data.headline || 'Your Name', {
            left: 340,
            top: 120,
            fontSize: 58,
            fontFamily: 'Poppins',
            fill: '#FFFFFF',
            fontWeight: 800,
            width: 620,
            textAlign: 'left',
          })
        );
        if (data.subheadline) {
          editor?.canvas?.add(
            new FabricTextbox(data.subheadline, {
              left: 340,
              top: 196,
              fontSize: 24,
              fontFamily: 'Inter',
              fill: '#FFD166',
              fontWeight: 600,
              width: 620,
              textAlign: 'left',
            })
          );
        }
        if (data.cta) {
          editor?.canvas?.add(
            new FabricTextbox(data.cta, {
              left: 340,
              top: 314,
              fontSize: 22,
              fontFamily: 'Inter',
              fill: '#FFFFFF',
              fontWeight: 600,
              width: 620,
              textAlign: 'left',
            })
          );
        }
      } else {
        editor?.canvas?.add(
          new FabricTextbox(data.headline || 'Great Design Starts Here', {
            left: 80,
            top: 200,
            fontSize: 64,
            fontFamily: 'Poppins',
            fill: '#FFFFFF',
            fontWeight: 800,
            width: 1040,
            textAlign: 'center',
          })
        );
        if (data.subheadline) {
          editor?.canvas?.add(
            new FabricTextbox(data.subheadline, {
              left: 200,
              top: 310,
              fontSize: 28,
              fontFamily: 'Inter',
              fill: '#FFD166',
              fontWeight: 500,
              width: 800,
              textAlign: 'center',
            })
          );
        }
        if (data.cta) {
          editor?.canvas?.add(
            new FabricTextbox(data.cta, {
              left: 480,
              top: 430,
              fontSize: 24,
              fontFamily: 'Inter',
              fill: '#FFFFFF',
              fontWeight: 700,
              width: 240,
              textAlign: 'center',
              backgroundColor: '#FF4D4D',
              padding: 12,
            })
          );
        }
      }
      editor?.canvas?.renderAll();
      setAiNote(data.ai === false ? 'Running in demo mode — add a GEMINI_API_KEY for real AI copy.' : 'Copy added to canvas — drag to position.');
    } catch (err) {
      setError(err.response?.data?.message || 'AI copy generation failed. Please try again.');
    } finally {
      setCopyLoading(false);
    }
  };

  const addText = () => {
    if (!editor?.canvas) return;
    const text = new FabricIText('Double click to edit', {
      left: 100, top: 100, fontSize: 32, fontFamily: 'Poppins', fill: '#000',
    });
    editor.canvas.add(text);
    editor.canvas.setActiveObject(text);
    editor.canvas.renderAll();
  };

  const addRect = () => {
    if (!editor?.canvas) return;
    const rect = new FabricRect({
      left: 150, top: 150, width: 200, height: 200, fill: '#FF4D4D',
    });
    editor.canvas.add(rect);
    editor.canvas.setActiveObject(rect);
    editor.canvas.renderAll();
  };

  const addImage = () => {
    const url = prompt('Image URL:');
    if (!url || !editor?.canvas) return;
    FabricImage.fromURL(url).then((img) => {
      img.set({ left: 100, top: 100, scaleX: 0.5, scaleY: 0.5, sourceUrl: url });
      editor.canvas.add(img);
      editor.canvas.setActiveObject(img);
      editor.canvas.renderAll();
    }).catch(() => alert('Failed to load image'));
  };

  const deleteSelectedObject = () => {
    const active = editor?.canvas?.getActiveObject();
    if (!active) return;
    editor.canvas.remove(active);
    editor.canvas.discardActiveObject();
    setSelectedObject(null);
    editor.canvas.renderAll();
  };

  const rotateSelectedObject = (degrees) => {
    const active = editor?.canvas?.getActiveObject();
    if (!active) return;
    active.rotate((active.angle || 0) + degrees);
    editor.canvas.renderAll();
  };

  const updateSelectedObject = (properties) => {
    const active = editor?.canvas?.getActiveObject();
    if (!active) return;
    active.set(properties);
    active.setCoords();
    editor.canvas.renderAll();
    setSelectedObject(active);
  };

  const duplicateSelectedObject = () => {
    const active = editor?.canvas?.getActiveObject();
    if (!active) return;
    active.clone((clone) => {
      clone.set({ left: (active.left || 0) + 24, top: (active.top || 0) + 24 });
      editor.canvas.add(clone);
      editor.canvas.setActiveObject(clone);
      editor.canvas.renderAll();
    });
  };

  const toggleLockSelectedObject = () => {
    const active = editor?.canvas?.getActiveObject();
    if (!active) return;
    const locked = !active.lockMovementX;
    updateSelectedObject({
      lockMovementX: locked,
      lockMovementY: locked,
      lockScalingX: locked,
      lockScalingY: locked,
      lockRotation: locked,
      hasControls: !locked,
      selectable: true,
    });
  };

  const addShape = (shape) => {
    if (!editor?.canvas) return;
    const fill = getActiveKit()?.colors?.[1] || '#FF4D4D';
    const options = { left: 160, top: 150, fill, angle: 0 };
    let object;
    if (shape === 'circle') object = new fabric.Circle({ ...options, radius: 80 });
    if (shape === 'ellipse') object = new fabric.Ellipse({ ...options, rx: 120, ry: 70 });
    if (shape === 'triangle') object = new fabric.Triangle({ ...options, width: 150, height: 150 });
    if (shape === 'diamond') object = new fabric.Rect({ ...options, width: 130, height: 130, angle: 45 });
    if (shape === 'line') object = new fabric.Line([0, 0, 240, 0], { ...options, stroke: fill, strokeWidth: 8, fill: undefined });
    if (!object) object = new FabricRect({ ...options, width: 220, height: 140, rx: 18 });
    editor.canvas.add(object);
    editor.canvas.setActiveObject(object);
    editor.canvas.renderAll();
  };

  const importComputerFile = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !file.type.startsWith('image/') || !editor?.canvas) return;
    const reader = new FileReader();
    reader.onload = () => FabricImage.fromURL(reader.result).then((image) => {
      const scale = Math.min(420 / image.width, 260 / image.height, 1);
      image.set({ left: 80, top: 80, scaleX: scale, scaleY: scale, sourceUrl: reader.result, assetName: file.name });
      editor.canvas.add(image);
      editor.canvas.setActiveObject(image);
      editor.canvas.renderAll();
    }).catch(() => setError('Could not load that image file.'));
    reader.onerror = () => setError('Could not read that image file.');
    reader.readAsDataURL(file);
  };

  const uploadLogo = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      setLogoUrl(String(reader.result || ''));
      setLogoRemoved(false);
    };
    reader.onerror = () => setError('Could not read that logo file.');
    reader.readAsDataURL(file);
  };

  const openAssetLibrary = async () => {
    try {
      const { data } = await listAssets('card');
      setAssetLibrary(data || []);
      setShowAssetLibrary(true);
    } catch {
      setError('Could not load BrandOS assets.');
    }
  };

  const importSavedAsset = async (asset) => {
    try {
      const { data } = await getAsset(asset._id);
      const elements = data.data?.elements || [];
      loadCanvasElements(elements, false);
      setShowAssetLibrary(false);
      setAiNote(`Imported layers from ${asset.name}.`);
    } catch {
      setError('Could not import that BrandOS asset.');
    }
  };

  const renderFinalCard = async () => {
    if (!editor?.canvas || !detailsAreValid) return;
    if (manualEditsRef.current && !window.confirm('Re-rendering will replace your manual layer edits. Continue?')) return;

    const canvas = editor.canvas;
    const kit = getActiveKit() || {};
    const renderKit = {
      ...kit,
      colors: kitColors.length ? kitColors : kit.colors,
      fonts: { ...kit.fonts, heading: headingFont, body: bodyFont },
    };
    const { width, height } = template.dimensions;
    const run = ++renderRunRef.current;
    renderingTemplateRef.current = true;
    manualEditsRef.current = false;
    setError('');
    setCanvasDimensions({ width, height });
    canvas.clear();

    const elements = activeDesign.build({
      name: contactName.trim(),
      phone: phone.trim(),
      email: email.trim(),
      jobTitle: jobTitle.trim(),
      company: company.trim(),
      website: website.trim(),
      address: address.trim(),
    }, renderKit, { width, height });
    elements.forEach((element) => {
      element.set({ visible: true, opacity: 1 });
      element.setCoords();
      canvas.add(element);
    });

    const qrValue = `BEGIN:VCARD\nVERSION:3.0\nFN:${contactName.trim()}\nTEL:${phone.trim()}\nEMAIL:${email.trim()}\n${website.trim() ? `URL:${website.trim()}\n` : ''}END:VCARD`;
    const qrTasks = [QRCode.toDataURL(qrValue, {
      width: 120,
      margin: 1,
      color: { dark: '#17212B', light: '#FFFFFF' },
    }).then((qrDataUrl) => FabricImage.fromURL(qrDataUrl)).then((qrImage) => {
      if (run !== renderRunRef.current) return;
      qrImage.set({ left: width - 104, top: height - 96, scaleX: 0.64, scaleY: 0.64, visible: true, opacity: 1 });
      qrImage.setCoords();
      canvas.add(qrImage);
    }).catch(() => setError('The card rendered, but the QR code could not be created.'))];

    const resolvedLogoUrl = logoRemoved ? '' : (logoUrl || kit.logoUrl || '');
    if (resolvedLogoUrl) {
      qrTasks.push(FabricImage.fromURL(resolvedLogoUrl, { crossOrigin: 'anonymous' }).then((logo) => {
        if (run !== renderRunRef.current) return;
        const scale = Math.min(116 / logo.width, 70 / logo.height);
        logo.set({ left: width - 148, top: 24, scaleX: scale, scaleY: scale, visible: true, opacity: 1 });
        logo.setCoords();
        canvas.add(logo);
      }).catch(() => {}));
    }

    try {
      await Promise.all(qrTasks);
    } finally {
      if (run === renderRunRef.current) {
        canvas.getObjects().forEach((object) => {
          object.set({ visible: true, opacity: 1 });
          object.setCoords();
        });
        canvas.calcOffset();
        canvas.requestRenderAll?.();
        canvas.renderAll();
        renderingTemplateRef.current = false;
        setAiNote('Card rendered. Select any layer to refine its position or styling.');
      }
    }
  };

  useEffect(() => {
    if (!editor?.canvas) return undefined;
    const markManualEdit = () => {
      if (!renderingTemplateRef.current) manualEditsRef.current = true;
    };
    editor.canvas.on('object:added', markManualEdit);
    editor.canvas.on('object:modified', markManualEdit);
    editor.canvas.on('object:removed', markManualEdit);
    return () => {
      editor.canvas.off('object:added', markManualEdit);
      editor.canvas.off('object:modified', markManualEdit);
      editor.canvas.off('object:removed', markManualEdit);
    };
  }, [editor?.canvas]);

  useEffect(() => {
    const kit = getActiveKit();
    if (!kit) return;
    setKitColors(kit.colors?.length ? [...kit.colors] : ['#17212B', '#E85D3F', '#FFFFFF', '#F4C95D']);
    setHeadingFont(kit.fonts?.heading || 'Poppins');
    setBodyFont(kit.fonts?.body || 'Inter');
    setLogoUrl(kit.logoUrl || '');
    setLogoRemoved(false);
  }, [selectedKit, kits]);

  useEffect(() => {
    if (!editor?.canvas || !detailsAreValid || !selectedKit) return undefined;
    const timer = setTimeout(() => renderFinalCard(), 300);
    return () => clearTimeout(timer);
  }, [editor, detailsAreValid, contactName, phone, email, jobTitle, company, website, address, selectedKit, selectedDesign, templateKey, kitColors, headingFont, bodyFont, logoUrl, logoRemoved]);

  const exportCard = (format) => {
    if (!editor?.canvas) return;
    const fileName = (name.trim() || contactName.trim() || 'brandos-card').replace(/[^a-z0-9-_]+/gi, '-').toLowerCase();
    if (format === 'svg') {
      const blob = new Blob([editor.canvas.toSVG()], { type: 'image/svg+xml' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${fileName}.svg`;
      link.click();
      URL.revokeObjectURL(url);
      return;
    }
    const link = document.createElement('a');
    link.href = editor.canvas.toDataURL({ format: 'png', multiplier: 2 });
    link.download = `${fileName}.png`;
    link.click();
  };

  const clearCanvas = () => {
    if (!editor?.canvas) return;
    editor.canvas.clear();
    editor.canvas.renderAll();
  };

  const handleSave = async () => {
    if (!selectedKit) { setError('Select a brand kit'); return; }
    setSaving(true);
    setError('');
    try {
      const objects = editor?.canvas?.getObjects() || [];
      const elements = objects.map((obj) => ({
        type: obj.type === 'i-text' || obj.type === 'textbox' ? 'text' : obj.type,
        left: obj.left,
        top: obj.top,
        width: obj.width,
        height: obj.height,
        fill: obj.fill,
        fontSize: obj.fontSize,
        fontFamily: obj.fontFamily,
        fontWeight: obj.fontWeight,
        angle: obj.angle,
        text: obj.text,
        textAlign: obj.textAlign,
        backgroundColor: obj.backgroundColor,
        padding: obj.padding,
        opacity: obj.opacity,
        scaleX: obj.scaleX,
        scaleY: obj.scaleY,
        src: obj.type === 'image' ? obj.sourceUrl || obj.getSrc?.() : undefined,
      }));

      const payload = {
        brandKit: selectedKit,
        type: 'card',
        name: name || 'Untitled Card',
        data: {
          template: templateKey,
          design: selectedDesign,
          dimensions: template.dimensions,
          contactInfo: { name: contactName, phone, email, jobTitle, company, website, address },
          elements,
        },
      };

      if (isNew) {
        await createAsset(payload);
      } else {
        await updateAsset(id, payload);
      }
      navigate('/assets');
    } catch (err) {
      setError(err.response?.data?.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card-studio">
      <div className="page-header card-studio-header">
        <div>
          <p className="eyebrow">BrandOS / Studio</p>
          <h1 className="page-title">{isNew ? 'New Card' : 'Edit Card'}</h1>
          <p className="card-studio-subtitle">Build a polished identity card from a brief, then refine every layer.</p>
        </div>
        <div className="card-studio-header-actions">
          <select className="form-input" value={templateKey} onChange={(e) => applyTemplate(e.target.value)} aria-label="Card format">
            <option value="business">Business card</option>
            <option value="social">Social card</option>
          </select>
          <select className="form-input" value={selectedKit} onChange={(e) => setSelectedKit(e.target.value)} aria-label="Brand kit">
            <option value="">Select brand kit</option>
            {kits.map((k) => <option key={k._id} value={k._id}>{k.name}</option>)}
          </select>
        </div>
      </div>

      {error && <div className="error">{error}</div>}
      {aiNote && <div className="studio-note">{aiNote}</div>}

      <div className="card-studio-layout">
        <aside className="card-brief-panel">
          <section className="brief-section">
            <p className="brief-kicker">01 / Your brief</p>
            <h2>What should this card feel like?</h2>
            <textarea
              className="form-input brief-prompt"
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="A clean premium business card for a modern food company..."
              onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') handleAiGenerate(); }}
            />
            <div className="brief-actions">
              <select className="form-input" value={aiTone} onChange={(e) => setAiTone(e.target.value)} aria-label="Design tone">
                <option value="professional">Professional</option>
                <option value="fun">Fun</option>
                <option value="luxury">Luxury</option>
                <option value="urgent">Urgent / Sale</option>
              </select>
              <button className="btn btn-primary" onClick={handleAiGenerate} disabled={aiLoading || saving}>
                {aiLoading ? 'Generating…' : 'Generate with AI'}
              </button>
            </div>
            <button className="text-action" onClick={handleAiCopy} disabled={copyLoading || saving}>
              {copyLoading ? 'Writing copy…' : 'Generate copy only'}
            </button>
          </section>

          <section className="brief-section">
            <p className="brief-kicker">02 / Contact details</p>
            <h2>Make it unmistakably yours.</h2>
            <div className="brief-fields">
              <label>Name *<input className="form-input" value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Your full name" required aria-required="true" /></label>
              <label>Phone *<input className="form-input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+1 555 010 2040" type="tel" pattern="[+()0-9.\- ]{7,}" required aria-required="true" /></label>
              <label>Email *<input className="form-input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" type="email" required aria-required="true" /></label>
              <label>Job title<input className="form-input" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="Creative Director" /></label>
              <label>Company<input className="form-input" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Your company" /></label>
              <label>Website<input className="form-input" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="yourcompany.com" /></label>
              <label>Address<input className="form-input" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="City, region" /></label>
              <label>Card name<input className="form-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Campaign or card name" /></label>
            </div>
            <p className={`validation-hint ${detailsAreValid ? 'valid' : ''}`} role="status">
              {detailsAreValid ? 'Contact details are ready to render.' : 'Enter a name, valid phone number, and valid email to render.'}
            </p>
            {website.trim() && !/^(https?:\/\/)?([\da-z.-]+\.[a-z.]{2,})([\/\w .-]*)*\/?$/i.test(website.trim()) && (
              <p className="field-validation-error">Enter a valid website address.</p>
            )}
            <div className="logo-controls">
              {logoUrl && !logoRemoved && <img className="logo-preview" src={logoUrl} alt="Selected card logo" />}
              <button className="btn btn-secondary" type="button" onClick={() => logoInputRef.current?.click()}>Upload logo</button>
              {logoUrl && !logoRemoved && <button className="text-action" type="button" onClick={() => { setLogoUrl(''); setLogoRemoved(true); }}>Remove logo</button>}
              <input ref={logoInputRef} type="file" accept="image/*" onChange={uploadLogo} hidden />
            </div>
          </section>

          <section className="brief-section brief-section-last">
            <p className="brief-kicker">03 / Design</p>
            <div className="template-grid">
              {cardTemplates.map((design) => (
                <button
                  className={`template-option ${selectedDesign === design.id ? 'active' : ''}`}
                  key={design.id}
                  type="button"
                  onClick={() => setSelectedDesign(design.id)}
                  aria-pressed={selectedDesign === design.id}
                  aria-label={`Use ${design.name} card template`}
                >
                  <span className={`template-thumb template-thumb-${design.id}`} style={{ '--swatch-primary': kitColors[0] || '#17212B', '--swatch-accent': kitColors[1] || '#E85D3F', '--swatch-paper': kitColors[2] || '#FFFFFF' }}>
                    <span className="template-thumb-name">{contactName.trim() || 'Your name'}</span>
                    <span className="template-thumb-detail">{company || jobTitle || 'Phone · Email'}</span>
                  </span>
                  <span className="template-option-name">{design.name}</span>
                </button>
              ))}
            </div>
            <div className="brand-customization">
              <div className="kit-color-controls" aria-label="Brand colors">
                {kitColors.map((color, index) => (
                  <label className="kit-color-control" key={`${selectedKit}-${index}`}>
                    <span>Color {index + 1}</span>
                    <input type="color" value={/^#[\da-f]{6}$/i.test(color) ? color : '#17212B'} onChange={(e) => setKitColors((current) => current.map((value, colorIndex) => colorIndex === index ? e.target.value : value))} aria-label={`Brand color ${index + 1}`} />
                  </label>
                ))}
              </div>
              <div className="font-controls">
                <label>Heading font<select className="form-input" value={headingFont} onChange={(e) => setHeadingFont(e.target.value)}><option>Poppins</option><option>Inter</option><option>Georgia</option><option>Arial</option><option>Verdana</option><option>Tahoma</option></select></label>
                <label>Body font<select className="form-input" value={bodyFont} onChange={(e) => setBodyFont(e.target.value)}><option>Inter</option><option>Poppins</option><option>Georgia</option><option>Arial</option><option>Verdana</option><option>Tahoma</option></select></label>
              </div>
            </div>
            <p className="brief-kicker finish-kicker">04 / Finish</p>
            <div className="brief-export-actions">
              <button className="btn btn-secondary" onClick={() => exportCard('png')}>Export PNG</button>
              <button className="btn btn-secondary" onClick={() => exportCard('svg')}>Export SVG</button>
            </div>
            {showAssetLibrary && (
              <div className="asset-library-popover">
                <div className="asset-library-heading"><strong>BrandOS card assets</strong><button className="icon-button" onClick={() => setShowAssetLibrary(false)} aria-label="Close asset library">×</button></div>
                {assetLibrary.length === 0 ? <p className="asset-library-empty">No saved card assets yet.</p> : assetLibrary.map((asset) => (
                  <button className="asset-library-item" key={asset._id} onClick={() => importSavedAsset(asset)}>{asset.name}</button>
                ))}
              </div>
            )}
          </section>
        </aside>

        <section className="card-preview-panel">
          <div className="preview-heading">
            <div><p className="brief-kicker">Live canvas</p><h2>Front of card</h2></div>
            <span className="preview-size">{template.dimensions.width} × {template.dimensions.height}</span>
          </div>
          {selectedObject && (
            <div className="element-inspector">
              <span className="inspector-label">Selected {selectedObject.type}</span>
              {(selectedObject.type === 'i-text' || selectedObject.type === 'textbox') && (
                <>
                  <input className="color-input" type="color" value={typeof selectedObject.fill === 'string' && selectedObject.fill.startsWith('#') ? selectedObject.fill : '#000000'} onChange={(e) => updateSelectedObject({ fill: e.target.value })} aria-label="Text color" />
                  <input className="inspector-number" type="number" min="8" max="180" value={Math.round(selectedObject.fontSize || 24)} onChange={(e) => updateSelectedObject({ fontSize: Number(e.target.value) || 24 })} aria-label="Font size" />
                  <button className={`inspector-button ${selectedObject.fontWeight >= 700 ? 'active' : ''}`} onClick={() => updateSelectedObject({ fontWeight: selectedObject.fontWeight >= 700 ? 400 : 700 })}>B</button>
                  <button className={`inspector-button ${selectedObject.fontStyle === 'italic' ? 'active' : ''}`} onClick={() => updateSelectedObject({ fontStyle: selectedObject.fontStyle === 'italic' ? 'normal' : 'italic' })}>I</button>
                  <select className="inspector-select" value={selectedObject.textAlign || 'left'} onChange={(e) => updateSelectedObject({ textAlign: e.target.value })} aria-label="Text alignment">
                    <option value="left">Left</option><option value="center">Center</option><option value="right">Right</option>
                  </select>
                </>
              )}
              {selectedObject.type !== 'i-text' && selectedObject.type !== 'textbox' && selectedObject.type !== 'image' && (
                <input className="color-input" type="color" value={typeof selectedObject.fill === 'string' && selectedObject.fill.startsWith('#') ? selectedObject.fill : '#FF4D4D'} onChange={(e) => updateSelectedObject({ fill: e.target.value, stroke: e.target.value })} aria-label="Element color" />
              )}
              <label className="opacity-control">Opacity <input type="range" min="0.1" max="1" step="0.05" value={selectedObject.opacity ?? 1} onChange={(e) => updateSelectedObject({ opacity: Number(e.target.value) })} /></label>
              <button className="inspector-button" onClick={duplicateSelectedObject}>Duplicate</button>
              <button className="inspector-button" onClick={() => { editor.canvas.bringToFront(selectedObject); editor.canvas.renderAll(); }}>Front</button>
              <button className="inspector-button" onClick={() => { editor.canvas.sendToBack(selectedObject); editor.canvas.renderAll(); }}>Back</button>
              <button className={`inspector-button ${selectedObject.lockMovementX ? 'active' : ''}`} onClick={toggleLockSelectedObject}>{selectedObject.lockMovementX ? 'Unlock' : 'Lock'}</button>
            </div>
          )}
          <div className="canvas-container" style={{ width: '100%', maxWidth: 1050, aspectRatio: `${template.dimensions.width} / ${template.dimensions.height}`, height: 'auto', overflow: 'hidden' }}>
            <canvas ref={canvasRef} width={template.dimensions.width} height={template.dimensions.height} style={{ width: '100%', height: '100%', display: 'block' }} />
          </div>
          <div className="canvas-toolbar">
            <button className="btn btn-sm btn-secondary" onClick={addText}>+ Text</button>
            <div className="tool-menu"><button className="btn btn-sm btn-secondary" onClick={() => addShape('rect')}>+ Shape</button><div className="shape-menu"><button onClick={() => addShape('rect')}>Rectangle</button><button onClick={() => addShape('circle')}>Circle</button><button onClick={() => addShape('ellipse')}>Ellipse</button><button onClick={() => addShape('triangle')}>Triangle</button><button onClick={() => addShape('diamond')}>Diamond</button><button onClick={() => addShape('line')}>Line</button></div></div>
            <button className="btn btn-sm btn-secondary" onClick={() => fileInputRef.current?.click()}>Upload image</button>
            <button className="btn btn-sm btn-secondary" onClick={openAssetLibrary}>BrandOS assets</button>
            <input ref={fileInputRef} type="file" accept="image/*" onChange={importComputerFile} hidden />
            <button className="btn btn-sm btn-secondary" onClick={clearCanvas}>Clear</button>
            <span className="selection-tools">
              <button className="btn btn-sm btn-secondary" onClick={() => rotateSelectedObject(-15)} disabled={!selectedObject}>↶ Rotate</button>
              <button className="btn btn-sm btn-secondary" onClick={() => rotateSelectedObject(15)} disabled={!selectedObject}>↷ Rotate</button>
              <button className="btn btn-sm btn-danger" onClick={deleteSelectedObject} disabled={!selectedObject}>Delete</button>
            </span>
            <span className="toolbar-spacer" />
            <button className="btn btn-sm btn-primary" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save card'}</button>
            <button className="btn btn-sm btn-secondary" onClick={() => navigate('/assets')}>Back</button>
          </div>
        </section>
      </div>
    </div>
  );
}

