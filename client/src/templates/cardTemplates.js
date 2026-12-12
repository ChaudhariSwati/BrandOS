import { fabric as fabricModule } from 'fabric';

const fabric = fabricModule?.fabric || fabricModule;
const fallbackColors = ['#17212B', '#E85D3F', '#FFFFFF', '#F4C95D'];

function contrastColor(color) {
  const hex = String(color || '#FFFFFF').replace('#', '');
  if (!/^[\da-f]{3}([\da-f]{3})?$/i.test(hex)) return '#17212B';
  const normalized = hex.length === 3 ? hex.split('').map((part) => part + part).join('') : hex;
  const channels = [0, 2, 4].map((index) => parseInt(normalized.slice(index, index + 2), 16) / 255)
    .map((channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
  const luminance = (0.2126 * channels[0]) + (0.7152 * channels[1]) + (0.0722 * channels[2]);
  return luminance > 0.179 ? '#17212B' : '#FFFFFF';
}

function makeText(text, options) {
  return new fabric.Textbox(String(text), {
    fontFamily: options.fontFamily,
    fontSize: options.fontSize,
    fontWeight: options.fontWeight || 500,
    fill: contrastColor(options.background),
    left: options.left,
    top: options.top,
    width: options.width,
    textAlign: options.textAlign || 'left',
    splitByGrapheme: true,
  });
}

function makeRect(left, top, width, height, fill, options = {}) {
  return new fabric.Rect({ left, top, width, height, fill, rx: options.rx || 0, ry: options.rx || 0 });
}

function values(info = {}) {
  return [
    { label: 'Phone', value: info.phone },
    { label: 'Email', value: info.email },
    { label: 'Website', value: info.website },
    { label: 'Address', value: info.address },
  ].filter((item) => String(item.value || '').trim());
}

function dimensions(size = {}) {
  if (typeof size === 'string') return size === 'social' ? { width: 1200, height: 675 } : { width: 1050, height: 600 };
  return { width: size.width || 1050, height: size.height || 600 };
}

function theme(kit = {}) {
  const colors = kit.colors?.length ? kit.colors : fallbackColors;
  return {
    colors,
    heading: kit.fonts?.heading || 'Poppins',
    body: kit.fonts?.body || 'Inter',
  };
}

function addDetails(elements, info, style) {
  const detailRows = values(info);
  detailRows.forEach((item, index) => {
    elements.push(makeText(`${item.label}  ${item.value}`, {
      ...style,
      top: style.top + (index * style.gap),
      fontSize: style.fontSize,
      fontWeight: item.label === 'Email' ? 500 : 400,
    }));
  });
}

function buildMinimal(info, kit, size) {
  const { width, height } = dimensions(size);
  const colors = theme(kit);
  const background = colors.colors[2] || '#FFFFFF';
  const elements = [makeRect(0, 0, width, height, background)];
  elements.push(makeRect(0, 0, 14, height, colors.colors[1] || colors.colors[0]));
  elements.push(makeText(info.name, { left: 64, top: 72, width: width - 310, fontSize: 54, fontWeight: 700, fontFamily: colors.heading, background }));
  if (info.jobTitle) elements.push(makeText(info.jobTitle, { left: 66, top: 145, width: width - 310, fontSize: 25, fontFamily: colors.body, background }));
  if (info.company) elements.push(makeText(info.company, { left: 66, top: info.jobTitle ? 184 : 150, width: width - 310, fontSize: 20, fontFamily: colors.body, background }));
  addDetails(elements, info, { left: 66, top: info.jobTitle ? 246 : 220, width: width - 310, fontSize: 20, fontFamily: colors.body, background, gap: 48 });
  return elements;
}

function buildBoldSidebar(info, kit, size) {
  const { width, height } = dimensions(size);
  const colors = theme(kit);
  const sidebar = colors.colors[0] || fallbackColors[0];
  const accent = colors.colors[1] || fallbackColors[1];
  const paper = colors.colors[2] || '#FFFFFF';
  const elements = [makeRect(0, 0, width, height, paper), makeRect(0, 0, 310, height, sidebar), makeRect(310, 0, 12, height, accent)];
  elements.push(makeText(info.company || kit.name || '', { left: 42, top: 70, width: 226, fontSize: 25, fontWeight: 700, fontFamily: colors.heading, background: sidebar, textAlign: 'center' }));
  elements.push(makeText(info.name, { left: 370, top: 82, width: width - 600, fontSize: 50, fontWeight: 700, fontFamily: colors.heading, background: paper }));
  if (info.jobTitle) elements.push(makeText(info.jobTitle, { left: 372, top: 148, width: width - 600, fontSize: 24, fontFamily: colors.body, background: paper }));
  addDetails(elements, info, { left: 372, top: info.jobTitle ? 224 : 195, width: width - 600, fontSize: 19, fontFamily: colors.body, background: paper, gap: 49 });
  return elements;
}

function buildCentered(info, kit, size) {
  const { width, height } = dimensions(size);
  const colors = theme(kit);
  const background = colors.colors[2] || '#FFFFFF';
  const accent = colors.colors[1] || colors.colors[0];
  const elements = [makeRect(0, 0, width, height, background), makeRect(width * 0.39, 54, width * 0.22, 8, accent, { rx: 4 })];
  elements.push(makeText(info.name, { left: width * 0.12, top: 95, width: width * 0.76, fontSize: 52, fontWeight: 700, fontFamily: colors.heading, background, textAlign: 'center' }));
  if (info.jobTitle || info.company) {
    elements.push(makeText([info.jobTitle, info.company].filter(Boolean).join('  ·  '), { left: width * 0.12, top: 164, width: width * 0.76, fontSize: 23, fontFamily: colors.body, background, textAlign: 'center' }));
  }
  const detailRows = values(info);
  detailRows.forEach((item, index) => {
    const column = index % 2;
    const row = Math.floor(index / 2);
    elements.push(makeText(`${item.label}  ${item.value}`, {
      left: width * (column ? 0.52 : 0.12),
      top: 260 + (row * 58),
      width: width * 0.36,
      fontSize: 19,
      fontFamily: colors.body,
      background,
      textAlign: column ? 'left' : 'right',
    }));
  });
  return elements;
}

function buildSplit(info, kit, size) {
  const { width, height } = dimensions(size);
  const colors = theme(kit);
  const leftBackground = colors.colors[0] || fallbackColors[0];
  const rightBackground = colors.colors[2] || '#FFFFFF';
  const elements = [makeRect(0, 0, width * 0.42, height, leftBackground), makeRect(width * 0.42, 0, width * 0.58, height, rightBackground)];
  elements.push(makeText(info.name, { left: 52, top: 142, width: width * 0.34, fontSize: 40, fontWeight: 700, fontFamily: colors.heading, background: leftBackground, textAlign: 'center' }));
  if (info.jobTitle) elements.push(makeText(info.jobTitle, { left: 48, top: 210, width: width * 0.35, fontSize: 21, fontFamily: colors.body, background: leftBackground, textAlign: 'center' }));
  if (info.company) elements.push(makeText(info.company, { left: 48, top: info.jobTitle ? 252 : 220, width: width * 0.35, fontSize: 20, fontFamily: colors.body, background: leftBackground, textAlign: 'center' }));
  addDetails(elements, info, { left: width * 0.48, top: 114, width: width * 0.43, fontSize: 20, fontFamily: colors.body, background: rightBackground, gap: 60 });
  return elements;
}

function buildDark(info, kit, size) {
  const { width, height } = dimensions(size);
  const colors = theme(kit);
  const background = colors.colors[0] || fallbackColors[0];
  const accent = colors.colors[1] || fallbackColors[1];
  const elements = [makeRect(0, 0, width, height, background), makeRect(62, 60, 110, 8, accent, { rx: 4 })];
  elements.push(makeText(info.name, { left: 62, top: 104, width: width - 310, fontSize: 52, fontWeight: 700, fontFamily: colors.heading, background }));
  if (info.jobTitle || info.company) {
    elements.push(makeText([info.jobTitle, info.company].filter(Boolean).join('  ·  '), { left: 64, top: 176, width: width - 310, fontSize: 23, fontFamily: colors.body, background }));
  }
  addDetails(elements, info, { left: 64, top: 258, width: width - 310, fontSize: 20, fontFamily: colors.body, background, gap: 52 });
  return elements;
}

export const cardTemplates = [
  { id: 'minimal', name: 'Minimal', build: buildMinimal },
  { id: 'boldSidebar', name: 'Bold Sidebar', build: buildBoldSidebar },
  { id: 'centered', name: 'Centered', build: buildCentered },
  { id: 'split', name: 'Split', build: buildSplit },
  { id: 'dark', name: 'Dark', build: buildDark },
];

export default cardTemplates;
