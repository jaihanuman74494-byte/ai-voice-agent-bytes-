/**
 * Bytes' structured intent router ("human brain") & smart desktop launcher catalog.
 * Breaks every voice or typed command into an explicit intent, ordered plan,
 * natural spoken reply, structured actions, recommended website/tool, and
 * mandatory confirmation gating for destructive or system-modifying operations.
 */

import { parsePaintCommand } from '../utils/paintEngine';
import {
  findRelevantMemories,
  parseMemoryInstruction,
  type ByteMemoryState,
} from '../utils/byteMemory';

export type ByteIntent =
  | 'build_app'
  | 'open_app'
  | 'web_search'
  | 'system_update'
  | 'auto_fix'
  | 'database'
  | 'pc_task'
  | 'create_word'
  | 'create_excel'
  | 'create_ppt'
  | 'paint_draw'
  | 'memory'
  | 'chat';

export type LauncherCategory =
  | 'Web Dev & Code'
  | 'AI & Design'
  | 'Database & Cloud'
  | 'Research & Browse'
  | 'System';

export type LauncherAccent = 'cyan' | 'magenta' | 'violet';

export interface LauncherSite {
  id: string;
  name: string;
  category: LauncherCategory;
  description: string;
  domain: string;
  url: string;
  accent: LauncherAccent;
  kind: 'external' | 'local_dev' | 'sandbox_files' | 'workspace_updates';
}

export const CYBER_LAUNCHER_SITES: readonly LauncherSite[] = [
  // Web Dev & Code
  {
    id: 'github',
    name: 'GitHub',
    category: 'Web Dev & Code',
    description: 'Repositories, pull requests, and CI workflows.',
    domain: 'github.com',
    url: 'https://github.com',
    accent: 'cyan',
    kind: 'external',
  },
  {
    id: 'stackblitz',
    name: 'StackBlitz',
    category: 'Web Dev & Code',
    description: 'Instant browser IDE for React, Vite, and Node.',
    domain: 'stackblitz.com',
    url: 'https://stackblitz.com',
    accent: 'magenta',
    kind: 'external',
  },
  {
    id: 'codepen',
    name: 'CodePen',
    category: 'Web Dev & Code',
    description: 'Sketch and test CSS, SVG, and UI animations.',
    domain: 'codepen.io',
    url: 'https://codepen.io',
    accent: 'violet',
    kind: 'external',
  },
  {
    id: 'local-dev',
    name: 'Local Dev Server',
    category: 'Web Dev & Code',
    description: 'Open this live workspace or switch to Builder.',
    domain: 'localhost:3000',
    url: 'http://localhost:3000',
    accent: 'cyan',
    kind: 'local_dev',
  },

  // AI & Design
  {
    id: 'ai-studio',
    name: 'Google AI Studio',
    category: 'AI & Design',
    description: 'Prototype prompts, schemas, and AI workflows.',
    domain: 'aistudio.google.com',
    url: 'https://aistudio.google.com',
    accent: 'cyan',
    kind: 'external',
  },
  {
    id: 'figma',
    name: 'Figma',
    category: 'AI & Design',
    description: 'Wireframes, design systems, and UI prototypes.',
    domain: 'figma.com',
    url: 'https://www.figma.com',
    accent: 'magenta',
    kind: 'external',
  },
  {
    id: 'canva',
    name: 'Canva',
    category: 'AI & Design',
    description: 'Quick graphics, banners, slides, and mockups.',
    domain: 'canva.com',
    url: 'https://www.canva.com',
    accent: 'violet',
    kind: 'external',
  },

  // Database & Cloud
  {
    id: 'firebase',
    name: 'Firebase Console',
    category: 'Database & Cloud',
    description: 'Firestore data, authentication, and security rules.',
    domain: 'console.firebase.google.com',
    url: 'https://console.firebase.google.com',
    accent: 'magenta',
    kind: 'external',
  },
  {
    id: 'supabase',
    name: 'Supabase Dashboard',
    category: 'Database & Cloud',
    description: 'Postgres tables, SQL editor, and edge APIs.',
    domain: 'supabase.com',
    url: 'https://supabase.com/dashboard',
    accent: 'cyan',
    kind: 'external',
  },

  // Research & Browse
  {
    id: 'google-search',
    name: 'Google Search',
    category: 'Research & Browse',
    description: 'Search docs, releases, and answers online.',
    domain: 'google.com',
    url: 'https://www.google.com',
    accent: 'cyan',
    kind: 'external',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    category: 'Research & Browse',
    description: 'Tutorials, tech talks, and visual walkthroughs.',
    domain: 'youtube.com',
    url: 'https://www.youtube.com',
    accent: 'magenta',
    kind: 'external',
  },
  {
    id: 'mdn',
    name: 'MDN Web Docs',
    category: 'Research & Browse',
    description: 'Authoritative HTML, CSS, and Web API references.',
    domain: 'developer.mozilla.org',
    url: 'https://developer.mozilla.org',
    accent: 'violet',
    kind: 'external',
  },

  // System
  {
    id: 'desktop-output',
    name: 'Desktop Output Folder',
    category: 'System',
    description: 'Inspect generated files inside ./byte-workspace/.',
    domain: './byte-workspace/',
    url: '',
    accent: 'violet',
    kind: 'sandbox_files',
  },
  {
    id: 'workspace-updates',
    name: 'Workspace Updates',
    category: 'System',
    description: 'Read-only dependency and package health check.',
    domain: 'npm outdated',
    url: '',
    accent: 'cyan',
    kind: 'workspace_updates',
  },
];

export const LAUNCHER_CATEGORIES: readonly LauncherCategory[] = [
  'Web Dev & Code',
  'AI & Design',
  'Database & Cloud',
  'Research & Browse',
  'System',
];

export function getLauncherSiteById(id: string): LauncherSite | undefined {
  return CYBER_LAUNCHER_SITES.find((site) => site.id === id);
}

export interface ByteBrainAction {
  kind:
    | 'sandbox'
    | 'ai_build'
    | 'open_tab'
    | 'open_office'
    | 'open_paint'
    | 'memory_op'
    | 'open_app'
    | 'open_preview'
    | 'open_site'
    | 'web_search'
    | 'check_updates'
    | 'db_query'
    | 'auto_fix'
    | 'safety_check'
    | 'system_info';
  label: string;
  target?: string;
  payload?: Record<string, unknown>;
  destructive?: boolean;
}

export interface ByteReasoningChain {
  understand: string;
  plan: string;
  act: string;
  verifyAndSpeak: string;
  matchedMemories: string[];
  followUpQuestion?: string;
}

export interface ByteBrainDecision {
  intent: ByteIntent;
  confidence: number;
  normalizedCommand: string;
  plan: string[];
  spokenReply: string;
  actions: ByteBrainAction[];
  requiresConfirmation: boolean;
  riskReason?: string;
  suggestedSite?: LauncherSite;
  launchUrl?: string;
  offlineMode?: boolean;
  reasoning: ByteReasoningChain;
  followUpQuestion?: string;
}

export interface RouteByteIntentOptions {
  isOffline?: boolean;
  memory?: ByteMemoryState;
}

export interface OfflineExecutionPayload {
  spokenPlan: string;
  requiresApproval: boolean;
  riskLevel: 'low' | 'medium' | 'high';
  riskReason?: string;
  tasks: Array<{
    kind: string;
    title: string;
    detail: string;
    terminalOutput?: string;
  }>;
  previewHtml?: string;
  codeFiles?: Array<{ path: string; language: string; content: string }>;
  sqlPreview?: string;
  dbAction?: 'none' | 'upsert_table' | 'drop_table';
  targetTable?: string;
  tableColumns?: Array<{ name: string; type: string; constraint?: string }>;
  sampleRows?: string[];
}

const WAKE_PHRASE_PREFIX_RE = /^\s*(?:hey|hello|hi)\s+bytes?[,.:!?\s-]*/i;

const DESTRUCTIVE_RE =
  /\b(rm\s+-rf|rm\s+-r|delete\b|remove\b.*\b(file|folder|dir|table|row|record|database|db|data)|drop\b.*\b(table|database|db|collection|schema)|truncate\b.*\b(table|database|db)|overwrite\b|wipe\b|erase\b|reset\s+(db|database|workspace|system)|format\s+disk|sudo\b|chmod\s+777|uninstall\b|kill\s+process)\b/i;

const CHECK_UPDATES_RE =
  /\b(check\s+(?:my\s+|for\s+|the\s+)?updates?|outdated\s+packages?|package\s+health|updates?\s+check|any\s+updates?|workspace\s+updates?)\b/i;

const SYSTEM_UPDATE_RE =
  /\b(update\b.*\b(system|os|package|packages|dependencies|deps|npm|node|drivers|firmware)|upgrade\b|npm\s+install|yarn\s+add|pnpm\s+add|install\s+\S+)\b/i;

const DATABASE_RE =
  /\b(sql|database|db\b|table|tables|schema|postgres|postgresql|sqlite|firestore|firebase|supabase|migration|column|columns|row|rows|query|select\s+from|create\s+table|alter\s+table|drop\s+table|truncate)\b/i;

const AUTO_FIX_RE =
  /\b(fix\b|debug\b|repair\b|auto[\s-]?fix|validate\b.*\bjson|check\b.*\berrors?|diagnose|troubleshoot|lint|monitor|health\s+check|why\s+is.*broken)\b/i;

const WEB_SEARCH_RE =
  /\b(search\s+(?:the\s+)?web(?:\s+for)?|google\b|look\s+up|find\s+online|search\s+for|search\s+online|browse(?:\s+to|\s+for)?|research\b)\b/i;

const OPEN_PANEL_RE =
  /\b(open|show|switch\s+to|go\s+to|launch|view|start)\s+(?:the\s+)?(browser|chrome|code\s+editor|vs\s*code|editor|calculator|calc|workspace|preview|builder|launcher|office(?:\s+suite)?|paint(?:\s+studio)?|canvas|tasks?|terminal|activity|database)\b/i;

const PAINT_DRAW_RE =
  /\b(clear|wipe|reset|blank)\s+(?:the\s+)?canvas\b|\b(draw|paint|sketch)\s+(?:a|an|the|me|my|some)?\s*(?!.*\b(app|website|webpage|dashboard|schema|table|database|word|excel|powerpoint|spreadsheet|presentation|slides?|resume|letter)\b).+/i;

const PAINT_TEXT_RE =
  /\b(?:add|write|put|draw)\s+text\s+["'“”‘’]?[^"'“”‘’]+["'“”‘’]?\s*(?:at|in|on)\s+the\s+(?:top|bottom|center|left|right)\b|\b(?:add|put)\s+text\s+["'“”‘’][^"'“”‘’]+["'“”‘’]/i;

const CREATE_WORD_RE =
  /\b(word\s+(?:doc|document|file|writer|studio)|\.docx\b|business\s+letter|cover\s+letter|resume\b|meeting\s+notes|report\s+in\s+word|letter\s+in\s+word|document\s+in\s+word|\bin\s+word\b)\b/i;

const CREATE_EXCEL_RE =
  /\b(excel\b|spreadsheet\b|\.xlsx\b|\.csv\b|monthly\s+budget|inventory\s+sheet|sales\s+sheet|budget\s+sheet|in\s+excel|excel\s+(?:sheet|builder|studio))\b/i;

const CREATE_PPT_RE =
  /\b(powerpoint\b|power\s*point\b|\.pptx?\b|slide\s*deck|presentation\b|\d+\s*[- ]?\s*slides?\b|pitch\s+deck|in\s+powerpoint|ppt\s+(?:deck|creator|studio))\b/i;

const PC_TASK_RE =
  /\b(list\b.*\bfiles?|show\b.*\bfiles?|workspace\s+files?|output\s+folder|desktop\s+output|create\b.*\bfile|write\b.*\bfile|save\b.*\bfile|node\s+version|check\s+node|directory\s+stat|workspace\s+summary|run\s+(?:a\s+)?(?:safe\s+)?script|disk|folder)\b/i;

const BUILD_APP_RE =
  /\b(build|create|make|design|generate|code|develop|craft|scaffold|write|prototype)\b.*\b(app|webpage|web\s+page|website|page|site|landing|pricing|dashboard|component|ui|form|calculator|game|portfolio|api|server|tracker|todo|poster|banner|logo|wireframe|mockup|animation|css)\b/i;

const CHAT_GREETING_RE =
  /^\s*(?:hi|hello|hey|yo|good\s+(?:morning|afternoon|evening)|who\s+are\s+you|what\s+can\s+you\s+do|help|thanks?|thank\s+you|how\s+are\s+you)\b/i;

const EXPLICIT_SITE_PATTERNS: ReadonlyArray<{ id: string; pattern: RegExp }> = [
  { id: 'github', pattern: /\b(github|git\s*hub|pull\s+request|repo(?:sitory)?)\b/i },
  { id: 'stackblitz', pattern: /\b(stackblitz|stack\s*blitz)\b/i },
  { id: 'codepen', pattern: /\b(codepen|code\s*pen)\b/i },
  { id: 'local-dev', pattern: /\b(local\s*dev(?:\s*server)?|localhost(?::\d+)?)\b/i },
  { id: 'ai-studio', pattern: /\b(google\s+ai\s+studio|ai\s+studio|gemini\s+studio)\b/i },
  { id: 'figma', pattern: /\b(figma)\b/i },
  { id: 'canva', pattern: /\b(canva)\b/i },
  { id: 'firebase', pattern: /\b(firebase|firestore)\b/i },
  { id: 'supabase', pattern: /\b(supabase)\b/i },
  { id: 'youtube', pattern: /\b(youtube|you\s*tube)\b/i },
  { id: 'mdn', pattern: /\b(mdn|mozilla\s+docs|web\s+docs)\b/i },
  { id: 'desktop-output', pattern: /\b(desktop\s+output(?:\s+folder)?|output\s+folder)\b/i },
  { id: 'workspace-updates', pattern: /\b(workspace\s+updates?|check\s+(?:my\s+)?updates?)\b/i },
];

export function stripWakePhrase(input: string): string {
  return input.replace(WAKE_PHRASE_PREFIX_RE, '').trim();
}

function extractSearchQuery(command: string): string {
  const cleaned = command
    .replace(WEB_SEARCH_RE, '')
    .replace(/^\s*(?:for|about|on)\s+/i, '')
    .trim();
  return cleaned || command.trim();
}

/**
 * Matches an explicit or task-appropriate launcher tool/website for a user prompt.
 */
export function suggestLauncherSite(
  command: string
): { site: LauncherSite; url: string; explicit: boolean } | null {
  const clean = stripWakePhrase(command) || command.trim();

  // 1. Explicit tool/site mention always wins
  for (const entry of EXPLICIT_SITE_PATTERNS) {
    if (entry.pattern.test(clean)) {
      const site = getLauncherSiteById(entry.id);
      if (site) {
        let launchUrl = site.url;
        if (site.id === 'youtube' && /\b(search|find|watch|tutorial|video)\b/i.test(clean)) {
          const ytQuery = clean
            .replace(/\b(open|launch|go\s+to|search|find|watch|on|youtube|you\s*tube|for)\b/gi, ' ')
            .replace(/\s+/g, ' ')
            .trim();
          if (ytQuery) {
            launchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(ytQuery)}`;
          }
        }
        return { site, url: launchUrl, explicit: true };
      }
    }
  }

  // 2. Smart contextual tool recommendation by task type
  if (/\b(poster|banner|flyer|social\s+post|graphic|logo|thumbnail|presentation|slides)\b/i.test(clean)) {
    const site = getLauncherSiteById('canva');
    if (site) return { site, url: site.url, explicit: false };
  }
  if (/\b(wireframe|mockup|design\s+system|ui\s+kit|layout\s+design|design\s+a\s+(?:ui|screen|app|page))\b/i.test(clean)) {
    const site = getLauncherSiteById('figma');
    if (site) return { site, url: site.url, explicit: false };
  }
  if (/\b(css\s+animation|keyframes?|svg\s+sketch|quick\s+pen|ui\s+snippet)\b/i.test(clean)) {
    const site = getLauncherSiteById('codepen');
    if (site) return { site, url: site.url, explicit: false };
  }
  if (/\b(video|tutorial|walkthrough|crash\s+course|watch\s+how)\b/i.test(clean)) {
    const site = getLauncherSiteById('youtube');
    if (site) {
      const q = clean.replace(/\b(find|watch|open|show|me|a|some)\b/gi, ' ').replace(/\s+/g, ' ').trim();
      const url = q
        ? `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`
        : site.url;
      return { site, url, explicit: false };
    }
  }
  if (/\b(docs?|documentation|mdn|api\s+reference|js\s+spec|html\s+spec|css\s+spec|web\s+api)\b/i.test(clean)) {
    const site = getLauncherSiteById('mdn');
    if (site) {
      const q = clean.replace(/\b(open|search|read|check|docs?|documentation|reference)\b/gi, ' ').replace(/\s+/g, ' ').trim();
      const url = q
        ? `https://developer.mozilla.org/en-US/search?q=${encodeURIComponent(q)}`
        : site.url;
      return { site, url, explicit: false };
    }
  }
  if (/\b(postgres|postgresql|sql\s+editor|edge\s+function|rls\s+policy)\b/i.test(clean)) {
    const site = getLauncherSiteById('supabase');
    if (site) return { site, url: site.url, explicit: false };
  }
  if (/\b(gemini|prompt\s+engineering|llm\s+prompt|ai\s+model)\b/i.test(clean)) {
    const site = getLauncherSiteById('ai-studio');
    if (site) return { site, url: site.url, explicit: false };
  }
  if (/\b(open\s+source|version\s+control|git\s+push|commit|branch|clone)\b/i.test(clean)) {
    const site = getLauncherSiteById('github');
    if (site) return { site, url: site.url, explicit: false };
  }
  if (/\b(react|vite|next\.?js|typescript|prototype)\b/i.test(clean) && BUILD_APP_RE.test(clean)) {
    const site = getLauncherSiteById('stackblitz');
    if (site) return { site, url: site.url, explicit: false };
  }

  return null;
}

type RawByteDecision = Omit<ByteBrainDecision, 'reasoning' | 'followUpQuestion'>;

function buildFollowUpQuestion(decision: RawByteDecision): string | undefined {
  switch (decision.intent) {
    case 'create_word':
      return 'Would you like me to export this as .DOCX or save a copy to your Desktop folder?';
    case 'create_excel':
      return 'Want me to add another category row, export .XLSX, or save it to your Desktop?';
    case 'create_ppt':
      return 'Should I adjust the theme or export the deck as .PPTX?';
    case 'paint_draw':
      return 'Want to add glowing text, adjust a color, or export this as PNG?';
    case 'build_app':
      return 'Would you like me to save this project to your Desktop folder or tweak the layout?';
    case 'database':
      return decision.requiresConfirmation
        ? 'Should I proceed with this schema change or cancel?'
        : 'Want me to add sample rows or export the SQL file?';
    case 'auto_fix':
      return 'Would you like me to check workspace updates next?';
    case 'web_search':
      return decision.offlineMode
        ? 'Want me to save this topic to your Memory Vault so you remember to search later?'
        : 'Should I turn these findings into a Word report or PowerPoint deck?';
    default:
      return undefined;
  }
}

function resolveActSummary(decision: RawByteDecision): string {
  switch (decision.intent) {
    case 'create_word':
      return 'Open Word Writer studio and populate structured document blocks.';
    case 'create_excel':
      return 'Open Excel Builder studio with live spreadsheet formulas.';
    case 'create_ppt':
      return 'Open PowerPoint Creator studio and compose themed slides.';
    case 'paint_draw':
      return 'Switch to Paint Studio and draw strokes/shapes live on canvas.';
    case 'memory':
      return 'Read or update Byte Memory Vault in localStorage.';
    case 'build_app':
      return decision.offlineMode
        ? 'Generate deterministic local preview and code scaffold in Builder.'
        : 'Send context to Builder engine with automatic offline fallback.';
    case 'database':
      return decision.requiresConfirmation
        ? 'Pause at Safety Gate with exact SQL preview.'
        : 'Update Database viewer and SQL preview.';
    case 'web_search':
      return decision.offlineMode
        ? 'Store search topic locally until internet returns.'
        : 'Run live web search and summarize findings.';
    case 'system_update':
      return 'Run read-only package/workspace health check.';
    case 'pc_task':
      return 'Execute safe allowlisted workspace action.';
    case 'open_app':
      return decision.suggestedSite
        ? `Launch ${decision.suggestedSite.name}.`
        : 'Switch to requested local workspace view.';
    case 'auto_fix':
      return 'Run diagnostics and prepare minimal fix.';
    default:
      return 'Respond directly with natural spoken audio.';
  }
}

function enrichWithReasoning(
  raw: RawByteDecision,
  memory?: ByteMemoryState
): ByteBrainDecision {
  const recall = memory
    ? findRelevantMemories(memory, raw.normalizedCommand)
    : { facts: [], tasks: [], contextNotes: [] };

  const matchedMemories: string[] = [
    ...recall.facts.slice(0, 3).map((f) => `${f.key}: ${f.value}`),
    ...recall.contextNotes.slice(0, 2),
  ].slice(0, 4);

  const memoryHint =
    matchedMemories.length > 0
      ? ` Recalled: ${matchedMemories.join(' · ')}.`
      : '';

  const goalLabel = raw.intent.replace('_', ' ');
  const followUpQuestion = buildFollowUpQuestion(raw);

  const reasoning: ByteReasoningChain = {
    understand: `Goal detected as "${goalLabel}"${raw.offlineMode ? ' (offline mode)' : ''}.${memoryHint}`,
    plan: raw.plan.slice(0, 4).join(' → '),
    act: resolveActSummary(raw),
    verifyAndSpeak: followUpQuestion
      ? `${raw.spokenReply} ${followUpQuestion}`
      : raw.spokenReply,
    matchedMemories,
    followUpQuestion,
  };

  return {
    ...raw,
    reasoning,
    followUpQuestion,
  };
}

export function routeByteIntent(
  rawInput: string,
  options: RouteByteIntentOptions = {}
): ByteBrainDecision {
  const rawDecision = routeByteIntentCore(rawInput, options);
  return enrichWithReasoning(rawDecision, options.memory);
}

function routeByteIntentCore(
  rawInput: string,
  options: RouteByteIntentOptions = {}
): RawByteDecision {
  const isOffline = Boolean(options.isOffline);
  const memory = options.memory;
  const normalizedCommand = stripWakePhrase(rawInput) || rawInput.trim();
  const isDestructive = DESTRUCTIVE_RE.test(normalizedCommand);
  const siteMatch = isDestructive ? null : suggestLauncherSite(normalizedCommand);

  // 0. Persistent Memory commands (Remember / Recall / Forget)
  const memInstruction = parseMemoryInstruction(normalizedCommand);
  if (memInstruction) {
    if (memInstruction.kind === 'remember') {
      const label =
        memInstruction.key === 'note'
          ? `"${memInstruction.value}"`
          : `your ${memInstruction.key} is ${memInstruction.value}`;
      return {
        intent: 'memory',
        confidence: 0.97,
        normalizedCommand,
        plan: [
          `Parse memory fact (${memInstruction.category})`,
          'Save locally in Byte Memory Vault (localStorage)',
          'Confirm aloud and apply to future tasks',
        ],
        spokenReply: `Got it, sir. I'll remember that ${label}.`,
        actions: [
          {
            kind: 'memory_op',
            label: `Remember ${memInstruction.key}: ${memInstruction.value}`,
            payload: memInstruction,
          },
        ],
        requiresConfirmation: false,
        offlineMode: isOffline,
      };
    }

    if (memInstruction.kind === 'forget') {
      return {
        intent: 'memory',
        confidence: 0.94,
        normalizedCommand,
        plan: [
          `Search Memory Vault for "${memInstruction.query}"`,
          'Remove matching saved facts locally',
          'Confirm completion aloud',
        ],
        spokenReply: `Removing saved memories matching ${memInstruction.query}, sir.`,
        actions: [
          {
            kind: 'memory_op',
            label: `Forget memories matching "${memInstruction.query}"`,
            payload: memInstruction,
          },
        ],
        requiresConfirmation: false,
        offlineMode: isOffline,
      };
    }

    const recalled = memory
      ? findRelevantMemories(memory, memInstruction.query)
      : { facts: [], tasks: [], contextNotes: [] };
    const summaryText =
      recalled.facts.length > 0
        ? recalled.facts.map((f) => `${f.key} is ${f.value}`).join('; ')
        : recalled.contextNotes.length > 0
          ? recalled.contextNotes.join('; ')
          : '';

    return {
      intent: 'memory',
      confidence: 0.95,
      normalizedCommand,
      plan: [
        'Query local Memory Vault in localStorage',
        'Match facts, active context, and recent tasks',
        'Speak the recalled answer aloud',
      ],
      spokenReply: summaryText
        ? `From memory, sir: ${summaryText}.`
        : memInstruction.query
          ? `I don't have anything saved about ${memInstruction.query} yet, sir. You can say "Remember that..." to teach me.`
          : 'Your Memory Vault is empty right now, sir. Tell me "Remember that..." anytime.',
      actions: [
        {
          kind: 'memory_op',
          label: memInstruction.query
            ? `Recall memories about "${memInstruction.query}"`
            : 'List saved memories',
          payload: memInstruction,
        },
      ],
      requiresConfirmation: false,
      offlineMode: isOffline,
    };
  }

  // Offline deterministic guard: keep local tools live, redirect cloud-only web searches cleanly
  if (isOffline && WEB_SEARCH_RE.test(normalizedCommand) && !isDestructive) {
    const query = extractSearchQuery(normalizedCommand);
    return {
      intent: 'web_search',
      confidence: 0.94,
      normalizedCommand,
      plan: [
        'Detected offline mode — skipping remote web search',
        `Log search topic "${query}" locally in Activity`,
        'Retry automatically once your internet connection returns',
      ],
      spokenReply: `You are currently offline, sir. I logged "${query}" locally so you can run a live search as soon as internet returns.`,
      actions: [
        {
          kind: 'system_info',
          label: `Save offline research cue: "${query}"`,
          payload: { query },
        },
      ],
      requiresConfirmation: false,
      offlineMode: true,
    };
  }

  // 1b-paint. Offline HTML5 Canvas Paint Studio intent
  if (!isDestructive && (PAINT_DRAW_RE.test(normalizedCommand) || PAINT_TEXT_RE.test(normalizedCommand))) {
    const paintPlan = parsePaintCommand(normalizedCommand);
    return {
      intent: 'paint_draw',
      confidence: 0.95,
      normalizedCommand,
      plan: [
        'Open Byte Paint Studio canvas',
        ...paintPlan.actions.map((a) => a.label),
        'Keep canvas editable for manual brush/shape refinements',
      ],
      spokenReply: paintPlan.spokenReply,
      actions: [
        {
          kind: 'open_paint',
          label: paintPlan.summary,
          target: 'paint',
          payload: { prompt: normalizedCommand },
        },
      ],
      requiresConfirmation: false,
      offlineMode: isOffline,
    };
  }

  // 1c. Offline Office Suite intents (Word Writer / Excel Builder / PowerPoint Creator)
  if (!isDestructive) {
    const wantsDesktopSave = /\b(save|desktop|folder|export)\b/i.test(normalizedCommand);

    if (CREATE_PPT_RE.test(normalizedCommand)) {
      return {
        intent: 'create_ppt',
        confidence: 0.96,
        normalizedCommand,
        plan: [
          'Open PowerPoint Creator inside Byte Office Suite',
          'Generate structured slides with bullets and speaker notes',
          wantsDesktopSave ? 'Save presentation outline to your Desktop folder' : 'Ready for editing and .PPTX export',
        ],
        spokenReply: 'Opening PowerPoint studio and generating your file, sir.',
        actions: [
          {
            kind: 'open_office',
            label: 'Open PowerPoint Creator and generate slide deck',
            target: 'ppt',
            payload: { tool: 'ppt', prompt: normalizedCommand, saveToDesktop: wantsDesktopSave },
          },
        ],
        requiresConfirmation: false,
        offlineMode: isOffline,
      };
    }

    if (CREATE_EXCEL_RE.test(normalizedCommand)) {
      return {
        intent: 'create_excel',
        confidence: 0.96,
        normalizedCommand,
        plan: [
          'Open Excel Builder inside Byte Office Suite',
          'Generate editable spreadsheet table with live formulas',
          wantsDesktopSave ? 'Save CSV copy to your Desktop folder' : 'Ready for editing and .XLSX / .CSV export',
        ],
        spokenReply: 'Opening Excel studio and generating your file, sir.',
        actions: [
          {
            kind: 'open_office',
            label: 'Open Excel Builder and generate spreadsheet',
            target: 'excel',
            payload: { tool: 'excel', prompt: normalizedCommand, saveToDesktop: wantsDesktopSave },
          },
        ],
        requiresConfirmation: false,
        offlineMode: isOffline,
      };
    }

    if (CREATE_WORD_RE.test(normalizedCommand)) {
      return {
        intent: 'create_word',
        confidence: 0.96,
        normalizedCommand,
        plan: [
          'Open Word Writer inside Byte Office Suite',
          'Generate formatted headings, paragraphs, and bullet blocks',
          wantsDesktopSave ? 'Save document draft to your Desktop folder' : 'Ready for editing and .DOCX export',
        ],
        spokenReply: 'Opening Word studio and generating your file, sir.',
        actions: [
          {
            kind: 'open_office',
            label: 'Open Word Writer and generate document',
            target: 'word',
            payload: { tool: 'word', prompt: normalizedCommand, saveToDesktop: wantsDesktopSave },
          },
        ],
        requiresConfirmation: false,
        offlineMode: isOffline,
      };
    }
  }

  // 1a. Safe read-only update check ("check my updates", "workspace updates")
  if (CHECK_UPDATES_RE.test(normalizedCommand)) {
    const updatesSite = getLauncherSiteById('workspace-updates');
    return {
      intent: 'system_update',
      confidence: 0.96,
      normalizedCommand,
      plan: [
        'Read package.json and local sandbox health',
        'Check npm outdated status (read-only)',
        'Report findings and require approval before upgrading',
      ],
      spokenReply: 'Opening Workspace Updates for you, sir.',
      actions: [
        {
          kind: 'check_updates',
          label: 'Run read-only workspace update check',
        },
      ],
      requiresConfirmation: false,
      suggestedSite: updatesSite,
    };
  }

  // 1b. System / package upgrade always pauses at the Safety Gate
  if (SYSTEM_UPDATE_RE.test(normalizedCommand)) {
    return {
      intent: 'system_update',
      confidence: 0.92,
      normalizedCommand,
      plan: [
        'Inspect requested system or package update command',
        'Pause at the Safety Gate for explicit user approval',
        'Log the planned update steps without modifying files automatically',
      ],
      spokenReply:
        'That looks like a system or package update. I paused at the Safety Gate so you can review and approve it first.',
      actions: [
        {
          kind: 'safety_check',
          label: 'Require user approval before updating system or packages',
          destructive: true,
        },
        {
          kind: 'ai_build',
          label: 'Draft safe update checklist and verification steps',
          destructive: true,
        },
      ],
      requiresConfirmation: true,
      riskReason:
        'Updating packages or system configuration can change versions or break dependencies. Approve before continuing.',
    };
  }

  // 2. Explicit site/tool launch ("open GitHub", "launch Figma", "open YouTube", etc.)
  const explicitOpenVerb = /\b(open|launch|go\s+to|visit|start|take\s+me\s+to|show)\b/i.test(
    normalizedCommand
  );
  if (siteMatch && siteMatch.explicit && explicitOpenVerb && !BUILD_APP_RE.test(normalizedCommand)) {
    const { site, url } = siteMatch;
    if (site.kind === 'sandbox_files') {
      return {
        intent: 'pc_task',
        confidence: 0.95,
        normalizedCommand,
        plan: [
          'Read entries inside ./byte-workspace/ safely',
          'Display generated output files in Activity',
        ],
        spokenReply: `Opening ${site.name} for you, sir.`,
        actions: [
          {
            kind: 'sandbox',
            label: 'List files in ./byte-workspace/',
            payload: { action: 'list_workspace_files' },
          },
        ],
        requiresConfirmation: false,
        suggestedSite: site,
      };
    }

    return {
      intent: 'open_app',
      confidence: 0.96,
      normalizedCommand,
      plan: [
        `Select ${site.name} (${site.domain})`,
        'Open site cleanly in a new browser tab',
        'Record active session card in Launcher',
      ],
      spokenReply: `Opening ${site.name} for you, sir.`,
      actions: [
        {
          kind: 'open_site',
          label: `Open ${site.name}`,
          target: site.id,
          payload: { siteId: site.id, url },
        },
      ],
      requiresConfirmation: false,
      suggestedSite: site,
      launchUrl: url,
    };
  }

  // 3. Database intent (destructive DB commands ALWAYS require confirmation)
  if (DATABASE_RE.test(normalizedCommand)) {
    const dbSite =
      siteMatch && (siteMatch.site.id === 'firebase' || siteMatch.site.id === 'supabase')
        ? siteMatch
        : null;
    return {
      intent: 'database',
      confidence: isDestructive ? 0.96 : 0.9,
      normalizedCommand,
      plan: isDestructive
        ? [
            'Analyze database schema impact before executing',
            'Generate exact SQL preview for inspection',
            'Pause at Safety Gate for Approve or Cancel',
          ]
        : [
            'Inspect current workspace table schema',
            'Draft clean SQL statement and sample rows',
            dbSite ? `Open ${dbSite.site.name} for live management` : 'Update Database viewer and preview SQL',
          ],
      spokenReply: isDestructive
        ? 'Hold on — that database change could remove or overwrite data. Please review the SQL preview and approve or cancel.'
        : dbSite
          ? `Opening ${dbSite.site.name} for you, sir.`
          : 'Got it. I am inspecting the schema and preparing your database update now.',
      actions: [
        ...(isDestructive
          ? [
              {
                kind: 'safety_check' as const,
                label: 'Confirm destructive database operation',
                destructive: true,
              },
            ]
          : []),
        {
          kind: 'db_query',
          label: isDestructive
            ? 'Preview destructive SQL before execution'
            : 'Generate schema update and SQL preview',
          destructive: isDestructive,
        },
      ],
      requiresConfirmation: isDestructive,
      riskReason: isDestructive
        ? 'This database command may drop, truncate, or delete stored records. Review carefully before approving.'
        : undefined,
      suggestedSite: dbSite?.site,
      launchUrl: dbSite?.url,
    };
  }

  // 4. Open App / Panel Navigation intent
  const openMatch = normalizedCommand.match(OPEN_PANEL_RE);
  if (openMatch && !isDestructive) {
    const rawTarget = openMatch[2].toLowerCase();
    if (rawTarget.includes('preview')) {
      return {
        intent: 'open_app',
        confidence: 0.93,
        normalizedCommand,
        plan: [
          'Verify index.html inside ./byte-workspace/',
          'Open the rendered HTML inside Builder',
        ],
        spokenReply: 'Opening Builder Preview for you, sir.',
        actions: [
          {
            kind: 'open_preview',
            label: 'Load ./byte-workspace/index.html into Builder Preview',
            target: 'index.html',
            payload: { filePath: 'index.html' },
          },
        ],
        requiresConfirmation: false,
      };
    }

    const desktopAppMap: Record<string, { appId: string; label: string }> = {
      browser: { appId: 'browser', label: 'Web Browser' },
      chrome: { appId: 'browser', label: 'Web Browser' },
      editor: { appId: 'editor', label: 'Code Editor' },
      'code editor': { appId: 'editor', label: 'Code Editor' },
      vscode: { appId: 'editor', label: 'Code Editor' },
      'vs code': { appId: 'editor', label: 'Code Editor' },
      calculator: { appId: 'calculator', label: 'Calculator' },
      calc: { appId: 'calculator', label: 'Calculator' },
    };

    if (rawTarget in desktopAppMap) {
      const app = desktopAppMap[rawTarget];
      const urlMatch = normalizedCommand.match(/https?:\/\/\S+/i);
      return {
        intent: 'open_app',
        confidence: 0.93,
        normalizedCommand,
        plan: [
          `Verify "${app.label}" is on the safe app allowlist`,
          'Request user confirmation before opening',
          'Use browser-safe fallback if desktop bridge is unavailable',
        ],
        spokenReply: `Please approve before I open ${app.label}.`,
        actions: [
          {
            kind: 'open_app',
            label: `Launch ${app.label}`,
            target: app.appId,
            payload: { appId: app.appId, ...(urlMatch ? { url: urlMatch[0] } : {}) },
          },
        ],
        requiresConfirmation: true,
        riskReason: `Launching ${app.label} via the app bridge requires your confirmation.`,
      };
    }

    const tabMap: Record<string, { tab: string; label: string }> = {
      workspace: { tab: 'launcher', label: 'Launcher' },
      launcher: { tab: 'launcher', label: 'Launcher' },
      office: { tab: 'office', label: 'Office Suite' },
      'office suite': { tab: 'office', label: 'Office Suite' },
      paint: { tab: 'paint', label: 'Paint Studio' },
      'paint studio': { tab: 'paint', label: 'Paint Studio' },
      canvas: { tab: 'paint', label: 'Paint Studio' },
      builder: { tab: 'builder', label: 'Builder' },
      task: { tab: 'activity', label: 'Activity' },
      tasks: { tab: 'activity', label: 'Activity' },
      terminal: { tab: 'activity', label: 'Activity' },
      activity: { tab: 'activity', label: 'Activity' },
      database: { tab: 'database', label: 'Database' },
    };

    const resolved = tabMap[rawTarget] ?? { tab: 'launcher', label: 'Launcher' };
    return {
      intent: 'open_app',
      confidence: 0.94,
      normalizedCommand,
      plan: [`Switch active view to ${resolved.label}`, 'Confirm readiness aloud'],
      spokenReply: `Opening ${resolved.label} for you, sir.`,
      actions: [
        {
          kind: 'open_tab',
          label: `Switch to ${resolved.label}`,
          target: resolved.tab,
        },
      ],
      requiresConfirmation: false,
    };
  }

  // 5. Web Search / Research intent
  if (WEB_SEARCH_RE.test(normalizedCommand)) {
    const query = extractSearchQuery(normalizedCommand);
    const searchSite = siteMatch?.site ?? getLauncherSiteById('google-search')!;
    const searchUrl =
      searchSite.id === 'google-search'
        ? `https://www.google.com/search?q=${encodeURIComponent(query)}`
        : siteMatch?.url || `https://www.google.com/search?q=${encodeURIComponent(query)}`;

    return {
      intent: 'web_search',
      confidence: 0.93,
      normalizedCommand,
      plan: [
        `Extract search query: "${query}"`,
        `Open ${searchSite.name} in a new browser tab`,
        'Fetch grounded summary into Activity',
      ],
      spokenReply: `Opening ${searchSite.name} for you, sir.`,
      actions: [
        {
          kind: 'web_search',
          label: `Search ${searchSite.name} for "${query}"`,
          target: searchUrl,
          payload: { query, url: searchUrl },
        },
      ],
      requiresConfirmation: false,
      suggestedSite: searchSite,
      launchUrl: searchUrl,
    };
  }

  // 6. Auto-fix / Diagnostics intent
  if (AUTO_FIX_RE.test(normalizedCommand)) {
    const wantsJsonCheck = /\bjson\b/i.test(normalizedCommand);
    if (wantsJsonCheck) {
      return {
        intent: 'auto_fix',
        confidence: 0.9,
        normalizedCommand,
        plan: [
          'Validate JSON files inside ./byte-workspace/',
          'Report any syntax issues in Activity',
          'Require approval before running the sandbox validation script',
        ],
        spokenReply:
          'Ready to run JSON validation across your Byte workspace. Please approve the safe script to begin.',
        actions: [
          {
            kind: 'sandbox',
            label: 'Run safe script: validate_json_files',
            payload: { action: 'run_safe_script', script: 'validate_json_files' },
            destructive: false,
          },
        ],
        requiresConfirmation: true,
        riskReason:
          'Safe sandbox scripts require explicit confirmation before executing inside ./byte-workspace/.',
      };
    }

    return {
      intent: 'auto_fix',
      confidence: 0.86,
      normalizedCommand,
      plan: [
        'Inspect current workspace files and recent logs',
        'Identify probable root causes and draft a clean fix',
        isDestructive
          ? 'Pause at Safety Gate before applying destructive changes'
          : 'Output verified fix steps in Builder and Activity',
      ],
      spokenReply: isDestructive
        ? 'I will inspect the issue first, and pause for your approval before making destructive fixes.'
        : 'On it. I am checking the workspace context and drafting a clean fix for you now.',
      actions: [
        {
          kind: 'auto_fix',
          label: 'Run senior-engineer diagnostic plan',
          destructive: isDestructive,
        },
      ],
      requiresConfirmation: isDestructive,
      riskReason: isDestructive
        ? 'This fix may delete or overwrite existing files. Review carefully before approving.'
        : undefined,
    };
  }

  // 7. Local PC / Sandbox Task intent
  if (PC_TASK_RE.test(normalizedCommand) || isDestructive) {
    if (
      /\b(list|show|open)\b.*\b(files?|output\s+folder)\b|\bworkspace\s+files?\b|\bdesktop\s+output\b/i.test(
        normalizedCommand
      ) &&
      !isDestructive
    ) {
      const folderSite = getLauncherSiteById('desktop-output');
      return {
        intent: 'pc_task',
        confidence: 0.93,
        normalizedCommand,
        plan: [
          'Read entries inside ./byte-workspace/ safely',
          'Display file sizes and counts in Activity',
        ],
        spokenReply: 'Opening Desktop Output Folder for you, sir.',
        actions: [
          {
            kind: 'sandbox',
            label: 'List files in ./byte-workspace/',
            payload: { action: 'list_workspace_files' },
          },
        ],
        requiresConfirmation: false,
        suggestedSite: folderSite,
      };
    }

    if (/\bnode\s+version|check\s+node\b/i.test(normalizedCommand)) {
      return {
        intent: 'pc_task',
        confidence: 0.9,
        normalizedCommand,
        plan: [
          'Request confirmation for safe script: check_node_version',
          'Report the local Node.js version in Activity',
        ],
        spokenReply: 'Please approve checking your local Node version.',
        actions: [
          {
            kind: 'sandbox',
            label: 'Run safe script: check_node_version',
            payload: { action: 'run_safe_script', script: 'check_node_version' },
          },
        ],
        requiresConfirmation: true,
        riskReason: 'Safe scripts require explicit user approval before executing.',
      };
    }

    if (/\bworkspace\s+summary|disk|directory\s+stat\b/i.test(normalizedCommand)) {
      const script = /\bstat\b/i.test(normalizedCommand) ? 'list_dir_stat' : 'workspace_summary';
      return {
        intent: 'pc_task',
        confidence: 0.89,
        normalizedCommand,
        plan: [
          `Request confirmation for safe script: ${script}`,
          'Log sandbox summary metrics in Activity',
        ],
        spokenReply: `Please approve running ${script.replace(/_/g, ' ')} on your workspace.`,
        actions: [
          {
            kind: 'sandbox',
            label: `Run safe script: ${script}`,
            payload: { action: 'run_safe_script', script },
          },
        ],
        requiresConfirmation: true,
        riskReason: 'Safe scripts require explicit user approval before executing.',
      };
    }

    return {
      intent: 'pc_task',
      confidence: isDestructive ? 0.95 : 0.82,
      normalizedCommand,
      plan: isDestructive
        ? [
            'Block immediate execution of destructive PC task',
            'Display impact summary at the Safety Gate',
            'Wait for explicit Approve or Cancel',
          ]
        : ['Prepare sandboxed action plan', 'Preview target paths before modifying disk'],
      spokenReply: isDestructive
        ? 'Whoa — I paused that request at the Safety Gate because it may delete or overwrite files. Please approve or cancel.'
        : 'I have a plan ready for that workspace task. Checking safety rules first.',
      actions: [
        ...(isDestructive
          ? [
              {
                kind: 'safety_check' as const,
                label: 'Confirm destructive local task',
                destructive: true,
              },
            ]
          : []),
        {
          kind: 'ai_build',
          label: 'Plan safe execution steps',
          destructive: isDestructive,
        },
      ],
      requiresConfirmation: isDestructive,
      riskReason: isDestructive
        ? 'This action may delete, overwrite, or modify local files or system state. Review carefully before approving.'
        : undefined,
    };
  }

  // 8. Build / Design / Prototype intent (auto-pairs with smartest launcher site!)
  if (BUILD_APP_RE.test(normalizedCommand)) {
    const recommended = siteMatch;
    return {
      intent: 'build_app',
      confidence: 0.92,
      normalizedCommand,
      plan: [
        recommended
          ? `Open ${recommended.site.name} for your workflow`
          : 'Draft clean, modular UI and error-handled code',
        'Render live preview inside Builder',
        'Sync generated source files and execution steps',
      ],
      spokenReply: recommended
        ? `Opening ${recommended.site.name} for you, sir.`
        : 'Sounds great. I am planning and building that for you now.',
      actions: [
        {
          kind: 'ai_build',
          label: 'Generate modular code and live preview',
        },
      ],
      requiresConfirmation: false,
      suggestedSite: recommended?.site,
      launchUrl: recommended?.url,
    };
  }

  // 9. Chat / Conversational intent
  if (CHAT_GREETING_RE.test(normalizedCommand)) {
    const lower = normalizedCommand.toLowerCase();
    let reply =
      "Hello sir! I'm Byte, your cyberpunk desktop launcher and AI engineer. Tell me what to build, open, design, or search.";
    if (lower.includes('thank')) {
      reply = "You're welcome, sir! Let me know what to open or build next.";
    } else if (lower.includes('how are you')) {
      reply = 'All systems sharp and standing by. What are we launching next?';
    }

    return {
      intent: 'chat',
      confidence: 0.88,
      normalizedCommand,
      plan: ['Reply naturally aloud', 'Keep listening for the next command'],
      spokenReply: reply,
      actions: [
        {
          kind: 'system_info',
          label: 'Speak conversational reply',
        },
      ],
      requiresConfirmation: false,
    };
  }

  // Default fallback: route open-ended instructions to builder + optional smart site
  return {
    intent: 'build_app',
    confidence: 0.72,
    normalizedCommand,
    plan: [
      siteMatch
        ? `Open ${siteMatch.site.name} alongside Byte`
        : 'Analyze request against current workspace files and schema',
      'Draft structured execution steps',
      'Apply safe changes or pause at Safety Gate if risky',
    ],
    spokenReply: siteMatch
      ? `Opening ${siteMatch.site.name} for you, sir.`
      : 'Got it. Thinking through the best way to handle that for you.',
    actions: [
      {
        kind: 'ai_build',
        label: 'Send request to Bytes full-stack engine',
      },
    ],
    requiresConfirmation: false,
    suggestedSite: siteMatch?.site,
    launchUrl: siteMatch?.url,
    offlineMode: isOffline,
  };
}

function escapeHtmlSafe(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toSafeSlug(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'byte-module'
  );
}

/**
 * Generates deterministic local outputs (starter UI preview, TypeScript scaffold,
 * SQL preview, or diagnostic checklist) when Byte runs offline with no internet.
 */
export function buildOfflineExecutionResponse(
  command: string,
  decision: ByteBrainDecision,
  memory?: ByteMemoryState
): OfflineExecutionPayload {
  const isDestructive = decision.requiresConfirmation || DESTRUCTIVE_RE.test(command);
  const safeCommand = escapeHtmlSafe(command);
  const slug = toSafeSlug(command);
  const tableSlug = slug.replace(/-/g, '_').replace(/^(\d)/, 't_$1');
  const companyTag = memory?.activeContext.companyName
    ? ` · ${escapeHtmlSafe(memory.activeContext.companyName)}`
    : '';
  const userGreet = memory?.activeContext.preferredName
    ? ` ${memory.activeContext.preferredName}`
    : ' sir';

  if (decision.intent === 'database') {
    const isDrop = /\b(drop|truncate|delete|remove|wipe)\b/i.test(command);
    const sqlPreview = isDrop
      ? `-- OFFLINE SAFETY PREVIEW\n-- Review carefully before approving.\nDROP TABLE IF EXISTS ${tableSlug};`
      : `-- OFFLINE SCHEMA BLUEPRINT${companyTag ? ` (${memory?.activeContext.companyName})` : ''}\nCREATE TABLE IF NOT EXISTS ${tableSlug} (\n  id uuid PRIMARY KEY,\n  title text NOT NULL,\n  notes text,\n  created_at timestamptz DEFAULT now()\n);\n\nINSERT INTO ${tableSlug} (id, title, notes)\nVALUES ('row_01', '${command.replace(/'/g, "''").slice(0, 60)}', 'Created in offline mode');`;

    return {
      spokenPlan: isDestructive
        ? `Offline Safety Gate active,${userGreet}. Please inspect the SQL preview and approve or cancel.`
        : `Offline mode active. I prepared a local SQL blueprint for ${tableSlug}${companyTag ? ` for ${memory?.activeContext.companyName}` : ''}.`,
      requiresApproval: isDestructive,
      riskLevel: isDestructive ? 'high' : 'low',
      riskReason: isDestructive
        ? 'This database command may drop, truncate, or remove records.'
        : undefined,
      tasks: [
        {
          kind: 'db',
          title: isDestructive ? 'Offline SQL safety preview' : 'Offline SQL schema generated',
          detail: `Prepared deterministic SQL for "${command}" without internet access.`,
          terminalOutput: sqlPreview,
        },
      ],
      sqlPreview,
      dbAction: isDrop ? 'drop_table' : 'upsert_table',
      targetTable: tableSlug,
      tableColumns: isDrop
        ? undefined
        : [
            { name: 'id', type: 'uuid', constraint: 'PRIMARY KEY' },
            { name: 'title', type: 'text', constraint: 'NOT NULL' },
            { name: 'notes', type: 'text', constraint: 'NULL' },
            { name: 'created_at', type: 'timestamptz', constraint: 'DEFAULT now()' },
          ],
      sampleRows: isDrop
        ? undefined
        : [
            JSON.stringify({
              id: 'row_01',
              title: command.slice(0, 48),
              notes: 'Created offline',
              created_at: new Date().toISOString(),
            }),
          ],
    };
  }

  if (decision.intent === 'auto_fix') {
    return {
      spokenPlan:
        'Offline diagnostics complete. I prepared a local checklist to inspect syntax, imports, and saved workspace files.',
      requiresApproval: isDestructive,
      riskLevel: isDestructive ? 'medium' : 'low',
      riskReason: isDestructive ? decision.riskReason : undefined,
      tasks: [
        {
          kind: 'command',
          title: 'Offline diagnostic plan',
          detail: 'Cloud AI is offline, so Byte generated a deterministic local repair checklist.',
          terminalOutput: [
            `[OFFLINE DIAGNOSTIC] Request: ${command}`,
            '1. Check Builder preview for runtime or syntax errors',
            '2. Inspect local files inside ./byte-workspace/',
            '3. Run validate_json_files via the safe local action bridge',
            '4. Re-run with cloud auto-fix once internet connectivity returns',
          ].join('\n'),
        },
      ],
    };
  }

  if (decision.intent === 'system_update' || decision.intent === 'pc_task') {
    return {
      spokenPlan: isDestructive
        ? 'Offline Safety Gate paused this command. Approve or cancel before continuing.'
        : 'Offline mode active. I prepared a local workspace checklist ready to save.',
      requiresApproval: isDestructive,
      riskLevel: isDestructive ? 'high' : 'low',
      riskReason: isDestructive ? decision.riskReason : undefined,
      tasks: [
        {
          kind: isDestructive ? 'safety' : 'plan',
          title: 'Offline workspace task plan',
          detail: `Deterministic local steps for "${command}".`,
          terminalOutput: decision.plan.map((step, idx) => `${idx + 1}. ${step}`).join('\n'),
        },
      ],
    };
  }

  // Default: build_app / prototype offline starter preview + TypeScript scaffold
  const previewHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${safeCommand.slice(0, 60)} — Byte Offline</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    min-height: 100vh;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    background: #07080f;
    color: #eef6ff;
    padding: 40px 24px;
    background-image:
      linear-gradient(to right, rgba(0,240,255,0.06) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(168,85,247,0.05) 1px, transparent 1px);
    background-size: 36px 36px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .card {
    width: 100%;
    max-width: 680px;
    border: 1px solid rgba(0,240,255,0.32);
    background: rgba(11,13,24,0.94);
    padding: 36px;
    clip-path: polygon(16px 0, 100% 0, 100% calc(100% - 16px), calc(100% - 16px) 100%, 0 100%, 0 16px);
    box-shadow: 0 24px 60px rgba(0,0,0,0.65);
  }
  .tag {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11px;
    letter-spacing: 0.18em;
    text-transform: uppercase;
    color: #00f0ff;
    margin-bottom: 14px;
  }
  h1 { font-size: 30px; line-height: 1.2; margin-bottom: 12px; }
  .accent { color: #ff64a8; }
  p { color: #a8b7cc; font-size: 15px; line-height: 1.65; margin-bottom: 24px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; }
  .tile {
    border: 1px solid rgba(255,255,255,0.1);
    background: rgba(255,255,255,0.03);
    padding: 16px;
  }
  .tile h2 { font-size: 13px; color: #00f0ff; margin-bottom: 6px; font-family: ui-monospace, monospace; }
  .tile span { font-size: 12px; color: #94a3b8; line-height: 1.45; display: block; }
  .cta {
    margin-top: 24px;
    display: inline-block;
    padding: 10px 18px;
    border: 1px solid rgba(0,240,255,0.6);
    background: rgba(0,240,255,0.14);
    color: #e6fcff;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
  }
</style>
</head>
<body>
  <main class="card">
    <div class="tag">Byte OS · Local Offline Prototype</div>
    <h1>${safeCommand}</h1>
    <p>Built instantaneously on your device while <span class="accent">offline</span>. Everything runs locally with zero external dependencies and is ready to save to your Desktop folder.</p>
    <section class="grid">
      <div class="tile"><h2>01 // STRUCTURE</h2><span>Clean semantic layout compiled locally.</span></div>
      <div class="tile"><h2>02 // STYLING</h2><span>Responsive cyberpunk dark grid theme.</span></div>
      <div class="tile"><h2>03 // READY</h2><span>Expand with cloud AI once back online.</span></div>
    </section>
    <button class="cta" onclick="this.textContent='Prototype Active ✓'">Verify Interaction</button>
  </main>
</body>
</html>`;

  const tsContent = `// Generated offline by Byte OS local router
export interface OfflinePrototypeSpec {
  id: string;
  prompt: string;
  mode: 'offline-deterministic';
  createdAt: string;
}

export const PROTOTYPE_SPEC: OfflinePrototypeSpec = {
  id: '${slug}',
  prompt: ${JSON.stringify(command)},
  mode: 'offline-deterministic',
  createdAt: '${new Date().toISOString()}',
};
`;

  return {
    spokenPlan: `You're offline right now, sir, so I built a local starter prototype for "${command}" and saved it straight to Builder.`,
    requiresApproval: false,
    riskLevel: 'low',
    tasks: [
      {
        kind: 'file',
        title: 'Offline starter UI generated',
        detail: `Created local HTML preview and src/offline/${slug}.ts without internet.`,
      },
    ],
    previewHtml,
    codeFiles: [
      {
        path: `src/offline/${slug}.ts`,
        language: 'typescript',
        content: tsContent,
      },
    ],
  };
}

