import type { BulkCsvRow } from '../types/studio';

/**
 * Parses a single RFC-4180 CSV line supporting quoted commas and escaped quotes.
 */
function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

/**
 * Parses uploaded CSV text into BulkCsvRow entries (max 50 rows per batch).
 * Supports header row matching business/name, offer, deadline, cta (or positional columns).
 */
export function parseBulkCsv(csvText: string, maxRows = 50): BulkCsvRow[] {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) return [];

  const firstCells = parseCsvLine(lines[0]).map((c) => c.toLowerCase());
  const hasHeader = firstCells.some(
    (c) => c.includes('business') || c.includes('name') || c.includes('offer')
  );

  let businessIdx = 0;
  let offerIdx = 1;
  let deadlineIdx = 2;
  let ctaIdx = 3;
  let startRow = 0;

  if (hasHeader) {
    startRow = 1;
    const findIdx = (terms: string[], fallback: number) => {
      const idx = firstCells.findIndex((c) => terms.some((t) => c.includes(t)));
      return idx >= 0 ? idx : fallback;
    };
    businessIdx = findIdx(['business', 'company', 'brand', 'name'], 0);
    offerIdx = findIdx(['offer', 'promo', 'deal', 'discount'], 1);
    deadlineIdx = findIdx(['deadline', 'date', 'expiry', 'until'], 2);
    ctaIdx = findIdx(['cta', 'call', 'action'], 3);
  }

  const rows: BulkCsvRow[] = [];
  for (let i = startRow; i < lines.length && rows.length < maxRows; i += 1) {
    const cells = parseCsvLine(lines[i]);
    const businessName = (cells[businessIdx] || '').trim();
    const offer = (cells[offerIdx] || '').trim();
    if (!businessName && !offer) continue;
    rows.push({
      id: `bulk-${i}-${Date.now()}`,
      businessName: businessName || `Business ${rows.length + 1}`,
      offer: offer || 'Special limited-time offer',
      deadline: (cells[deadlineIdx] || '').trim() || undefined,
      cta: (cells[ctaIdx] || '').trim() || undefined,
      status: 'pending',
    });
  }

  return rows;
}

/**
 * Estimates total API requests for a bulk CSV batch.
 * Each row uses 1 script-generation request (optional) + 1 TTS request.
 */
export function estimateBulkRequests(rowCount: number, useAiCopy: boolean): {
  aiRequests: number;
  ttsRequests: number;
  totalRequests: number;
} {
  const safeCount = Math.max(0, Math.floor(rowCount));
  const aiRequests = useAiCopy ? safeCount : 0;
  const ttsRequests = safeCount;
  return {
    aiRequests,
    ttsRequests,
    totalRequests: aiRequests + ttsRequests,
  };
}

/**
 * Replaces placeholders like {{business}}, {{offer}}, {{deadline}}, {{cta}} in a script template.
 */
export function renderBulkTemplateScript(templateText: string, row: BulkCsvRow): string {
  const deadline = row.deadline || 'a limited time';
  const cta = row.cta || 'DM us today';
  return templateText
    .replace(/\{\{\s*business(?:_?name)?\s*\}\}/gi, row.businessName)
    .replace(/\{\{\s*offer\s*\}\}/gi, row.offer)
    .replace(/\{\{\s*deadline\s*\}\}/gi, deadline)
    .replace(/\{\{\s*cta\s*\}\}/gi, cta);
}

export const SAMPLE_BULK_CSV = `business,offer,deadline,cta
Madras Bakes,25% off custom birthday cakes,Jan 31,DM CAKE to order
Aura Silks,Flat 30% off festive sarees,Feb 15,Comment SILK for catalog
ByteBill Studio,Free billing software setup for 1 year,Mar 10,Comment DEMO to book`;
