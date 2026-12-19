import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from 'docx';
import * as XLSX from 'xlsx';
import PptxGenJS from 'pptxgenjs';

export type OfficeTool = 'word' | 'excel' | 'ppt';

export type WordBlockKind = 'heading' | 'paragraph' | 'bullets';

export interface WordSection {
  id: string;
  kind: WordBlockKind;
  text: string;
}

export interface WordDocumentData {
  title: string;
  subtitle: string;
  author: string;
  dateLabel: string;
  sections: WordSection[];
}

export interface ExcelSheetData {
  sheetName: string;
  headers: string[];
  rows: string[][];
}

export type PptThemeId = 'cyber-void' | 'neon-pulse' | 'executive-dark';

export interface PptThemeSpec {
  id: PptThemeId;
  label: string;
  bgHex: string;
  surfaceHex: string;
  accentHex: string;
  secondaryHex: string;
  textHex: string;
  mutedHex: string;
}

export const PPT_THEMES: readonly PptThemeSpec[] = [
  {
    id: 'cyber-void',
    label: 'Cyber Void',
    bgHex: '07080F',
    surfaceHex: '101426',
    accentHex: '00F0FF',
    secondaryHex: 'A855F7',
    textHex: 'EEF6FF',
    mutedHex: '94A3B8',
  },
  {
    id: 'neon-pulse',
    label: 'Neon Pulse',
    bgHex: '0B0714',
    surfaceHex: '171029',
    accentHex: 'FF2A85',
    secondaryHex: '00F0FF',
    textHex: 'FFF0F7',
    mutedHex: 'B8A6C9',
  },
  {
    id: 'executive-dark',
    label: 'Executive Slate',
    bgHex: '0F172A',
    surfaceHex: '1E293B',
    accentHex: '38BDF8',
    secondaryHex: '94A3B8',
    textHex: 'F8FAFC',
    mutedHex: 'CBD5E1',
  },
];

export interface PptSlide {
  id: string;
  title: string;
  bullets: string[];
  notes: string;
}

export interface PptDeckData {
  deckTitle: string;
  subtitle: string;
  theme: PptThemeId;
  slides: PptSlide[];
}

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
}

function safeFileSlug(raw: string, fallback: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || fallback
  );
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function cleanTopicFromPrompt(prompt: string): string {
  const stripped = prompt
    .replace(/^\s*(?:hey|hello|hi)\s+bytes?[,.:!?\s-]*/i, '')
    .replace(/\b\d+\s*[- ]?\s*slides?\b/gi, ' ')
    .replace(
      /\b(?:please|can you|could you|byte|write|draft|create|make|build|generate|prepare|export|save|business\s+letter|cover\s+letter|meeting\s+notes|resume|curriculum|a|an|the|me|for me|for|in|on|about|using|with|ms|microsoft|word|document|doc|docx|excel|spreadsheet|sheet|xlsx|csv|powerpoint|power\s+point|presentation|slides?|deck|ppt|pptx)\b/gi,
      ' '
    )
    .replace(/^[\s,.:;!?-]+|[\s,.:;!?-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!stripped) return '';
  return stripped.charAt(0).toUpperCase() + stripped.slice(1);
}

function todayFormatted(): string {
  return new Date().toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

/* ============================================================================
 * 1. WORD WRITER — Offline Generator & .DOCX / .DOC Export
 * ============================================================================ */

export function generateWordDraft(prompt: string): WordDocumentData {
  const lower = prompt.toLowerCase();
  const topic = cleanTopicFromPrompt(prompt);
  const dateLabel = todayFormatted();

  if (/\b(letter|cover\s+letter|business\s+letter|email)\b/.test(lower)) {
    const subject = topic || 'Partnership Opportunity';
    return {
      title: `Business Letter — ${subject}`,
      subtitle: 'Formal Correspondence',
      author: 'Byte Office Studio',
      dateLabel,
      sections: [
        {
          id: makeId('w'),
          kind: 'paragraph',
          text: `${dateLabel}\n\nRecipient Name\nTitle & Organization\nCity, State / Postal Code`,
        },
        { id: makeId('w'), kind: 'heading', text: `Subject: ${subject}` },
        {
          id: makeId('w'),
          kind: 'paragraph',
          text: 'Dear Hiring Manager / Partner,\n\nI am writing to formally follow up regarding this initiative and outline how our team can deliver clear, measurable results on an accelerated schedule. We have reviewed the core requirements and prepared a streamlined execution plan focused on quality, reliability, and transparent milestones.',
        },
        { id: makeId('w'), kind: 'heading', text: 'Key Highlights' },
        {
          id: makeId('w'),
          kind: 'bullets',
          text: 'Clear project scope with weekly milestone check-ins\nQuality assurance and performance validation before delivery\nDedicated post-launch support and concise documentation',
        },
        {
          id: makeId('w'),
          kind: 'paragraph',
          text: 'I would welcome the opportunity to discuss the next steps at your convenience. Please reply with a time that works best for a brief call this week.\n\nSincerely,\nYour Name\nYour Title · Your Organization\nemail@example.com · (555) 010-2040',
        },
      ],
    };
  }

  if (/\b(resume|cv|curriculum)\b/.test(lower)) {
    const role = topic || 'Software Engineer';
    return {
      title: 'Your Full Name',
      subtitle: `${role} · City, Country · email@example.com · github.com/username`,
      author: 'Byte Office Studio',
      dateLabel,
      sections: [
        { id: makeId('w'), kind: 'heading', text: 'Professional Summary' },
        {
          id: makeId('w'),
          kind: 'paragraph',
          text: `Results-driven ${role} with hands-on experience designing reliable, user-centered systems from concept to production. Skilled in turning ambiguous requirements into clean, maintainable solutions with measurable business impact.`,
        },
        { id: makeId('w'), kind: 'heading', text: 'Core Skills' },
        {
          id: makeId('w'),
          kind: 'bullets',
          text: 'System Architecture, API Design & Full-Stack Development\nPerformance Optimization, Automated Testing & Debugging\nCross-Functional Collaboration, Documentation & Mentoring',
        },
        { id: makeId('w'), kind: 'heading', text: 'Experience' },
        {
          id: makeId('w'),
          kind: 'paragraph',
          text: 'Senior Developer · Acme Digital Systems (2023 – Present)\nLed core platform improvements that reduced page load latency by 42% and simplified internal deployment workflows across three product teams.',
        },
        {
          id: makeId('w'),
          kind: 'bullets',
          text: 'Shipped customer-facing dashboards used daily by 12,000+ active users\nIntroduced automated CI validation, cutting regression bugs by 55%\nPartnered directly with design and product leads to define release priorities',
        },
        { id: makeId('w'), kind: 'heading', text: 'Education' },
        {
          id: makeId('w'),
          kind: 'paragraph',
          text: 'B.S. in Computer Science · State University (Graduated 2020)',
        },
      ],
    };
  }

  if (/\b(meeting|notes|minutes|agenda)\b/.test(lower)) {
    const titleTopic = topic || 'Weekly Team Sync';
    return {
      title: `Meeting Notes — ${titleTopic}`,
      subtitle: `Session Summary · ${dateLabel}`,
      author: 'Byte Office Studio',
      dateLabel,
      sections: [
        { id: makeId('w'), kind: 'heading', text: 'Attendees & Objective' },
        {
          id: makeId('w'),
          kind: 'paragraph',
          text: `Objective: Review progress on ${titleTopic}, align on open decisions, and confirm owners for next week's milestones.\nAttendees: Project Lead, Engineering, Design, Operations.`,
        },
        { id: makeId('w'), kind: 'heading', text: 'Key Discussion Points' },
        {
          id: makeId('w'),
          kind: 'bullets',
          text: 'Current milestone is on schedule for review at end of week\nTwo minor scope refinements were approved to simplify rollout\nRisks around external dependencies were flagged with fallback options',
        },
        { id: makeId('w'), kind: 'heading', text: 'Action Items' },
        {
          id: makeId('w'),
          kind: 'bullets',
          text: 'Engineering: Finalize prototype and run regression checks (Due Friday)\nDesign: Share updated visual polish notes for final QA (Due Thursday)\nLead: Send stakeholder recap and schedule launch review (Due Monday)',
        },
      ],
    };
  }

  const reportTitle = topic || 'Executive Project Report';
  return {
    title: reportTitle,
    subtitle: `Prepared locally by Byte Office Studio · ${dateLabel}`,
    author: 'Byte Office Studio',
    dateLabel,
    sections: [
      { id: makeId('w'), kind: 'heading', text: 'Executive Summary' },
      {
        id: makeId('w'),
        kind: 'paragraph',
        text: `This document outlines a clear, actionable overview of ${reportTitle}. It consolidates core objectives, key observations, recommended next steps, and success criteria into a clean format ready for review or stakeholder distribution.`,
      },
      { id: makeId('w'), kind: 'heading', text: 'Primary Objectives' },
      {
        id: makeId('w'),
        kind: 'bullets',
        text: `Establish measurable milestones and deliverables for ${reportTitle}\nIdentify high-leverage improvements and eliminate operational bottlenecks\nMaintain clear ownership, timelines, and quality checkpoints`,
      },
      { id: makeId('w'), kind: 'heading', text: 'Recommended Action Plan' },
      {
        id: makeId('w'),
        kind: 'paragraph',
        text: 'Phase 1 (Discovery): Validate core assumptions, document requirements, and confirm baseline metrics.\nPhase 2 (Execution): Deliver iterative updates with stakeholder checkpoints and automated verification.\nPhase 3 (Review): Measure outcomes against targets and capture lessons learned for the next cycle.',
      },
      { id: makeId('w'), kind: 'heading', text: 'Conclusion & Next Steps' },
      {
        id: makeId('w'),
        kind: 'paragraph',
        text: 'Approve the proposed scope, assign phase owners, and kick off the first milestone review within five business days.',
      },
    ],
  };
}

export function wordToMarkdown(doc: WordDocumentData): string {
  const lines: string[] = [
    `# ${doc.title}`,
    doc.subtitle ? `*${doc.subtitle}*` : '',
    '',
    `Date: ${doc.dateLabel} | Author: ${doc.author}`,
    '',
  ];

  for (const s of doc.sections) {
    if (s.kind === 'heading') {
      lines.push(`## ${s.text}`, '');
    } else if (s.kind === 'bullets') {
      const items = s.text
        .split('\n')
        .map((line) => line.replace(/^[-•*]\s*/, '').trim())
        .filter(Boolean);
      for (const item of items) lines.push(`- ${item}`);
      lines.push('');
    } else {
      lines.push(s.text, '');
    }
  }
  return lines.join('\n').trim() + '\n';
}

function wordToHtmlDoc(doc: WordDocumentData): string {
  const body = doc.sections
    .map((s) => {
      if (s.kind === 'heading') return `<h2>${escapeHtml(s.text)}</h2>`;
      if (s.kind === 'bullets') {
        const items = s.text
          .split('\n')
          .map((l) => l.replace(/^[-•*]\s*/, '').trim())
          .filter(Boolean)
          .map((l) => `<li>${escapeHtml(l)}</li>`)
          .join('');
        return `<ul>${items}</ul>`;
      }
      return `<p>${escapeHtml(s.text).replace(/\n/g, '<br/>')}</p>`;
    })
    .join('\n');

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(doc.title)}</title>
<style>
  body { font-family: Calibri, Arial, sans-serif; color: #111827; max-width: 720px; margin: 40px auto; line-height: 1.55; }
  h1 { color: #0f172a; border-bottom: 2px solid #0284c7; padding-bottom: 6px; margin-bottom: 4px; }
  .meta { color: #475569; font-size: 13px; margin-bottom: 24px; }
  h2 { color: #0369a1; margin-top: 22px; margin-bottom: 8px; }
  p, li { font-size: 14px; }
</style>
</head>
<body>
  <h1>${escapeHtml(doc.title)}</h1>
  <div class="meta">${escapeHtml(doc.subtitle)} &middot; ${escapeHtml(doc.dateLabel)}</div>
  ${body}
</body>
</html>`;
}

export async function exportWordToDocx(doc: WordDocumentData): Promise<'docx' | 'doc-fallback'> {
  const fileBase = safeFileSlug(doc.title, 'byte-document');
  try {
    const children: Paragraph[] = [
      new Paragraph({
        heading: HeadingLevel.TITLE,
        spacing: { after: 80 },
        border: {
          bottom: { color: '00A8CC', space: 4, style: BorderStyle.SINGLE, size: 12 },
        },
        children: [new TextRun({ text: doc.title, bold: true, color: '0F172A', size: 42 })],
      }),
      new Paragraph({
        spacing: { after: 280 },
        children: [
          new TextRun({
            text: `${doc.subtitle ? `${doc.subtitle}  •  ` : ''}${doc.dateLabel}`,
            italics: true,
            color: '475569',
            size: 20,
          }),
        ],
      }),
    ];

    for (const sec of doc.sections) {
      if (sec.kind === 'heading') {
        children.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            spacing: { before: 240, after: 100 },
            children: [new TextRun({ text: sec.text, bold: true, color: '0369A1', size: 28 })],
          })
        );
      } else if (sec.kind === 'bullets') {
        const items = sec.text
          .split('\n')
          .map((line) => line.replace(/^[-•*]\s*/, '').trim())
          .filter(Boolean);
        for (const item of items) {
          children.push(
            new Paragraph({
              bullet: { level: 0 },
              spacing: { after: 80 },
              children: [new TextRun({ text: item, color: '1E293B', size: 22 })],
            })
          );
        }
      } else {
        const paras = sec.text.split(/\n{2,}/);
        for (const p of paras) {
          const lines = p.split('\n');
          const runs: TextRun[] = [];
          lines.forEach((line, idx) => {
            if (idx > 0) runs.push(new TextRun({ break: 1 }));
            runs.push(new TextRun({ text: line, color: '1E293B', size: 22 }));
          });
          children.push(
            new Paragraph({
              spacing: { after: 140 },
              alignment: AlignmentType.LEFT,
              children: runs,
            })
          );
        }
      }
    }

    const documentObj = new Document({
      creator: doc.author || 'Byte Office Studio',
      title: doc.title,
      sections: [{ children }],
    });

    const blob = await Packer.toBlob(documentObj);
    triggerBlobDownload(blob, `${fileBase}.docx`);
    return 'docx';
  } catch {
    // Graceful HTML-backed .doc fallback (opens cleanly in Word & LibreOffice)
    const html = wordToHtmlDoc(doc);
    const blob = new Blob([html], { type: 'application/msword' });
    triggerBlobDownload(blob, `${fileBase}.doc`);
    return 'doc-fallback';
  }
}

/* ============================================================================
 * 2. EXCEL BUILDER — Offline Generator, Safe Formula Evaluator & .XLSX / .CSV Export
 * ============================================================================ */

export function generateExcelDraft(prompt: string): ExcelSheetData {
  const lower = prompt.toLowerCase();
  const topic = cleanTopicFromPrompt(prompt);

  if (/\b(budget|expense|finance|cost|monthly|spending|salary|income)\b/.test(lower)) {
    return {
      sheetName: 'Monthly Budget',
      headers: ['Category', 'Planned ($)', 'Actual ($)', 'Difference ($)', 'Notes'],
      rows: [
        ['Housing & Rent', '1500', '1500', '=B2-C2', 'Fixed monthly payment'],
        ['Utilities & Internet', '220', '195', '=B3-C3', 'Power, water, fiber'],
        ['Groceries & Dining', '550', '610', '=B4-C4', 'Slightly over plan'],
        ['Transport & Fuel', '180', '145', '=B5-C5', 'Commute & parking'],
        ['Software & Subscriptions', '120', '110', '=B6-C6', 'Tools & cloud storage'],
        ['Savings & Emergency', '600', '600', '=B7-C7', 'Auto-transfer'],
        ['TOTAL', '=SUM(B2:B7)', '=SUM(C2:C7)', '=SUM(D2:D7)', 'Calculated automatically'],
      ],
    };
  }

  if (/\b(inventory|stock|warehouse|product|sku|store)\b/.test(lower)) {
    return {
      sheetName: 'Inventory Sheet',
      headers: ['SKU', 'Item Name', 'Quantity', 'Unit Price ($)', 'Total Value ($)'],
      rows: [
        ['BYT-101', 'Mechanical Keyboard', '24', '89', '=C2*D2'],
        ['BYT-102', 'USB-C Dock Hub', '42', '45', '=C3*D3'],
        ['BYT-103', '27" IPS Monitor', '12', '279', '=C4*D4'],
        ['BYT-104', 'Noise-Cancel Headset', '18', '129', '=C5*D5'],
        ['BYT-105', 'Ergonomic Mouse', '55', '39', '=C6*D6'],
        ['TOTAL', 'All Stock Items', '=SUM(C2:C6)', '=AVERAGE(D2:D6)', '=SUM(E2:E6)'],
      ],
    };
  }

  if (/\b(sales|revenue|quarter|kpi|marketing|crm)\b/.test(lower)) {
    return {
      sheetName: 'Sales Report',
      headers: ['Region', 'Q1 ($)', 'Q2 ($)', 'H1 Total ($)', 'Average ($)'],
      rows: [
        ['North America', '42500', '48900', '=B2+C2', '=AVERAGE(B2:C2)'],
        ['Europe', '31200', '35400', '=B3+C3', '=AVERAGE(B3:C3)'],
        ['Asia-Pacific', '28900', '34100', '=B4+C4', '=AVERAGE(B4:C4)'],
        ['Latin America', '12400', '15800', '=B5+C5', '=AVERAGE(B5:C5)'],
        ['TOTAL', '=SUM(B2:B5)', '=SUM(C2:C5)', '=SUM(D2:D5)', '=AVERAGE(E2:E5)'],
      ],
    };
  }

  const label = (topic || 'Project Tracker').slice(0, 28);
  return {
    sheetName: label,
    headers: ['Task / Item', 'Owner', 'Est. Hours', 'Actual Hours', 'Variance'],
    rows: [
      ['Discovery & Scope', 'Alex', '8', '7', '=C2-D2'],
      ['UI Prototype', 'Maya', '16', '18', '=C3-D3'],
      ['Core Implementation', 'Dev Team', '28', '25', '=C4-D4'],
      ['Testing & QA', 'Sam', '10', '9', '=C5-D5'],
      ['Documentation', 'Ops', '6', '5', '=C6-D6'],
      ['TOTAL', 'All Tasks', '=SUM(C2:C6)', '=SUM(D2:D6)', '=SUM(E2:E6)'],
    ],
  };
}

function colLettersToIndex(letters: string): number {
  let idx = 0;
  const upper = letters.toUpperCase();
  for (let i = 0; i < upper.length; i++) {
    idx = idx * 26 + (upper.charCodeAt(i) - 64);
  }
  return idx - 1;
}

export function indexToColLetters(index: number): string {
  let n = index + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function getNumericCell(ref: string, rows: string[][], depth: number): number {
  const m = /^([A-Z]+)(\d+)$/i.exec(ref.trim());
  if (!m) return Number.parseFloat(ref) || 0;
  const col = colLettersToIndex(m[1]);
  const row = Number.parseInt(m[2], 10) - 2; // row 1 is header
  if (row < 0 || row >= rows.length || col < 0 || col >= (rows[row]?.length ?? 0)) return 0;
  const raw = rows[row][col] ?? '';
  if (raw.startsWith('=') && depth < 4) {
    const nested = evaluateExcelCell(raw, rows, depth + 1);
    const num = Number.parseFloat(nested);
    return Number.isFinite(num) ? num : 0;
  }
  const num = Number.parseFloat(raw.replace(/[$,\s]/g, ''));
  return Number.isFinite(num) ? num : 0;
}

function expandRangeValues(rangeStr: string, rows: string[][], depth: number): number[] {
  const m = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/i.exec(rangeStr.trim());
  if (!m) return [getNumericCell(rangeStr, rows, depth)];
  const c1 = colLettersToIndex(m[1]);
  const r1 = Number.parseInt(m[2], 10);
  const c2 = colLettersToIndex(m[3]);
  const r2 = Number.parseInt(m[4], 10);
  const values: number[] = [];
  for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) {
    for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) {
      values.push(getNumericCell(`${indexToColLetters(c)}${r}`, rows, depth));
    }
  }
  return values;
}

/**
 * Safe, zero-eval formula evaluator for displaying live results inside the grid.
 */
export function evaluateExcelCell(raw: string, rows: string[][], depth = 0): string {
  if (!raw || !raw.startsWith('=')) return raw;
  const expr = raw.slice(1).trim();

  const fnMatch = /^(SUM|AVERAGE|AVG|MIN|MAX|COUNT)\(([^)]+)\)$/i.exec(expr);
  if (fnMatch) {
    const fn = fnMatch[1].toUpperCase();
    const args = fnMatch[2].split(',').flatMap((part) => expandRangeValues(part, rows, depth));
    if (!args.length) return '0';
    let result = 0;
    if (fn === 'SUM') result = args.reduce((a, b) => a + b, 0);
    else if (fn === 'AVERAGE' || fn === 'AVG') result = args.reduce((a, b) => a + b, 0) / args.length;
    else if (fn === 'MIN') result = Math.min(...args);
    else if (fn === 'MAX') result = Math.max(...args);
    else if (fn === 'COUNT') result = args.length;
    return Number.isInteger(result) ? String(result) : result.toFixed(2);
  }

  const binMatch = /^([A-Z]+\d+|\d+(?:\.\d+)?)\s*([+\-*/])\s*([A-Z]+\d+|\d+(?:\.\d+)?)$/i.exec(expr);
  if (binMatch) {
    const left = getNumericCell(binMatch[1], rows, depth);
    const op = binMatch[2];
    const right = getNumericCell(binMatch[3], rows, depth);
    let out = 0;
    if (op === '+') out = left + right;
    else if (op === '-') out = left - right;
    else if (op === '*') out = left * right;
    else if (op === '/') out = right === 0 ? 0 : left / right;
    return Number.isInteger(out) ? String(out) : out.toFixed(2);
  }

  return raw;
}

export function excelToCsv(sheet: ExcelSheetData): string {
  const esc = (cell: string) => {
    const val = cell.startsWith('=') ? evaluateExcelCell(cell, sheet.rows) : cell;
    if (/[",\n\r]/.test(val)) return `"${val.replace(/"/g, '""')}"`;
    return val;
  };
  const lines = [sheet.headers.map(esc).join(',')];
  for (const row of sheet.rows) {
    lines.push(row.map(esc).join(','));
  }
  return lines.join('\n') + '\n';
}

export function exportExcelToCsv(sheet: ExcelSheetData): void {
  const fileBase = safeFileSlug(sheet.sheetName, 'byte-spreadsheet');
  const blob = new Blob([excelToCsv(sheet)], { type: 'text/csv;charset=utf-8;' });
  triggerBlobDownload(blob, `${fileBase}.csv`);
}

export function exportExcelToXlsx(sheet: ExcelSheetData): void {
  const fileBase = safeFileSlug(sheet.sheetName, 'byte-spreadsheet');
  const wsData: Array<Array<string | number>> = [sheet.headers];
  const ws = XLSX.utils.aoa_to_sheet(wsData);

  // Populate data cells with true numeric types & native Excel formulas
  sheet.rows.forEach((row, rIdx) => {
    row.forEach((cellVal, cIdx) => {
      const addr = XLSX.utils.encode_cell({ r: rIdx + 1, c: cIdx });
      const trimmed = cellVal.trim();
      if (trimmed.startsWith('=') && trimmed.length > 1) {
        const computed = Number.parseFloat(evaluateExcelCell(trimmed, sheet.rows));
        ws[addr] = {
          t: 'n',
          f: trimmed.slice(1),
          v: Number.isFinite(computed) ? computed : 0,
        };
      } else if (/^-?\d+(?:\.\d+)?$/.test(trimmed)) {
        ws[addr] = { t: 'n', v: Number.parseFloat(trimmed) };
      } else {
        ws[addr] = { t: 's', v: cellVal };
      }
    });
  });

  ws['!ref'] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: sheet.rows.length, c: Math.max(0, sheet.headers.length - 1) },
  });
  ws['!cols'] = sheet.headers.map((h) => ({ wch: Math.max(14, h.length + 6) }));

  const wb = XLSX.utils.book_new();
  const safeSheet = (sheet.sheetName || 'Sheet1').replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'Sheet1';
  XLSX.utils.book_append_sheet(wb, ws, safeSheet);
  XLSX.writeFile(wb, `${fileBase}.xlsx`);
}

/* ============================================================================
 * 3. POWERPOINT CREATOR — Offline Generator & .PPTX Export
 * ============================================================================ */

export function generatePptDraft(prompt: string): PptDeckData {
  const countMatch = /\b(\d+)\s*[- ]?\s*slides?\b/i.exec(prompt);
  const requestedCount = countMatch
    ? Math.max(3, Math.min(12, Number.parseInt(countMatch[1], 10)))
    : 5;
  const topic = cleanTopicFromPrompt(prompt) || 'Artificial Intelligence';

  const baseSlides: Array<{ title: string; bullets: string[]; notes: string }> = [
    {
      title: topic,
      bullets: [
        'Executive briefing & core vision',
        `Generated offline by Byte Office Studio · ${todayFormatted()}`,
        'Editable slide deck ready for .PPTX export',
      ],
      notes: `Welcome the audience and introduce why ${topic} matters right now.`,
    },
    {
      title: 'Why It Matters Now',
      bullets: [
        `Rising demand for faster, smarter workflows around ${topic}`,
        'Lower barriers to adoption with modern automation tools',
        'Early movers capture clear speed and quality advantages',
      ],
      notes: 'Highlight the key shift driving attention and urgency.',
    },
    {
      title: 'Core Concepts & Pillars',
      bullets: [
        'Clear foundation: reliable data and simple user experience',
        'Iterative execution: test quickly, measure, and refine',
        'Built-in safeguards: transparency, security, and human control',
      ],
      notes: 'Walk through each pillar concisely with one concrete example.',
    },
    {
      title: 'Real-World Applications',
      bullets: [
        'Streamlining repetitive reporting and research tasks',
        'Empowering teams with faster prototyping and decision support',
        'Delivering personalized, resilient digital experiences',
      ],
      notes: 'Share a relatable scenario showing measurable time or cost savings.',
    },
    {
      title: 'Roadmap & Next Steps',
      bullets: [
        'Week 1: Pick one high-value pilot workflow',
        'Week 2–3: Build, evaluate, and gather team feedback',
        'Week 4: Scale proven results and document best practices',
      ],
      notes: 'Close with a clear call to action and open the floor for questions.',
    },
    {
      title: 'Metrics & Success Criteria',
      bullets: [
        'Time saved per workflow cycle',
        'Quality and error-reduction rate',
        'User satisfaction and repeat adoption',
      ],
      notes: 'Explain how success will be measured after the pilot phase.',
    },
    {
      title: 'Risks & Safeguards',
      bullets: [
        'Start small with human review gates on critical actions',
        'Validate outputs before publishing externally',
        'Maintain offline backups and clear audit summaries',
      ],
      notes: 'Reassure stakeholders that risk is managed proactively.',
    },
    {
      title: 'Team & Ownership',
      bullets: [
        'Executive Sponsor: aligns priorities and removes blockers',
        'Project Lead: coordinates milestones and reporting',
        'Builders & QA: ship, test, and document improvements',
      ],
      notes: 'Clarify who owns each phase so momentum stays strong.',
    },
  ];

  const slides: PptSlide[] = [];
  for (let i = 0; i < requestedCount; i++) {
    const template = baseSlides[i];
    if (template) {
      slides.push({
        id: makeId('s'),
        title: template.title,
        bullets: [...template.bullets],
        notes: template.notes,
      });
    } else {
      slides.push({
        id: makeId('s'),
        title: `${topic} — Focus Point ${i + 1}`,
        bullets: [
          'Key takeaway tailored to your audience',
          'Supporting data point or brief case example',
          'Recommended action item',
        ],
        notes: `Expand on focus point ${i + 1} during your talk.`,
      });
    }
  }

  return {
    deckTitle: topic,
    subtitle: `Presented via Byte Office Studio · ${todayFormatted()}`,
    theme: 'cyber-void',
    slides,
  };
}

export function pptToMarkdown(deck: PptDeckData): string {
  const lines: string[] = [
    `# ${deck.deckTitle}`,
    `*${deck.subtitle}*`,
    `Theme: ${deck.theme}`,
    '',
  ];
  deck.slides.forEach((s, idx) => {
    lines.push(`## Slide ${idx + 1}: ${s.title}`);
    for (const b of s.bullets) lines.push(`- ${b}`);
    if (s.notes.trim()) lines.push('', `> **Speaker Notes:** ${s.notes.trim()}`);
    lines.push('');
  });
  return lines.join('\n').trim() + '\n';
}

export async function exportPptToPptx(deck: PptDeckData): Promise<void> {
  const theme = PPT_THEMES.find((t) => t.id === deck.theme) ?? PPT_THEMES[0];
  const fileBase = safeFileSlug(deck.deckTitle, 'byte-presentation');
  const pptx = new PptxGenJS();

  pptx.layout = 'LAYOUT_WIDE'; // 13.33 x 7.5 in
  pptx.title = deck.deckTitle;
  pptx.author = 'Byte Office Studio';
  pptx.company = 'Byte OS';

  deck.slides.forEach((slideData, idx) => {
    const slide = pptx.addSlide();
    slide.background = { color: theme.bgHex };

    // Top neon accent bar
    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 13.33,
      h: 0.12,
      fill: { color: idx === 0 ? theme.accentHex : theme.secondaryHex },
    });

    // Subtle decorative surface card
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.65,
      y: 0.72,
      w: 12.03,
      h: 6.08,
      fill: { color: theme.surfaceHex },
      line: { color: theme.accentHex, width: 1.25 },
      rectRadius: 0.12,
    });

    // Slide number badge
    slide.addText(`SLIDE ${String(idx + 1).padStart(2, '0')} / ${String(deck.slides.length).padStart(2, '0')}`, {
      x: 1.05,
      y: 1.0,
      w: 4.5,
      h: 0.35,
      fontSize: 11,
      bold: true,
      color: theme.accentHex,
      fontFace: 'Consolas',
    });

    if (idx === 0) {
      // Hero Title Slide Layout
      slide.addText(slideData.title, {
        x: 1.05,
        y: 2.05,
        w: 11.2,
        h: 1.3,
        fontSize: 40,
        bold: true,
        color: theme.textHex,
        fontFace: 'Calibri',
      });
      slide.addText(deck.subtitle || slideData.bullets.join(' · '), {
        x: 1.05,
        y: 3.45,
        w: 10.6,
        h: 0.65,
        fontSize: 18,
        color: theme.accentHex,
        fontFace: 'Calibri',
      });
      if (slideData.bullets.length > 0) {
        slide.addText(
          slideData.bullets.map((b) => ({
            text: b,
            options: { bullet: true, color: theme.mutedHex, breakLine: true },
          })),
          {
            x: 1.05,
            y: 4.45,
            w: 10.4,
            h: 1.9,
            fontSize: 16,
            paraSpaceAfter: 8,
            fontFace: 'Calibri',
          }
        );
      }
    } else {
      // Content Slide Layout
      slide.addText(slideData.title, {
        x: 1.05,
        y: 1.45,
        w: 11.2,
        h: 0.9,
        fontSize: 32,
        bold: true,
        color: theme.textHex,
        fontFace: 'Calibri',
      });
      slide.addShape(pptx.ShapeType.rect, {
        x: 1.05,
        y: 2.38,
        w: 1.9,
        h: 0.06,
        fill: { color: theme.accentHex },
      });
      slide.addText(
        slideData.bullets.map((b) => ({
          text: b,
          options: { bullet: true, color: theme.textHex, breakLine: true },
        })),
        {
          x: 1.05,
          y: 2.78,
          w: 11.0,
          h: 3.55,
          fontSize: 20,
          paraSpaceAfter: 16,
          lineSpacingMultiple: 1.2,
          fontFace: 'Calibri',
        }
      );
    }

    if (slideData.notes.trim()) {
      slide.addNotes(slideData.notes.trim());
    }
  });

  await pptx.writeFile({ fileName: `${fileBase}.pptx` });
}
