const SMALL_NUMBERS = [
  'Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS = [
  '', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety',
];
const INDIAN_SCALES = ['', 'Thousand', 'Lakh', 'Crore', 'Arab', 'Kharab', 'Neel', 'Padma'];

function underThousandToWords(value) {
  const words = [];
  const hundreds = Math.floor(value / 100);
  const remainder = value % 100;
  if (hundreds) words.push(`${SMALL_NUMBERS[hundreds]} Hundred`);
  if (remainder >= 20) {
    words.push(TENS[Math.floor(remainder / 10)]);
    if (remainder % 10) words.push(SMALL_NUMBERS[remainder % 10]);
  } else if (remainder) {
    words.push(SMALL_NUMBERS[remainder]);
  }
  return words.join(' ');
}

function integerToIndianWords(value) {
  if (value === 0) return 'Zero';
  const groups = [];
  let remainder = value;
  let groupIndex = 0;
  while (remainder > 0) {
    const group = groupIndex === 0 ? remainder % 1000 : remainder % 100;
    if (group) {
      const scale = INDIAN_SCALES[groupIndex];
      groups.unshift(`${underThousandToWords(group)}${scale ? ` ${scale}` : ''}`);
    }
    remainder = Math.floor(remainder / (groupIndex === 0 ? 1000 : 100));
    groupIndex += 1;
    if (groupIndex > INDIAN_SCALES.length && remainder > 0) {
      throw new RangeError('Amount is too large to express in Indian numbering words.');
    }
  }
  return groups.join(' ');
}

function amountInIndianWords(amount) {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount)) {
    throw new TypeError('Amount must be a finite number.');
  }
  const absoluteAmount = Math.abs(numericAmount);
  const totalPaise = Math.round((absoluteAmount + Number.EPSILON) * 100);
  if (!Number.isSafeInteger(totalPaise)) {
    throw new RangeError('Amount is too large to express in Indian numbering words.');
  }

  const rupees = Math.floor(totalPaise / 100);
  const paise = totalPaise % 100;
  const rupeeLabel = rupees === 1 && paise === 0 ? 'Rupee' : 'Rupees';
  const parts = [`${rupeeLabel} ${integerToIndianWords(rupees)}`];
  if (paise) parts.push(`${integerToIndianWords(paise)} Paise`);
  return `${numericAmount < 0 ? 'Minus ' : ''}${parts.join(' and ')} Only`;
}

module.exports = { amountInIndianWords };
