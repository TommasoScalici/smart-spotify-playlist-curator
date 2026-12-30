import { type ClassValue, clsx } from 'clsx';
import { formatDistanceToNow } from 'date-fns';
import { twMerge } from 'tailwind-merge';

const NAMED_HTML_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  apos: "'",
  gt: '>',
  lt: '<',
  nbsp: ' ',
  quot: '"'
};

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/**
 * Pure string HTML entity decoder (never uses innerHTML or DOMParser).
 */
export function decodeHtmlEntities(input: string): string {
  if (!input || !input.includes('&')) return input;

  return input.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (full, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const codePoint = Number.parseInt(entity.slice(2), 16);
      if (Number.isInteger(codePoint) && codePoint > 0 && codePoint <= 0x10ffff) {
        return String.fromCodePoint(codePoint);
      }
      return full;
    }

    if (entity.startsWith('#')) {
      const codePoint = Number.parseInt(entity.slice(1), 10);
      if (Number.isInteger(codePoint) && codePoint > 0 && codePoint <= 0x10ffff) {
        return String.fromCodePoint(codePoint);
      }
      return full;
    }

    const mapped = NAMED_HTML_ENTITIES[entity.toLowerCase()];
    return mapped ?? full;
  });
}

export function formatRelativeTime(isoDate: null | string | undefined): string {
  if (!isoDate) return 'Never';
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return 'Never';
  return formatDistanceToNow(parsed, { addSuffix: true });
}
