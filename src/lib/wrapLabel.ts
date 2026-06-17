const FONT_FAMILY = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
const DEFAULT_FONT_SIZE = 11;
const LINE_HEIGHT_RATIO = 1.15;
const MIN_FONT_SIZE = 8;
const HORIZONTAL_PADDING = 8;
const VERTICAL_PADDING = 4;

let measureCtx: CanvasRenderingContext2D | null = null;

function getMeasureCtx(): CanvasRenderingContext2D | null {
  if (measureCtx) return measureCtx;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  measureCtx = canvas.getContext('2d');
  return measureCtx;
}

export function measureTextWidth(text: string, fontSize: number): number {
  const ctx = getMeasureCtx();
  if (!ctx) return text.length * fontSize * 0.55;
  ctx.font = `${fontSize}px ${FONT_FAMILY}`;
  return ctx.measureText(text).width;
}

function breakLongWord(word: string, maxWidth: number, fontSize: number): string[] {
  const parts: string[] = [];
  let chunk = '';
  for (const char of word) {
    const next = chunk + char;
    if (measureTextWidth(next, fontSize) <= maxWidth) {
      chunk = next;
    } else {
      if (chunk) parts.push(chunk);
      chunk = char;
    }
  }
  if (chunk) parts.push(chunk);
  return parts;
}

function wrapAtWidth(text: string, maxWidth: number, fontSize: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (measureTextWidth(candidate, fontSize) <= maxWidth) {
      current = candidate;
      continue;
    }

    if (current) lines.push(current);

    if (measureTextWidth(word, fontSize) > maxWidth) {
      lines.push(...breakLongWord(word, maxWidth, fontSize));
      current = '';
    } else {
      current = word;
    }
  }

  if (current) lines.push(current);
  return lines;
}

export interface WrappedLabel {
  lines: string[];
  fontSize: number;
  lineHeight: number;
}

export function wrapLabelText(
  text: string,
  maxWidth: number,
  maxHeight: number,
  baseFontSize = DEFAULT_FONT_SIZE,
): WrappedLabel | null {
  const innerWidth = maxWidth - HORIZONTAL_PADDING;
  const innerHeight = maxHeight - VERTICAL_PADDING;
  if (!text || innerWidth <= 12 || innerHeight <= MIN_FONT_SIZE) return null;

  for (let fontSize = Math.min(baseFontSize, innerHeight / LINE_HEIGHT_RATIO); fontSize >= MIN_FONT_SIZE; fontSize -= 1) {
    const lineHeight = fontSize * LINE_HEIGHT_RATIO;
    const lines = wrapAtWidth(text, innerWidth, fontSize);
    if (lines.length === 0) continue;
    if (lines.length * lineHeight <= innerHeight) {
      return { lines, fontSize, lineHeight };
    }
  }

  return null;
}
