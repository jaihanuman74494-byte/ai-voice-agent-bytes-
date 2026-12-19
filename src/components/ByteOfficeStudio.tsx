import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderPlus,
  PencilLine,
  Plus,
  Presentation,
  Sparkles,
  Table2,
  Trash2,
} from 'lucide-react';
import {
  PPT_THEMES,
  evaluateExcelCell,
  excelToCsv,
  exportExcelToCsv,
  exportExcelToXlsx,
  exportPptToPptx,
  exportWordToDocx,
  generateExcelDraft,
  generatePptDraft,
  generateWordDraft,
  indexToColLetters,
  pptToMarkdown,
  wordToMarkdown,
  type ExcelSheetData,
  type OfficeTool,
  type PptDeckData,
  type PptThemeId,
  type WordBlockKind,
  type WordDocumentData,
} from '../utils/officeGenerators';

export interface OfficeIncomingRequest {
  id: number;
  tool: OfficeTool;
  prompt: string;
  saveToDesktop?: boolean;
}

export interface ByteOfficeStudioProps {
  incomingRequest: OfficeIncomingRequest | null;
  onSaveToDesktop: (opts: {
    folderName: string;
    prompt: string;
    summary: string;
    taskType: string;
    files: Array<{ name: string; content: string }>;
    announce?: boolean;
  }) => Promise<void> | void;
  onSpeak?: (text: string) => void;
  onLog?: (title: string, detail: string) => void;
  isSavingDesktop?: boolean;
}

const WORD_STARTERS = [
  'Write a business letter for a partnership',
  'Draft a software engineer resume',
  'Create weekly meeting notes',
] as const;

const EXCEL_STARTERS = [
  'Make a monthly budget in Excel',
  'Create an inventory sheet',
  'Build a Q1/Q2 sales report',
] as const;

const PPT_STARTERS = [
  'Create a 5-slide PowerPoint on AI',
  'Build a 6-slide pitch deck for a cyber app',
  'Make a 4-slide project roadmap presentation',
] as const;

export function ByteOfficeStudio({
  incomingRequest,
  onSaveToDesktop,
  onSpeak,
  onLog,
  isSavingDesktop = false,
}: ByteOfficeStudioProps) {
  const [activeTool, setActiveTool] = useState<OfficeTool>('word');
  const [studioPrompt, setStudioPrompt] = useState('');
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  // Word state
  const [wordDoc, setWordDoc] = useState<WordDocumentData>(() =>
    generateWordDraft('Write a business letter in Word')
  );
  const [wordPreviewMode, setWordPreviewMode] = useState(false);

  // Excel state
  const [excelSheet, setExcelSheet] = useState<ExcelSheetData>(() =>
    generateExcelDraft('Make a monthly budget in Excel')
  );
  const [selectedCell, setSelectedCell] = useState<{ r: number; c: number }>({ r: 0, c: 0 });

  // PowerPoint state
  const [pptDeck, setPptDeck] = useState<PptDeckData>(() =>
    generatePptDraft('Create a 5-slide PowerPoint on AI')
  );
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);

  const lastHandledReqIdRef = useRef<number | null>(null);

  const showNotice = (msg: string) => {
    setStatusNote(msg);
    window.setTimeout(() => {
      setStatusNote((prev) => (prev === msg ? null : prev));
    }, 4500);
  };

  // Handle incoming voice / Command Deck requests cleanly
  useEffect(() => {
    if (!incomingRequest || incomingRequest.id === lastHandledReqIdRef.current) return;
    lastHandledReqIdRef.current = incomingRequest.id;

    const { tool, prompt, saveToDesktop } = incomingRequest;
    setActiveTool(tool);

    if (tool === 'word') {
      const next = generateWordDraft(prompt);
      setWordDoc(next);
      setWordPreviewMode(false);
      showNotice(`Drafted "${next.title}" in Word Writer.`);
      if (saveToDesktop) {
        void onSaveToDesktop({
          folderName: `word-${next.title}`,
          prompt,
          summary: `Created Word document "${next.title}" (${next.sections.length} blocks).`,
          taskType: 'office-word',
          files: [
            { name: 'document.md', content: wordToMarkdown(next) },
            { name: 'document-data.json', content: JSON.stringify(next, null, 2) },
          ],
          announce: false,
        });
      }
      return;
    }

    if (tool === 'excel') {
      const next = generateExcelDraft(prompt);
      setExcelSheet(next);
      setSelectedCell({ r: 0, c: 0 });
      showNotice(`Generated "${next.sheetName}" (${next.rows.length} rows) in Excel Builder.`);
      if (saveToDesktop) {
        void onSaveToDesktop({
          folderName: `excel-${next.sheetName}`,
          prompt,
          summary: `Created spreadsheet "${next.sheetName}" with live formulas.`,
          taskType: 'office-excel',
          files: [
            { name: 'spreadsheet.csv', content: excelToCsv(next) },
            { name: 'spreadsheet-data.json', content: JSON.stringify(next, null, 2) },
          ],
          announce: false,
        });
      }
      return;
    }

    const next = generatePptDraft(prompt);
    setPptDeck(next);
    setActiveSlideIdx(0);
    showNotice(`Built "${next.deckTitle}" (${next.slides.length} slides) in PowerPoint Creator.`);
    if (saveToDesktop) {
      void onSaveToDesktop({
        folderName: `ppt-${next.deckTitle}`,
        prompt,
        summary: `Created ${next.slides.length}-slide deck "${next.deckTitle}".`,
        taskType: 'office-ppt',
        files: [
          { name: 'presentation.md', content: pptToMarkdown(next) },
          { name: 'deck-data.json', content: JSON.stringify(next, null, 2) },
        ],
        announce: false,
      });
    }
  }, [incomingRequest, onSaveToDesktop]);

  const handleGenerateInline = (promptText: string) => {
    const clean = promptText.trim();
    if (!clean) return;
    setStudioPrompt('');

    if (activeTool === 'word') {
      const next = generateWordDraft(clean);
      setWordDoc(next);
      setWordPreviewMode(false);
      showNotice(`Generated new Word draft: "${next.title}".`);
      onLog?.('Word draft generated', `Created "${next.title}" offline.`);
      onSpeak?.(`I wrote a new Word draft titled ${next.title}.`);
      return;
    }
    if (activeTool === 'excel') {
      const next = generateExcelDraft(clean);
      setExcelSheet(next);
      setSelectedCell({ r: 0, c: 0 });
      showNotice(`Generated new spreadsheet: "${next.sheetName}".`);
      onLog?.('Excel sheet generated', `Created "${next.sheetName}" with live formulas offline.`);
      onSpeak?.(`Your ${next.sheetName} spreadsheet is ready with live formulas.`);
      return;
    }
    const next = generatePptDraft(clean);
    setPptDeck(next);
    setActiveSlideIdx(0);
    showNotice(`Generated ${next.slides.length}-slide deck: "${next.deckTitle}".`);
    onLog?.('PowerPoint deck generated', `Created ${next.slides.length} slides offline.`);
    onSpeak?.(`I built a ${next.slides.length}-slide presentation on ${next.deckTitle}.`);
  };

  /* -------------------- Word Actions -------------------- */
  const handleExportWord = async () => {
    setIsExporting(true);
    try {
      const format = await exportWordToDocx(wordDoc);
      const label = format === 'docx' ? '.DOCX' : '.DOC (HTML fallback)';
      showNotice(`Exported "${wordDoc.title}" as ${label}.`);
      onLog?.(`Word exported (${label})`, `Downloaded "${wordDoc.title}".`);
      onSpeak?.(`Exported your Word document as ${format === 'docx' ? 'DOCX' : 'DOC'}.`);
    } finally {
      setIsExporting(false);
    }
  };

  const handleSaveWordDesktop = () => {
    void onSaveToDesktop({
      folderName: `word-${wordDoc.title}`,
      prompt: `Word document: ${wordDoc.title}`,
      summary: `Saved Word document "${wordDoc.title}" (${wordDoc.sections.length} sections) locally.`,
      taskType: 'office-word',
      files: [
        { name: 'document.md', content: wordToMarkdown(wordDoc) },
        { name: 'document-data.json', content: JSON.stringify(wordDoc, null, 2) },
      ],
      announce: true,
    });
  };

  const addWordSection = (kind: WordBlockKind) => {
    setWordDoc((prev) => ({
      ...prev,
      sections: [
        ...prev.sections,
        {
          id: `w_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          kind,
          text:
            kind === 'heading'
              ? 'New Section Heading'
              : kind === 'bullets'
                ? 'First point\nSecond point\nThird point'
                : 'Write your paragraph here...',
        },
      ],
    }));
  };

  const moveWordSection = (idx: number, dir: -1 | 1) => {
    setWordDoc((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.sections.length) return prev;
      const next = [...prev.sections];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, sections: next };
    });
  };

  /* -------------------- Excel Actions -------------------- */
  const updateExcelCell = (r: number, c: number, value: string) => {
    setExcelSheet((prev) => ({
      ...prev,
      rows: prev.rows.map((row, rIdx) =>
        rIdx === r ? row.map((cell, cIdx) => (cIdx === c ? value : cell)) : row
      ),
    }));
  };

  const updateExcelHeader = (c: number, value: string) => {
    setExcelSheet((prev) => ({
      ...prev,
      headers: prev.headers.map((h, cIdx) => (cIdx === c ? value : h)),
    }));
  };

  const addExcelRow = () => {
    setExcelSheet((prev) => ({
      ...prev,
      rows: [...prev.rows, prev.headers.map(() => '')],
    }));
  };

  const removeExcelRow = (rIdx: number) => {
    setExcelSheet((prev) => {
      if (prev.rows.length <= 1) return prev;
      const nextRows = prev.rows.filter((_, idx) => idx !== rIdx);
      return { ...prev, rows: nextRows };
    });
    setSelectedCell((curr) => ({ r: Math.max(0, Math.min(curr.r, excelSheet.rows.length - 2)), c: curr.c }));
  };

  const addExcelColumn = () => {
    setExcelSheet((prev) => ({
      ...prev,
      headers: [...prev.headers, `Column ${prev.headers.length + 1}`],
      rows: prev.rows.map((row) => [...row, '']),
    }));
  };

  const handleExportXlsx = () => {
    try {
      exportExcelToXlsx(excelSheet);
      showNotice(`Exported "${excelSheet.sheetName}" as .XLSX with formulas.`);
      onLog?.('Excel exported (.XLSX)', `Downloaded "${excelSheet.sheetName}.xlsx".`);
      onSpeak?.('Exported your Excel spreadsheet as XLSX.');
    } catch {
      exportExcelToCsv(excelSheet);
      showNotice(`Exported "${excelSheet.sheetName}" as .CSV fallback.`);
    }
  };

  const handleExportCsv = () => {
    exportExcelToCsv(excelSheet);
    showNotice(`Exported "${excelSheet.sheetName}" as .CSV.`);
    onLog?.('Excel exported (.CSV)', `Downloaded "${excelSheet.sheetName}.csv".`);
    onSpeak?.('Exported your spreadsheet as CSV.');
  };

  const handleSaveExcelDesktop = () => {
    void onSaveToDesktop({
      folderName: `excel-${excelSheet.sheetName}`,
      prompt: `Excel spreadsheet: ${excelSheet.sheetName}`,
      summary: `Saved spreadsheet "${excelSheet.sheetName}" (${excelSheet.rows.length} rows).`,
      taskType: 'office-excel',
      files: [
        { name: 'spreadsheet.csv', content: excelToCsv(excelSheet) },
        { name: 'spreadsheet-data.json', content: JSON.stringify(excelSheet, null, 2) },
      ],
      announce: true,
    });
  };

  const activeFormulaRaw =
    excelSheet.rows[selectedCell.r]?.[selectedCell.c] ?? '';
  const activeCellRef = `${indexToColLetters(selectedCell.c)}${selectedCell.r + 2}`;

  /* -------------------- PowerPoint Actions -------------------- */
  const activeSlide = useMemo(
    () => pptDeck.slides[activeSlideIdx] ?? pptDeck.slides[0],
    [activeSlideIdx, pptDeck.slides]
  );

  const activeThemeSpec = useMemo(
    () => PPT_THEMES.find((t) => t.id === pptDeck.theme) ?? PPT_THEMES[0],
    [pptDeck.theme]
  );

  const updateActiveSlide = (patch: Partial<PptDeckData['slides'][number]>) => {
    setPptDeck((prev) => ({
      ...prev,
      slides: prev.slides.map((s, idx) => (idx === activeSlideIdx ? { ...s, ...patch } : s)),
    }));
  };

  const addSlide = () => {
    const newSlide = {
      id: `s_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      title: `Slide ${pptDeck.slides.length + 1}`,
      bullets: ['Key takeaway one', 'Supporting detail two', 'Next action step'],
      notes: '',
    };
    setPptDeck((prev) => ({ ...prev, slides: [...prev.slides, newSlide] }));
    setActiveSlideIdx(pptDeck.slides.length);
  };

  const duplicateSlide = () => {
    if (!activeSlide) return;
    const copy = {
      ...activeSlide,
      id: `s_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      title: `${activeSlide.title} (Copy)`,
      bullets: [...activeSlide.bullets],
    };
    setPptDeck((prev) => {
      const next = [...prev.slides];
      next.splice(activeSlideIdx + 1, 0, copy);
      return { ...prev, slides: next };
    });
    setActiveSlideIdx(activeSlideIdx + 1);
  };

  const deleteSlide = (idx: number) => {
    if (pptDeck.slides.length <= 1) return;
    setPptDeck((prev) => ({
      ...prev,
      slides: prev.slides.filter((_, i) => i !== idx),
    }));
    setActiveSlideIdx((curr) => Math.max(0, Math.min(curr, pptDeck.slides.length - 2)));
  };

  const moveSlide = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= pptDeck.slides.length) return;
    setPptDeck((prev) => {
      const next = [...prev.slides];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, slides: next };
    });
    setActiveSlideIdx(target);
  };

  const handleExportPptx = async () => {
    setIsExporting(true);
    try {
      await exportPptToPptx(pptDeck);
      showNotice(`Exported "${pptDeck.deckTitle}" (${pptDeck.slides.length} slides) as .PPTX.`);
      onLog?.('PowerPoint exported (.PPTX)', `Downloaded "${pptDeck.deckTitle}.pptx".`);
      onSpeak?.('Exported your PowerPoint presentation as PPTX.');
    } catch {
      showNotice('PowerPoint export failed. Try saving the deck outline to Desktop instead.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleSavePptDesktop = () => {
    void onSaveToDesktop({
      folderName: `ppt-${pptDeck.deckTitle}`,
      prompt: `PowerPoint presentation: ${pptDeck.deckTitle}`,
      summary: `Saved ${pptDeck.slides.length}-slide deck "${pptDeck.deckTitle}".`,
      taskType: 'office-ppt',
      files: [
        { name: 'presentation.md', content: pptToMarkdown(pptDeck) },
        { name: 'deck-data.json', content: JSON.stringify(pptDeck, null, 2) },
      ],
      announce: true,
    });
  };

  const starters =
    activeTool === 'word'
      ? WORD_STARTERS
      : activeTool === 'excel'
        ? EXCEL_STARTERS
        : PPT_STARTERS;

  return (
    <section className="cyber-panel cyber-chamfer cyber-corners p-5 sm:p-6 space-y-5">
      {/* Studio Header & 3 Cyberpunk App Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg font-display font-bold text-[#eef6ff] tracking-tight">
              Offline Office Suite
            </h2>
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] px-2 py-0.5 border border-[#00f0ff]/35 bg-[#00f0ff]/[0.08] text-[#7cf7ff]">
              Local Engine
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Create, edit, and export real .DOCX, .XLSX, .CSV, and .PPTX files with zero internet or MS Office required.
          </p>
        </div>

        <div className="inline-flex flex-wrap border border-white/12 bg-[#07080f] p-1 gap-1 self-start">
          <button
            type="button"
            onClick={() => setActiveTool('word')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeTool === 'word'
                ? 'bg-[#00f0ff]/18 text-[#e6fcff] border border-[#00f0ff]/55'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <FileText className="w-3.5 h-3.5 text-[#00f0ff]" />
            <span>Word Writer</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTool('excel')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeTool === 'excel'
                ? 'bg-[#a855f7]/22 text-[#f0e2ff] border border-[#a855f7]/60'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#c084fc]" />
            <span>Excel Builder</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTool('ppt')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeTool === 'ppt'
                ? 'bg-[#ff2a85]/22 text-[#ffe4f0] border border-[#ff2a85]/60'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <Presentation className="w-3.5 h-3.5 text-[#ff64a8]" />
            <span>PowerPoint Creator</span>
          </button>
        </div>
      </div>

      {/* Inline AI / Offline Prompt Bar */}
      <div className="space-y-2.5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleGenerateInline(studioPrompt);
          }}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
        >
          <input
            type="text"
            value={studioPrompt}
            onChange={(e) => setStudioPrompt(e.target.value)}
            placeholder={
              activeTool === 'word'
                ? 'Describe your Word doc (e.g., "Write a business letter for a partnership")...'
                : activeTool === 'excel'
                  ? 'Describe your spreadsheet (e.g., "Make a monthly budget with formulas")...'
                  : 'Describe your deck (e.g., "Create a 5-slide PowerPoint on AI")...'
            }
            className="cyber-chamfer-sm flex-1 min-w-0 min-h-[42px] bg-[#07080f] border border-white/16 focus:border-[#00f0ff]/75 focus:outline-none px-3.5 text-xs sm:text-sm text-[#eef6ff] placeholder:text-slate-500"
          />
          <button
            type="submit"
            disabled={!studioPrompt.trim()}
            className="cyber-chamfer-sm min-h-[42px] px-4 inline-flex items-center justify-center gap-1.5 border border-[#00f0ff]/55 bg-[#00f0ff]/16 hover:bg-[#00f0ff]/26 text-xs font-semibold text-[#e6fcff] transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#00f0ff]" />
            <span>Generate Draft</span>
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500 mr-1">
            Starters:
          </span>
          {starters.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => handleGenerateInline(chip)}
              className="px-2.5 py-1 text-[11px] border border-white/10 bg-white/[0.03] hover:border-[#00f0ff]/45 text-slate-300 hover:text-[#e6fcff] transition-colors cursor-pointer"
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      {/* Transient Status Toast */}
      {statusNote && (
        <div
          role="status"
          className="border border-[#00f0ff]/40 bg-[#00f0ff]/10 px-3.5 py-2 text-xs text-[#e0fcff] font-mono"
        >
          {statusNote}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 1: WORD WRITER                                                */}
      {/* ================================================================= */}
      {activeTool === 'word' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setWordPreviewMode((v) => !v)}
                className="cyber-chamfer-sm inline-flex items-center gap-1.5 px-3 py-2 border border-white/15 bg-white/[0.04] hover:border-[#00f0ff]/45 text-xs text-slate-200 cursor-pointer"
              >
                {wordPreviewMode ? (
                  <>
                    <PencilLine className="w-3.5 h-3.5 text-[#00f0ff]" />
                    <span>Edit Mode</span>
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5 text-[#00f0ff]" />
                    <span>Page Preview</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => addWordSection('heading')}
                className="inline-flex items-center gap-1 px-2.5 py-2 border border-white/12 bg-white/[0.03] hover:border-[#00f0ff]/45 text-xs text-slate-300 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Heading</span>
              </button>
              <button
                type="button"
                onClick={() => addWordSection('paragraph')}
                className="inline-flex items-center gap-1 px-2.5 py-2 border border-white/12 bg-white/[0.03] hover:border-[#00f0ff]/45 text-xs text-slate-300 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Paragraph</span>
              </button>
              <button
                type="button"
                onClick={() => addWordSection('bullets')}
                className="inline-flex items-center gap-1 px-2.5 py-2 border border-white/12 bg-white/[0.03] hover:border-[#00f0ff]/45 text-xs text-slate-300 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Bullets</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleExportWord()}
                disabled={isExporting}
                className="cyber-chamfer-sm inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#00f0ff]/60 bg-[#00f0ff]/18 hover:bg-[#00f0ff]/28 text-xs font-semibold text-[#e6fcff] transition-colors cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5 text-[#00f0ff]" />
                <span>Export .DOCX</span>
              </button>
              <button
                type="button"
                onClick={handleSaveWordDesktop}
                disabled={isSavingDesktop}
                className="cyber-chamfer-sm inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#ff2a85]/50 bg-[#ff2a85]/12 hover:bg-[#ff2a85]/22 text-xs font-medium text-[#ffe4f0] transition-colors cursor-pointer disabled:opacity-50"
              >
                <FolderPlus className="w-3.5 h-3.5 text-[#ff64a8]" />
                <span>Save to Desktop Folder</span>
              </button>
            </div>
          </div>

          {wordPreviewMode ? (
            <div className="bg-[#f8fafc] text-slate-900 border border-[#00f0ff]/35 p-6 sm:p-10 max-w-3xl mx-auto shadow-2xl space-y-4">
              <div className="border-b-2 border-sky-600 pb-3">
                <h3 className="text-2xl font-bold text-slate-900">{wordDoc.title}</h3>
                <p className="text-xs text-slate-600 mt-1">
                  {wordDoc.subtitle} · {wordDoc.dateLabel}
                </p>
              </div>
              {wordDoc.sections.map((sec) =>
                sec.kind === 'heading' ? (
                  <h4 key={sec.id} className="text-base font-bold text-sky-700 pt-2">
                    {sec.text}
                  </h4>
                ) : sec.kind === 'bullets' ? (
                  <ul key={sec.id} className="list-disc pl-6 space-y-1 text-sm text-slate-800">
                    {sec.text
                      .split('\n')
                      .map((line) => line.replace(/^[-•*]\s*/, '').trim())
                      .filter(Boolean)
                      .map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                  </ul>
                ) : (
                  <p key={sec.id} className="text-sm leading-relaxed text-slate-800 whitespace-pre-line">
                    {sec.text}
                  </p>
                )
              )}
            </div>
          ) : (
            <div className="space-y-3 border border-white/10 bg-[#070914]/90 p-4 sm:p-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pb-3 border-b border-white/10">
                <label className="block space-y-1">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    Document Title
                  </span>
                  <input
                    type="text"
                    value={wordDoc.title}
                    onChange={(e) => setWordDoc((prev) => ({ ...prev, title: e.target.value }))}
                    className="w-full bg-[#0b0e1c] border border-white/14 focus:border-[#00f0ff]/70 focus:outline-none px-3 py-2 text-sm font-semibold text-[#eef6ff]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    Subtitle / Header Note
                  </span>
                  <input
                    type="text"
                    value={wordDoc.subtitle}
                    onChange={(e) => setWordDoc((prev) => ({ ...prev, subtitle: e.target.value }))}
                    className="w-full bg-[#0b0e1c] border border-white/14 focus:border-[#00f0ff]/70 focus:outline-none px-3 py-2 text-sm text-slate-200"
                  />
                </label>
              </div>

              <div className="space-y-3">
                {wordDoc.sections.map((sec, idx) => (
                  <div
                    key={sec.id}
                    className="border border-white/10 bg-[#0b0e1c]/80 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <select
                        value={sec.kind}
                        onChange={(e) =>
                          setWordDoc((prev) => ({
                            ...prev,
                            sections: prev.sections.map((item) =>
                              item.id === sec.id
                                ? { ...item, kind: e.target.value as WordBlockKind }
                                : item
                            ),
                          }))
                        }
                        aria-label="Block type"
                        className="bg-[#07080f] border border-white/15 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-[#00f0ff] focus:outline-none"
                      >
                        <option value="heading">Heading</option>
                        <option value="paragraph">Paragraph</option>
                        <option value="bullets">Bullet List</option>
                      </select>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveWordSection(idx, -1)}
                          disabled={idx === 0}
                          aria-label="Move block up"
                          className="p-1 text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveWordSection(idx, 1)}
                          disabled={idx === wordDoc.sections.length - 1}
                          aria-label="Move block down"
                          className="p-1 text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setWordDoc((prev) => ({
                              ...prev,
                              sections:
                                prev.sections.length > 1
                                  ? prev.sections.filter((item) => item.id !== sec.id)
                                  : prev.sections,
                            }))
                          }
                          aria-label="Delete block"
                          className="p-1 text-slate-400 hover:text-[#ff64a8] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {sec.kind === 'heading' ? (
                      <input
                        type="text"
                        value={sec.text}
                        onChange={(e) =>
                          setWordDoc((prev) => ({
                            ...prev,
                            sections: prev.sections.map((item) =>
                              item.id === sec.id ? { ...item, text: e.target.value } : item
                            ),
                          }))
                        }
                        className="w-full bg-[#07080f] border border-white/10 focus:border-[#00f0ff]/60 focus:outline-none px-3 py-2 text-sm font-semibold text-[#eef6ff]"
                      />
                    ) : (
                      <textarea
                        rows={sec.kind === 'bullets' ? 3 : 3}
                        value={sec.text}
                        onChange={(e) =>
                          setWordDoc((prev) => ({
                            ...prev,
                            sections: prev.sections.map((item) =>
                              item.id === sec.id ? { ...item, text: e.target.value } : item
                            ),
                          }))
                        }
                        placeholder={
                          sec.kind === 'bullets' ? 'One bullet item per line...' : 'Paragraph text...'
                        }
                        className="w-full bg-[#07080f] border border-white/10 focus:border-[#00f0ff]/60 focus:outline-none px-3 py-2 text-xs sm:text-sm text-slate-200 leading-relaxed resize-y"
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: EXCEL BUILDER                                              */}
      {/* ================================================================= */}
      {activeTool === 'excel' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-2 border border-white/14 bg-[#07080f] px-3 py-1.5">
                <Table2 className="w-3.5 h-3.5 text-[#c084fc]" />
                <input
                  type="text"
                  value={excelSheet.sheetName}
                  onChange={(e) =>
                    setExcelSheet((prev) => ({ ...prev, sheetName: e.target.value }))
                  }
                  aria-label="Sheet name"
                  className="bg-transparent text-xs font-semibold text-[#eef6ff] focus:outline-none w-36 sm:w-44"
                />
              </label>
              <button
                type="button"
                onClick={addExcelRow}
                className="inline-flex items-center gap-1 px-2.5 py-2 border border-white/12 bg-white/[0.03] hover:border-[#a855f7]/55 text-xs text-slate-300 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Row</span>
              </button>
              <button
                type="button"
                onClick={addExcelColumn}
                className="inline-flex items-center gap-1 px-2.5 py-2 border border-white/12 bg-white/[0.03] hover:border-[#a855f7]/55 text-xs text-slate-300 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Column</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportXlsx}
                className="cyber-chamfer-sm inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#a855f7]/65 bg-[#a855f7]/20 hover:bg-[#a855f7]/32 text-xs font-semibold text-[#f3e8ff] transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#c084fc]" />
                <span>Export .XLSX</span>
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="cyber-chamfer-sm inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#00f0ff]/45 bg-[#00f0ff]/12 hover:bg-[#00f0ff]/22 text-xs font-medium text-[#e6fcff] transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#00f0ff]" />
                <span>Export .CSV</span>
              </button>
              <button
                type="button"
                onClick={handleSaveExcelDesktop}
                disabled={isSavingDesktop}
                className="cyber-chamfer-sm inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#ff2a85]/50 bg-[#ff2a85]/12 hover:bg-[#ff2a85]/22 text-xs font-medium text-[#ffe4f0] transition-colors cursor-pointer disabled:opacity-50"
              >
                <FolderPlus className="w-3.5 h-3.5 text-[#ff64a8]" />
                <span>Save to Desktop Folder</span>
              </button>
            </div>
          </div>

          {/* Formula Bar */}
          <div className="flex items-center gap-2 border border-[#a855f7]/35 bg-[#07080f] px-3 py-2">
            <span className="font-mono text-xs font-semibold text-[#c084fc] shrink-0">
              {activeCellRef}
            </span>
            <span className="font-mono text-xs text-slate-500 shrink-0">fx</span>
            <input
              type="text"
              value={activeFormulaRaw}
              onChange={(e) => updateExcelCell(selectedCell.r, selectedCell.c, e.target.value)}
              placeholder="Value or formula (e.g., =SUM(B2:B7) or =B2-C2)"
              aria-label="Formula bar"
              className="flex-1 min-w-0 bg-transparent font-mono text-xs text-[#eef6ff] placeholder:text-slate-600 focus:outline-none"
            />
          </div>

          {/* Editable Spreadsheet Grid */}
          <div className="overflow-x-auto border border-white/12 bg-[#070914]">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-[#11162b]">
                  <th className="w-10 px-2 py-2 border-b border-r border-white/10 font-mono text-[10px] text-slate-500">
                    #
                  </th>
                  {excelSheet.headers.map((header, cIdx) => (
                    <th
                      key={cIdx}
                      className="min-w-[130px] border-b border-r border-white/10 p-0 text-left"
                    >
                      <div className="px-2 pt-1 font-mono text-[9px] text-[#c084fc]/80">
                        {indexToColLetters(cIdx)}
                      </div>
                      <input
                        type="text"
                        value={header}
                        onChange={(e) => updateExcelHeader(cIdx, e.target.value)}
                        aria-label={`Column ${indexToColLetters(cIdx)} header`}
                        className="w-full bg-transparent px-2 pb-1.5 text-xs font-semibold text-[#eef6ff] focus:outline-none focus:bg-[#a855f7]/10"
                      />
                    </th>
                  ))}
                  <th className="w-9 border-b border-white/10" />
                </tr>
              </thead>
              <tbody>
                {excelSheet.rows.map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    className={
                      rIdx === excelSheet.rows.length - 1 &&
                      row[0]?.toUpperCase() === 'TOTAL'
                        ? 'bg-[#a855f7]/[0.08] font-semibold'
                        : 'hover:bg-white/[0.02]'
                    }
                  >
                    <td className="px-2 py-1.5 border-b border-r border-white/10 text-center font-mono text-[10px] text-slate-500 tabular-nums">
                      {rIdx + 2}
                    </td>
                    {excelSheet.headers.map((_, cIdx) => {
                      const raw = row[cIdx] ?? '';
                      const isSelected = selectedCell.r === rIdx && selectedCell.c === cIdx;
                      const isFormula = raw.startsWith('=');
                      const displayVal = isSelected
                        ? raw
                        : isFormula
                          ? evaluateExcelCell(raw, excelSheet.rows)
                          : raw;

                      return (
                        <td
                          key={cIdx}
                          className={`border-b border-r border-white/10 p-0 ${
                            isSelected ? 'ring-1 ring-inset ring-[#00f0ff] bg-[#00f0ff]/[0.08]' : ''
                          }`}
                        >
                          <input
                            type="text"
                            value={displayVal}
                            onFocus={() => setSelectedCell({ r: rIdx, c: cIdx })}
                            onChange={(e) => updateExcelCell(rIdx, cIdx, e.target.value)}
                            aria-label={`Cell ${indexToColLetters(cIdx)}${rIdx + 2}`}
                            className={`w-full bg-transparent px-2.5 py-2 text-xs focus:outline-none tabular-nums ${
                              isFormula && !isSelected
                                ? 'font-mono text-[#7cf7ff]'
                                : 'text-slate-100'
                            }`}
                          />
                        </td>
                      );
                    })}
                    <td className="border-b border-white/10 text-center">
                      <button
                        type="button"
                        onClick={() => removeExcelRow(rIdx)}
                        disabled={excelSheet.rows.length <= 1}
                        aria-label={`Delete row ${rIdx + 2}`}
                        className="p-1 text-slate-500 hover:text-[#ff64a8] disabled:opacity-25 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="font-mono text-[10px] text-slate-500">
            Supports live formulas: =SUM(B2:B7), =AVERAGE(C2:C7), =MIN(...), =MAX(...), =COUNT(...), and =B2-C2.
          </p>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: POWERPOINT CREATOR                                         */}
      {/* ================================================================= */}
      {activeTool === 'ppt' && activeSlide && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={pptDeck.theme}
                onChange={(e) =>
                  setPptDeck((prev) => ({ ...prev, theme: e.target.value as PptThemeId }))
                }
                aria-label="Presentation theme"
                className="bg-[#07080f] border border-white/16 px-3 py-2 text-xs text-slate-200 focus:border-[#ff2a85]/60 focus:outline-none"
              >
                {PPT_THEMES.map((t) => (
                  <option key={t.id} value={t.id}>
                    Theme: {t.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={addSlide}
                className="inline-flex items-center gap-1 px-2.5 py-2 border border-white/12 bg-white/[0.03] hover:border-[#ff2a85]/55 text-xs text-slate-300 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Slide</span>
              </button>
              <button
                type="button"
                onClick={duplicateSlide}
                className="inline-flex items-center gap-1 px-2.5 py-2 border border-white/12 bg-white/[0.03] hover:border-[#ff2a85]/55 text-xs text-slate-300 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Duplicate</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleExportPptx()}
                disabled={isExporting}
                className="cyber-chamfer-sm inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#ff2a85]/65 bg-[#ff2a85]/20 hover:bg-[#ff2a85]/32 text-xs font-semibold text-[#ffe4f0] transition-colors cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5 text-[#ff64a8]" />
                <span>Export .PPTX</span>
              </button>
              <button
                type="button"
                onClick={handleSavePptDesktop}
                disabled={isSavingDesktop}
                className="cyber-chamfer-sm inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#00f0ff]/45 bg-[#00f0ff]/12 hover:bg-[#00f0ff]/22 text-xs font-medium text-[#e6fcff] transition-colors cursor-pointer disabled:opacity-50"
              >
                <FolderPlus className="w-3.5 h-3.5 text-[#00f0ff]" />
                <span>Save to Desktop Folder</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[230px_1fr] gap-4">
            {/* Slide Strip */}
            <div className="flex lg:flex-col gap-2 overflow-x-auto lg:overflow-y-auto lg:max-h-[460px] pb-1 lg:pb-0">
              {pptDeck.slides.map((slide, idx) => (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setActiveSlideIdx(idx)}
                  className={`min-w-[160px] lg:min-w-0 text-left p-2.5 border transition-colors cursor-pointer ${
                    idx === activeSlideIdx
                      ? 'border-[#ff2a85]/75 bg-[#ff2a85]/[0.14] text-[#fff0f7]'
                      : 'border-white/10 bg-[#070914] text-slate-400 hover:text-slate-200 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-[10px] mb-1">
                    <span className="text-[#ff64a8]">SLIDE {String(idx + 1).padStart(2, '0')}</span>
                    <span className="tabular-nums text-slate-500">{slide.bullets.length} pts</span>
                  </div>
                  <p className="text-xs font-medium truncate">{slide.title}</p>
                </button>
              ))}
            </div>

            {/* Slide Live Preview + Editor */}
            <div className="space-y-4 min-w-0">
              {/* 16:9 Live Slide Preview */}
              <div
                className="relative aspect-[16/9] border p-5 sm:p-8 flex flex-col justify-between overflow-hidden"
                style={{
                  backgroundColor: `#${activeThemeSpec.bgHex}`,
                  borderColor: `#${activeThemeSpec.accentHex}70`,
                }}
              >
                <div
                  className="absolute inset-x-0 top-0 h-1.5"
                  style={{
                    backgroundColor: `#${
                      activeSlideIdx === 0
                        ? activeThemeSpec.accentHex
                        : activeThemeSpec.secondaryHex
                    }`,
                  }}
                />
                <div className="space-y-1">
                  <span
                    className="font-mono text-[10px] tracking-[0.2em] uppercase"
                    style={{ color: `#${activeThemeSpec.accentHex}` }}
                  >
                    Slide {String(activeSlideIdx + 1).padStart(2, '0')} /{' '}
                    {String(pptDeck.slides.length).padStart(2, '0')}
                  </span>
                  <h3
                    className={`${
                      activeSlideIdx === 0 ? 'text-xl sm:text-3xl' : 'text-lg sm:text-2xl'
                    } font-display font-bold leading-tight`}
                    style={{ color: `#${activeThemeSpec.textHex}` }}
                  >
                    {activeSlide.title}
                  </h3>
                  {activeSlideIdx === 0 && pptDeck.subtitle && (
                    <p className="text-xs sm:text-sm" style={{ color: `#${activeThemeSpec.accentHex}` }}>
                      {pptDeck.subtitle}
                    </p>
                  )}
                </div>

                <ul className="space-y-1.5 sm:space-y-2.5 my-auto pt-3">
                  {activeSlide.bullets.slice(0, 5).map((b, i) => (
                    <li
                      key={i}
                      className="text-xs sm:text-sm flex items-start gap-2 leading-snug"
                      style={{ color: `#${activeThemeSpec.textHex}` }}
                    >
                      <span
                        className="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: `#${activeThemeSpec.accentHex}` }}
                      />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>

                <div className="flex items-center justify-between pt-2 text-[10px] font-mono opacity-75">
                  <span style={{ color: `#${activeThemeSpec.mutedHex}` }}>
                    {pptDeck.deckTitle}
                  </span>
                  <span style={{ color: `#${activeThemeSpec.mutedHex}` }}>
                    Byte Office Studio
                  </span>
                </div>
              </div>

              {/* Active Slide Editor Card */}
              <div className="border border-white/12 bg-[#070914] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#ff64a8]">
                    Edit Slide {activeSlideIdx + 1}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveSlide(activeSlideIdx, -1)}
                      disabled={activeSlideIdx === 0}
                      aria-label="Move slide earlier"
                      className="p-1 text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveSlide(activeSlideIdx, 1)}
                      disabled={activeSlideIdx === pptDeck.slides.length - 1}
                      aria-label="Move slide later"
                      className="p-1 text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSlide(activeSlideIdx)}
                      disabled={pptDeck.slides.length <= 1}
                      aria-label="Delete slide"
                      className="p-1 text-slate-400 hover:text-[#ff64a8] disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <label className="block space-y-1">
                  <span className="font-mono text-[10px] text-slate-400 uppercase">Slide Title</span>
                  <input
                    type="text"
                    value={activeSlide.title}
                    onChange={(e) => updateActiveSlide({ title: e.target.value })}
                    className="w-full bg-[#0b0e1c] border border-white/14 focus:border-[#ff2a85]/60 focus:outline-none px-3 py-2 text-sm font-semibold text-[#eef6ff]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-mono text-[10px] text-slate-400 uppercase">
                    Bullets (one per line)
                  </span>
                  <textarea
                    rows={3}
                    value={activeSlide.bullets.join('\n')}
                    onChange={(e) =>
                      updateActiveSlide({
                        bullets: e.target.value.split('\n').filter((line) => line.length > 0),
                      })
                    }
                    className="w-full bg-[#0b0e1c] border border-white/14 focus:border-[#ff2a85]/60 focus:outline-none px-3 py-2 text-xs sm:text-sm text-slate-200 leading-relaxed resize-y"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-mono text-[10px] text-slate-400 uppercase">
                    Speaker Notes
                  </span>
                  <textarea
                    rows={2}
                    value={activeSlide.notes}
                    onChange={(e) => updateActiveSlide({ notes: e.target.value })}
                    className="w-full bg-[#0b0e1c] border border-white/14 focus:border-[#ff2a85]/60 focus:outline-none px-3 py-2 text-xs text-slate-300 resize-y"
                  />
                </label>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
