import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  AppWindow,
  ArrowUpRight,
  BatteryCharging,
  Bell,
  BellOff,
  BookOpen,
  Brain,
  Check,
  CheckCircle2,
  Cloud,
  Code2,
  Copy,
  Cpu,
  Database,
  ExternalLink,
  Eye,
  FileCode2,
  FileText,
  Flame,
  FolderGit2,
  FolderOpen,
  FolderPlus,
  Globe,
  HardDrive,
  Layers,
  LayoutGrid,
  Mic,
  MicOff,
  Monitor,
  Paintbrush,
  Palette,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Terminal,
  Trash2,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { ByteAvatar } from './ByteAvatar';
import { ByteErrorBoundary } from './ByteErrorBoundary';
import { ByteOfficeStudio, type OfficeIncomingRequest } from './ByteOfficeStudio';
import { BytePaintStudio, type PaintIncomingRequest } from './BytePaintStudio';
import { ByteMemoryVault } from './ByteMemoryVault';
import type { ByteAgentPhase, UseByteVoiceReturn } from '../hooks/useByteVoice';
import {
  CYBER_LAUNCHER_SITES,
  LAUNCHER_CATEGORIES,
  buildOfflineExecutionResponse,
  routeByteIntent,
  type ByteBrainDecision,
  type ByteIntent,
  type LauncherAccent,
  type LauncherCategory,
  type LauncherSite,
} from '../engine/byteBrain';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import {
  useSystemAwareness,
  type SystemAwarenessEvent,
} from '../hooks/useSystemAwareness';
import {
  appendMemoryMessage,
  appendMemoryTask,
  clearAllByteMemory,
  deleteMemoryFact,
  forgetMatchingFacts,
  loadByteMemory,
  updateActiveContext,
  upsertMemoryFact,
  type ByteMemoryState,
  type MemoryInstruction,
} from '../utils/byteMemory';

type WorkspaceTab = 'launcher' | 'office' | 'paint' | 'builder' | 'activity' | 'database';
type BuilderSubView = 'preview' | 'code';
type TaskKind =
  | 'plan'
  | 'file'
  | 'command'
  | 'db'
  | 'safety'
  | 'done'
  | 'cancelled'
  | 'error';

export interface ByteCodeFile {
  path: string;
  language: string;
  content: string;
}

export interface ByteTaskItem {
  id: string;
  time: string;
  kind: TaskKind;
  title: string;
  detail: string;
  terminalOutput?: string;
  intent?: ByteIntent;
  linkUrl?: string;
  linkLabel?: string;
}

export interface ByteDbColumn {
  name: string;
  type: string;
  constraint?: string;
}

export interface ByteDbTable {
  name: string;
  columns: ByteDbColumn[];
  rows: Array<Record<string, unknown>>;
}

interface ByteServerTask {
  kind: string;
  title: string;
  detail: string;
  terminalOutput?: string;
}

interface ByteExecuteResponse {
  spokenPlan: string;
  requiresApproval: boolean;
  riskLevel: 'low' | 'medium' | 'high';
  riskReason?: string;
  tasks: ByteServerTask[];
  previewHtml?: string;
  codeFiles?: ByteCodeFile[];
  sqlPreview?: string;
  dbAction?: 'none' | 'upsert_table' | 'drop_table';
  targetTable?: string;
  tableColumns?: ByteDbColumn[];
  sampleRows?: string[];
  error?: string;
}

interface LocalExecuteResponse {
  status: 'dry_run' | 'confirmation_required' | 'executed' | 'blocked' | 'error';
  summary: string;
  spokenReply: string;
  logs: string[];
  requiresConfirmation: boolean;
  previewHtml?: string;
  previewPath?: string;
  file?: { path: string; sizeBytes: number; content: string };
}

interface SearchResultState {
  query: string;
  summary: string;
  spokenReply: string;
  sources: Array<{ title: string; url: string }>;
  fallbackUrl: string;
  searchedAt: string;
}

interface AppStatusState {
  appId: string;
  appLabel: string;
  mode: string;
  summary: string;
  fallbackUrl?: string;
  targetTab?: string;
}

interface UpdateCheckState {
  summary: string;
  checkStatus?: 'checked' | 'registry_offline';
  outdated: Array<{ name: string; current: string; wanted: string; latest: string }>;
  totalDeps: number;
  sandboxFileCount: number;
  nodeVersion: string;
  checkedAt?: string;
}

interface DesktopArtifactState {
  id: string;
  folderName: string;
  folderPath: string;
  usedFallback?: boolean;
  filesCreated: string[];
  taskType: string;
  createdAt: string;
}

interface ActiveSessionCard {
  id: string;
  siteId: string;
  name: string;
  domain: string;
  url?: string;
  accent: LauncherAccent;
  openedAt: string;
  reason: string;
}

type PendingBytePlan =
  | {
      source: 'ai';
      command: string;
      reason: string;
      riskLevel: 'low' | 'medium' | 'high';
      response: ByteExecuteResponse;
    }
  | {
      source: 'local';
      command: string;
      reason: string;
      riskLevel: 'low' | 'medium' | 'high';
      action: 'create_project_file' | 'list_workspace_files' | 'open_preview' | 'run_safe_script';
      payload: Record<string, unknown>;
      previewText: string;
    }
  | {
      source: 'app';
      command: string;
      reason: string;
      riskLevel: 'low' | 'medium' | 'high';
      appId: string;
      url?: string;
      previewText: string;
    }
  | {
      source: 'updates';
      command: string;
      reason: string;
      riskLevel: 'low' | 'medium' | 'high';
      previewText: string;
    };

export interface ByteDeveloperWorkspaceProps {
  voice: UseByteVoiceReturn;
  isOnline?: boolean;
  onPhaseChange: (phase: ByteAgentPhase) => void;
  activeCommandRef: React.MutableRefObject<((cmd: string) => void) | null>;
  onReturnStandby?: () => void;
}

const DESTRUCTIVE_COMMAND_RE =
  /\b(rm\s+-rf|rm\s+-r|delete\b.*\b(file|folder|dir|table|row|record|database|db)|drop\b.*\b(table|database|db|collection|schema)|truncate\b.*\b(table|database|db)|overwrite\b.*\b(db|database|data|table)|wipe\b|reset\s+(db|database)|format\s+disk|sudo\b|chmod\s+777|npm\s+install\s+|yarn\s+add\s+|pnpm\s+add\s+|curl\s+.*\|\s*sh)/i;

const INITIAL_PREVIEW_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Byte Live Preview</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    min-height: 100vh;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    background: #07080f;
    color: #eef6ff;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 32px;
    background-image:
      linear-gradient(to right, rgba(0,240,255,0.06) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(168,85,247,0.05) 1px, transparent 1px);
    background-size: 38px 38px;
  }
  .shell {
    max-width: 560px;
    width: 100%;
    border: 1px solid rgba(0, 240, 255, 0.25);
    background: rgba(11, 13, 24, 0.92);
    padding: 32px;
    clip-path: polygon(14px 0, 100% 0, 100% calc(100% - 14px), calc(100% - 14px) 100%, 0 100%, 0 14px);
    box-shadow: 0 24px 60px rgba(2, 4, 12, 0.72);
  }
  .eyebrow {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11px;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    color: #00f0ff;
    margin-bottom: 12px;
  }
  h1 {
    font-size: 28px;
    line-height: 1.2;
    font-weight: 700;
    margin-bottom: 10px;
    letter-spacing: -0.02em;
  }
  .grad {
    background: linear-gradient(90deg, #00f0ff, #a855f7, #ff2a85);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
  }
  p {
    font-size: 14px;
    line-height: 1.6;
    color: #a3b3c9;
    margin-bottom: 22px;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;
  }
  .tile {
    border: 1px solid rgba(255, 255, 255, 0.08);
    background: rgba(255, 255, 255, 0.03);
    padding: 12px;
  }
  .tile strong {
    display: block;
    font-size: 12px;
    color: #eef6ff;
    margin-bottom: 4px;
  }
  .tile span {
    font-size: 11px;
    color: #8294ad;
  }
  @media (max-width: 520px) {
    .grid { grid-template-columns: 1fr; }
  }
</style>
</head>
<body>
  <div class="shell">
    <div class="eyebrow">Byte Builder Sandbox</div>
    <h1>Ready to build with <span class="grad">Byte</span></h1>
    <p>Speak or type any build request in the command deck above. Generated previews render live here, source files sync to Code Files, and schema changes land in Database.</p>
    <div class="grid">
      <div class="tile"><strong>Live UI</strong><span>Sandboxed HTML, CSS &amp; JS</span></div>
      <div class="tile"><strong>Auto-Fix</strong><span>Repairs runtime errors cleanly</span></div>
      <div class="tile"><strong>Safety Gate</strong><span>Confirms risky operations</span></div>
    </div>
  </div>
</body>
</html>`;

const INITIAL_CODE_FILES: ByteCodeFile[] = [
  {
    path: 'src/launcher/ready.ts',
    language: 'typescript',
    content: `export interface LauncherConfig {
  agent: 'Byte';
  mode: 'cyber-launcher';
  safetyGate: 'armed';
  views: readonly ['launcher', 'builder', 'activity', 'database'];
}

export const INITIAL_CONFIG: LauncherConfig = {
  agent: 'Byte',
  mode: 'cyber-launcher',
  safetyGate: 'armed',
  views: ['launcher', 'builder', 'activity', 'database'],
};
`,
  },
];

const INITIAL_DB_TABLES: ByteDbTable[] = [
  {
    name: 'projects',
    columns: [
      { name: 'id', type: 'uuid', constraint: 'PRIMARY KEY' },
      { name: 'name', type: 'text', constraint: 'NOT NULL' },
      { name: 'stack', type: 'text', constraint: 'NOT NULL' },
      { name: 'status', type: 'text', constraint: "DEFAULT 'active'" },
    ],
    rows: [
      { id: 'prj_01', name: 'Byte Cyber Launcher', stack: 'React + Vite + TS', status: 'active' },
      { id: 'prj_02', name: 'Realtime UI Sandbox', stack: 'HTML + CSS + JS', status: 'active' },
    ],
  },
  {
    name: 'sessions',
    columns: [
      { name: 'id', type: 'uuid', constraint: 'PRIMARY KEY' },
      { name: 'project_id', type: 'uuid', constraint: 'REFERENCES projects(id)' },
      { name: 'commands_run', type: 'integer', constraint: 'DEFAULT 0' },
      { name: 'last_active', type: 'timestamptz', constraint: 'NOT NULL' },
    ],
    rows: [
      { id: 'ses_201', project_id: 'prj_01', commands_run: 18, last_active: '2026-12-19 05:10 UTC' },
      { id: 'ses_202', project_id: 'prj_02', commands_run: 6, last_active: '2026-12-19 04:42 UTC' },
    ],
  },
];

const QUICK_PROMPTS = [
  { label: 'Business letter in Word', prompt: 'Byte, write a business letter in Word', risky: false },
  { label: 'Monthly budget in Excel', prompt: 'Byte, make a monthly budget in Excel', risky: false },
  { label: '5-slide AI PowerPoint', prompt: 'Byte, create a 5-slide PowerPoint on AI', risky: false },
  { label: 'Test safety gate', prompt: 'Drop the old sessions table from the database.', risky: true },
] as const;

function injectPreviewErrorListener(html: string): string {
  const snippet = `<script>(function(){if(window.__byteErrHook)return;window.__byteErrHook=true;window.addEventListener('error',function(e){try{parent.postMessage({type:'byte-preview-error',message:(e.message||'Runtime error')+(e.lineno?' (line '+e.lineno+')':'')},'*');}catch(_){}});window.addEventListener('unhandledrejection',function(e){try{parent.postMessage({type:'byte-preview-error',message:'Unhandled rejection: '+(e.reason&&e.reason.message?e.reason.message:String(e.reason))},'*');}catch(_){}});})();</script>`;
  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head[^>]*>/i, (m) => `${m}${snippet}`);
  }
  return `${snippet}${html}`;
}

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function normalizeTaskKind(raw: string): TaskKind {
  switch (raw) {
    case 'plan':
    case 'file':
    case 'command':
    case 'db':
    case 'safety':
    case 'done':
    case 'cancelled':
    case 'error':
      return raw;
    default:
      return 'plan';
  }
}

function safeParseRowJson(rawRows: string[] | undefined): Array<Record<string, unknown>> {
  if (!Array.isArray(rawRows)) return [];
  const parsed: Array<Record<string, unknown>> = [];
  for (const item of rawRows.slice(0, 6)) {
    try {
      const obj = JSON.parse(item);
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        parsed.push(obj as Record<string, unknown>);
      }
    } catch {
      // skip malformed row
    }
  }
  return parsed;
}

function isSafeHttpUrl(raw: string | undefined): raw is string {
  return typeof raw === 'string' && /^https?:\/\//i.test(raw.trim());
}

function renderSiteIcon(id: string, accent: LauncherAccent) {
  const colorClass =
    accent === 'magenta'
      ? 'text-[#ff2a85]'
      : accent === 'violet'
        ? 'text-[#a855f7]'
        : 'text-[#00f0ff]';
  const cls = `w-5 h-5 ${colorClass} shrink-0`;

  switch (id) {
    case 'github':
      return <FolderGit2 className={cls} />;
    case 'stackblitz':
      return <Zap className={cls} />;
    case 'codepen':
      return <Code2 className={cls} />;
    case 'local-dev':
      return <Monitor className={cls} />;
    case 'ai-studio':
      return <Sparkles className={cls} />;
    case 'figma':
      return <Layers className={cls} />;
    case 'canva':
      return <Palette className={cls} />;
    case 'firebase':
      return <Flame className={cls} />;
    case 'supabase':
      return <Cloud className={cls} />;
    case 'google-search':
      return <Search className={cls} />;
    case 'youtube':
      return <Play className={cls} />;
    case 'mdn':
      return <BookOpen className={cls} />;
    case 'desktop-output':
      return <FolderOpen className={cls} />;
    case 'workspace-updates':
      return <RefreshCw className={cls} />;
    default:
      return <Globe className={cls} />;
  }
}

function getAccentCardClass(accent: LauncherAccent): string {
  if (accent === 'magenta') return 'cyber-launch-magenta';
  if (accent === 'violet') return 'cyber-launch-violet';
  return 'cyber-launch-cyan';
}

function getAccentTextClass(accent: LauncherAccent): string {
  if (accent === 'magenta') return 'text-[#ff64a8]';
  if (accent === 'violet') return 'text-[#c084fc]';
  return 'text-[#00f0ff]';
}

function getAccentIconFrame(accent: LauncherAccent): string {
  if (accent === 'magenta') return 'border-[#ff2a85]/35 bg-[#ff2a85]/[0.1]';
  if (accent === 'violet') return 'border-[#a855f7]/35 bg-[#a855f7]/[0.1]';
  return 'border-[#00f0ff]/35 bg-[#00f0ff]/[0.09]';
}

export function ByteDeveloperWorkspace({
  voice,
  isOnline: isOnlineProp,
  onPhaseChange,
  activeCommandRef,
  onReturnStandby,
}: ByteDeveloperWorkspaceProps) {
  const networkStatus = useNetworkStatus();
  const isOnline = isOnlineProp ?? networkStatus.isOnline;
  const isOffline = !isOnline;
  const prevOnlineRef = useRef<boolean>(isOnline);

  const handleSystemAlert = useCallback(
    (event: SystemAwarenessEvent) => {
      const shouldSpeak =
        event.type === 'resource_alert' ||
        event.severity === 'critical' ||
        (event.type === 'battery_event' && event.severity === 'warning');
      if (shouldSpeak && !voice.isMuted) {
        voice.speak(`${event.title}. ${event.message}`);
      }
    },
    [voice]
  );

  const systemAwareness = useSystemAwareness({ onAlert: handleSystemAlert });
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('launcher');
  const [categoryFilter, setCategoryFilter] = useState<'All' | LauncherCategory>('All');
  const [builderView, setBuilderView] = useState<BuilderSubView>('preview');
  const [previewWidth, setPreviewWidth] = useState<'desktop' | 'mobile'>('desktop');
  const [previewKey, setPreviewKey] = useState(0);
  const [lastDecision, setLastDecision] = useState<ByteBrainDecision | null>(null);

  const [previewHtml, setPreviewHtml] = useState<string>(INITIAL_PREVIEW_HTML);
  const [codeFiles, setCodeFiles] = useState<ByteCodeFile[]>(INITIAL_CODE_FILES);
  const [activeFilePath, setActiveFilePath] = useState<string>(INITIAL_CODE_FILES[0].path);

  const [taskLog, setTaskLog] = useState<ByteTaskItem[]>(() => [
    {
      id: 'init_1',
      time: nowTimeLabel(),
      kind: 'plan',
      title: 'Byte launcher ready',
      detail: 'Quick-launch deck online. Safety Gate armed for destructive database and system actions.',
    },
  ]);

  const [activeSessions, setActiveSessions] = useState<ActiveSessionCard[]>([]);
  const [dbTables, setDbTables] = useState<ByteDbTable[]>(INITIAL_DB_TABLES);
  const [selectedTableName, setSelectedTableName] = useState<string>(INITIAL_DB_TABLES[0].name);
  const [sqlPreview, setSqlPreview] = useState<string>(
    'SELECT id, name, stack, status\nFROM projects\nORDER BY name ASC\nLIMIT 25;'
  );

  const [commandInput, setCommandInput] = useState('');
  const [isExecuting, setIsExecuting] = useState(false);
  const [execError, setExecError] = useState<string | null>(null);
  const [pendingApproval, setPendingApproval] = useState<PendingBytePlan | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [searchCard, setSearchCard] = useState<SearchResultState | null>(null);
  const [appStatusCard, setAppStatusCard] = useState<AppStatusState | null>(null);
  const [updatesCard, setUpdatesCard] = useState<UpdateCheckState | null>(null);
  const [desktopArtifact, setDesktopArtifact] = useState<DesktopArtifactState | null>(null);
  const [isSavingDesktop, setIsSavingDesktop] = useState(false);
  const [autoFixNotice, setAutoFixNotice] = useState<string | null>(null);
  const [officeRequest, setOfficeRequest] = useState<OfficeIncomingRequest | null>(null);
  const [paintRequest, setPaintRequest] = useState<PaintIncomingRequest | null>(null);
  const [memory, setMemory] = useState<ByteMemoryState>(() => loadByteMemory());
  const [isMemoryOpen, setIsMemoryOpen] = useState(false);

  const codeFilesRef = useRef(codeFiles);
  const dbTablesRef = useRef(dbTables);
  const taskLogRef = useRef(taskLog);
  const previewHtmlRef = useRef(previewHtml);
  const sqlPreviewRef = useRef(sqlPreview);
  const searchCardRef = useRef(searchCard);
  const memoryRef = useRef(memory);
  const previewIframeRef = useRef<HTMLIFrameElement | null>(null);
  const autoFixAttemptsRef = useRef(0);
  const isAutoFixingRef = useRef(false);

  useEffect(() => {
    memoryRef.current = memory;
  }, [memory]);

  useEffect(() => {
    codeFilesRef.current = codeFiles;
  }, [codeFiles]);
  useEffect(() => {
    dbTablesRef.current = dbTables;
  }, [dbTables]);
  useEffect(() => {
    taskLogRef.current = taskLog;
  }, [taskLog]);
  useEffect(() => {
    previewHtmlRef.current = previewHtml;
  }, [previewHtml]);
  useEffect(() => {
    sqlPreviewRef.current = sqlPreview;
  }, [sqlPreview]);
  useEffect(() => {
    searchCardRef.current = searchCard;
  }, [searchCard]);

  const appendTasks = useCallback((entries: Array<Omit<ByteTaskItem, 'id' | 'time'>>) => {
    const stamp = nowTimeLabel();
    setTaskLog((prev) => [
      ...entries.map((entry, idx) => ({
        ...entry,
        id: `t_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        time: stamp,
      })),
      ...prev,
    ]);
  }, []);

  useEffect(() => {
    if (prevOnlineRef.current === isOnline) return;
    prevOnlineRef.current = isOnline;
    appendTasks([
      {
        kind: isOnline ? 'done' : 'safety',
        title: isOnline ? 'Network restored — Online mode active' : 'Offline mode engaged',
        detail: isOnline
          ? 'Live web search, cloud tools, and online speech recognition are re-enabled.'
          : 'Switched Byte Brain to local deterministic mode. Core UI, local tools, text input, and local voice replies remain ready.',
      },
    ]);
  }, [appendTasks, isOnline]);

  const recordActiveSession = useCallback(
    (site: LauncherSite, url: string | undefined, reason: string) => {
      const safeUrl = isSafeHttpUrl(url) ? url : undefined;
      setActiveSessions((prev) => {
        const next: ActiveSessionCard = {
          id: `sess_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          siteId: site.id,
          name: site.name,
          domain: site.domain,
          url: safeUrl,
          accent: site.accent,
          openedAt: nowTimeLabel(),
          reason,
        };
        const deduped = prev.filter((item) => item.siteId !== site.id);
        return [next, ...deduped].slice(0, 4);
      });
    },
    []
  );

  const openExternalTabSafely = useCallback((url: string) => {
    if (!isSafeHttpUrl(url)) return false;
    try {
      window.open(url, '_blank', 'noopener,noreferrer');
      return true;
    } catch {
      return false;
    }
  }, []);

  const triggerAutoFix = useCallback(
    async (errorLog: string) => {
      const cleanErr = errorLog.trim();
      if (!cleanErr || isAutoFixingRef.current) return;

      if (autoFixAttemptsRef.current >= 2) {
        const msg =
          'I tried fixing this issue twice automatically, and it still needs your input. Check Activity for the error log.';
        setAutoFixNotice(msg);
        setExecError(cleanErr);
        onPhaseChange('confirm');
        voice.speak(msg);
        appendTasks([
          {
            kind: 'error',
            intent: 'auto_fix',
            title: 'Auto-fix stopped after 2 attempts',
            detail: 'Human guidance required before trying again.',
            terminalOutput: cleanErr,
          },
        ]);
        setActiveTab('activity');
        return;
      }

      isAutoFixingRef.current = true;
      autoFixAttemptsRef.current += 1;
      const attempt = autoFixAttemptsRef.current;

      onPhaseChange('thinking');
      setAutoFixNotice(`Auto-fixing detected error (attempt ${attempt}/2)...`);
      voice.speak("Sir, I detected an issue. I'm fixing it automatically.");
      appendTasks([
        {
          kind: 'safety',
          intent: 'auto_fix',
          title: `Auto-fix triggered (attempt ${attempt}/2)`,
          detail: 'Analyzing error log and preparing a minimal patch.',
          terminalOutput: cleanErr,
        },
      ]);

      try {
        const resp = await fetch('/api/agent/autofix', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            errorLog: cleanErr,
            code: previewHtmlRef.current,
            fileName: 'preview.html',
            attempt,
          }),
        });
        const data = (await resp.json()) as {
          diagnosis?: string;
          explanation?: string;
          spokenReply?: string;
          fixedCode?: string;
          error?: string;
        };

        if (!resp.ok || !data.fixedCode) {
          throw new Error(data.error || 'Auto-fix endpoint did not return patched code.');
        }

        onPhaseChange('coding');
        setPreviewHtml(data.fixedCode);
        setPreviewKey((k) => k + 1);
        setAutoFixNotice(
          `Resolved (attempt ${attempt}/2): ${data.explanation || 'Minimal patch applied.'}`
        );
        appendTasks([
          {
            kind: 'done',
            intent: 'auto_fix',
            title: `Auto-fix applied (attempt ${attempt}/2)`,
            detail: `${data.diagnosis || 'Issue diagnosed.'} ${data.explanation || ''}`.trim(),
          },
        ]);
        voice.speak(
          data.spokenReply || 'Fixed! I applied a minimal patch and reloaded your preview.'
        );
        window.setTimeout(() => onPhaseChange('idle'), 900);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Auto-fix failed.';
        setAutoFixNotice(null);
        setExecError(message);
        onPhaseChange('confirm');
        appendTasks([
          {
            kind: 'error',
            intent: 'auto_fix',
            title: 'Auto-fix attempt failed',
            detail: message,
          },
        ]);
        voice.speak('I could not patch that automatically. Please review the error log.');
        setActiveTab('activity');
      } finally {
        isAutoFixingRef.current = false;
      }
    },
    [appendTasks, onPhaseChange, voice]
  );

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== previewIframeRef.current?.contentWindow) return;
      const payload = event.data as { type?: string; message?: string } | null;
      if (payload && payload.type === 'byte-preview-error' && typeof payload.message === 'string') {
        void triggerAutoFix(payload.message);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [triggerAutoFix]);

  const saveToDesktopFolder = useCallback(
    async (opts: {
      folderName?: string;
      prompt: string;
      summary: string;
      taskType: string;
      files: Array<{ name: string; content: string }>;
      announce?: boolean;
    }) => {
      const slug = (opts.folderName || opts.prompt)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40);
      const timeStamp = new Date()
        .toISOString()
        .replace(/[:T]/g, '-')
        .slice(0, 16);
      const finalFolderName = `${slug || 'byte-project'}-${timeStamp}`;

      setIsSavingDesktop(true);
      try {
        const resp = await fetch('/api/agent/create-desktop-folder', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            folderName: finalFolderName,
            prompt: opts.prompt,
            summary: opts.summary,
            taskType: opts.taskType,
            files: opts.files,
          }),
        });
        const data = (await resp.json()) as {
          success?: boolean;
          folderName?: string;
          folderPath?: string;
          usedFallback?: boolean;
          filesCreated?: string[];
          spokenReply?: string;
          error?: string;
        };

        if (!resp.ok || !data.success || !data.folderPath) {
          throw new Error(data.error || 'Could not save project folder.');
        }

        const artifact: DesktopArtifactState = {
          id: `art_${Date.now()}`,
          folderName: data.folderName || finalFolderName,
          folderPath: data.folderPath,
          usedFallback: Boolean(data.usedFallback),
          filesCreated: Array.isArray(data.filesCreated) ? data.filesCreated : [],
          taskType: opts.taskType,
          createdAt: nowTimeLabel(),
        };
        setDesktopArtifact(artifact);

        appendTasks([
          {
            kind: 'file',
            intent: 'pc_task',
            title: `Saved to ${artifact.usedFallback ? 'output folder' : 'Desktop'}: ${artifact.folderName}`,
            detail: `${artifact.filesCreated.length} file(s) saved at ${artifact.folderPath}`,
            terminalOutput: artifact.filesCreated.join('\n'),
          },
        ]);

        if (opts.announce !== false) {
          voice.speak(
            data.spokenReply ||
              "Task complete, sir. I've saved everything to a new folder on your Desktop."
          );
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to save Desktop folder.';
        setExecError(msg);
        appendTasks([
          {
            kind: 'error',
            intent: 'pc_task',
            title: 'Desktop save failed',
            detail: msg,
          },
        ]);
      } finally {
        setIsSavingDesktop(false);
      }
    },
    [appendTasks, voice]
  );

  const handleManualSaveToDesktop = useCallback(() => {
    const files: Array<{ name: string; content: string }> = [
      { name: 'index.html', content: previewHtmlRef.current },
    ];
    for (const file of codeFilesRef.current) {
      files.push({
        name: file.path.replace(/[\\/]+/g, '-'),
        content: file.content,
      });
    }
    if (sqlPreviewRef.current.trim()) {
      files.push({ name: 'schema.sql', content: sqlPreviewRef.current });
    }
    if (searchCardRef.current) {
      const sc = searchCardRef.current;
      files.push({
        name: 'research-notes.md',
        content: [
          `# Research: ${sc.query}`,
          '',
          sc.summary,
          '',
          '## Sources',
          ...sc.sources.map((s) => `- [${s.title}](${s.url})`),
          '',
        ].join('\n'),
      });
    }

    void saveToDesktopFolder({
      folderName: 'byte-workspace-snapshot',
      prompt: 'Manual Save to Desktop Folder',
      summary: 'Saved live HTML preview, generated source files, SQL schema, and latest research notes.',
      taskType: 'manual-export',
      files,
      announce: true,
    });
  }, [saveToDesktopFolder]);

  const runWebSearch = useCallback(
    async (query: string, alreadyAnnounced = false) => {
      setExecError(null);
      setIsExecuting(true);
      onPhaseChange('thinking');
      try {
        const urlMatch = query.match(/https?:\/\/\S+/i);
        const resp = await fetch('/api/agent/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query,
            ...(urlMatch ? { url: urlMatch[0] } : {}),
          }),
        });
        const data = (await resp.json()) as SearchResultState & { error?: string };
        if (!resp.ok) {
          const msg = data.error || 'Live web search failed.';
          setExecError(msg);
          onPhaseChange('confirm');
          if (!alreadyAnnounced) voice.speak(msg);
          appendTasks([
            {
              kind: 'error',
              intent: 'web_search',
              title: 'Web search failed',
              detail: msg,
            },
          ]);
          setActiveTab('activity');
          return;
        }
        setSearchCard(data);
        setActiveTab('activity');
        appendTasks([
          {
            kind: 'done',
            intent: 'web_search',
            title: `Web search: "${data.query}"`,
            detail: data.summary,
            linkUrl: isSafeHttpUrl(data.fallbackUrl) ? data.fallbackUrl : undefined,
            linkLabel: 'Open full search',
          },
        ]);
        await saveToDesktopFolder({
          folderName: `research-${data.query}`,
          prompt: query,
          summary: data.summary,
          taskType: 'web-research',
          files: [
            {
              name: 'research-notes.md',
              content: [
                `# Research: ${data.query}`,
                '',
                data.summary,
                '',
                '## Sources',
                ...data.sources.map((s) => `- [${s.title}](${s.url})`),
                '',
              ].join('\n'),
            },
          ],
          announce: true,
        });
        onPhaseChange('idle');
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Network error during web search.';
        setExecError(msg);
        onPhaseChange('confirm');
        if (!alreadyAnnounced) voice.speak(msg);
      } finally {
        setIsExecuting(false);
      }
    },
    [appendTasks, onPhaseChange, saveToDesktopFolder, voice]
  );

  const runAppBridge = useCallback(
    async (appId: string, url?: string, confirm = false) => {
      setExecError(null);
      if (confirm) setPendingApproval(null);
      setIsExecuting(true);
      onPhaseChange(confirm ? 'coding' : 'thinking');
      try {
        const resp = await fetch('/api/agent/app', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ appId, ...(url ? { url } : {}), confirm }),
        });
        const data = (await resp.json()) as {
          status: string;
          appId?: string;
          appLabel?: string;
          mode?: string;
          fallbackUrl?: string;
          targetTab?: string;
          summary: string;
          spokenReply: string;
          logs?: string[];
          requiresConfirmation?: boolean;
        };
        const logText = Array.isArray(data.logs) ? data.logs.join('\n') : '';
        if (data.spokenReply) voice.speak(data.spokenReply);

        if (data.requiresConfirmation && !confirm) {
          setPendingApproval({
            source: 'app',
            command: `open ${data.appLabel || appId}`,
            reason: data.summary,
            riskLevel: 'medium',
            appId,
            url,
            previewText: logText,
          });
          onPhaseChange('confirm');
          setActiveTab('activity');
          return;
        }

        if (!resp.ok || data.status === 'blocked') {
          setExecError(data.summary);
          onPhaseChange('confirm');
          return;
        }

        setAppStatusCard({
          appId: data.appId || appId,
          appLabel: data.appLabel || appId,
          mode: data.mode || 'browser_fallback',
          summary: data.summary,
          fallbackUrl: data.fallbackUrl,
          targetTab: data.targetTab,
        });

        if (data.mode === 'builtin_panel' && data.targetTab === 'workspace') {
          setActiveTab('builder');
        }

        appendTasks([
          {
            kind: 'done',
            intent: 'open_app',
            title: `App bridge: ${data.appLabel || appId}`,
            detail: data.summary,
            terminalOutput: logText || undefined,
          },
        ]);
        setActiveTab('activity');
        onPhaseChange('idle');
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'App bridge request failed.';
        setExecError(msg);
        onPhaseChange('confirm');
        voice.speak(msg);
      } finally {
        setIsExecuting(false);
      }
    },
    [appendTasks, onPhaseChange, voice]
  );

  const runUpdateCheck = useCallback(
    async (action: 'check' | 'apply' = 'check', confirm = false, silent = false) => {
      setExecError(null);
      if (confirm) setPendingApproval(null);
      setIsExecuting(true);
      onPhaseChange('thinking');
      try {
        const resp = await fetch('/api/agent/updates', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, confirm }),
        });
        const data = (await resp.json()) as UpdateCheckState & {
          status: string;
          spokenReply: string;
          logs?: string[];
          requiresConfirmation?: boolean;
          error?: string;
        };
        const logText = Array.isArray(data.logs) ? data.logs.join('\n') : '';
        if (data.spokenReply && !silent) voice.speak(data.spokenReply);

        if (data.requiresConfirmation && !confirm) {
          setPendingApproval({
            source: 'updates',
            command: 'Preview package upgrades',
            reason: data.summary,
            riskLevel: 'medium',
            previewText: logText,
          });
          onPhaseChange('confirm');
          setActiveTab('activity');
          return;
        }

        if (!resp.ok) {
          const msg = data.error || data.summary || 'Update check failed.';
          setExecError(msg);
          onPhaseChange('confirm');
          return;
        }

        setUpdatesCard({
          summary: data.summary,
          checkStatus: data.checkStatus,
          outdated: Array.isArray(data.outdated) ? data.outdated : [],
          totalDeps: data.totalDeps ?? 0,
          sandboxFileCount: data.sandboxFileCount ?? 0,
          nodeVersion: data.nodeVersion ?? '—',
          checkedAt: data.checkedAt,
        });
        appendTasks([
          {
            kind: 'command',
            intent: 'system_update',
            title: action === 'apply' ? 'Upgrade dry-run preview' : 'Workspace update check',
            detail: data.summary,
            terminalOutput: logText,
          },
        ]);
        setActiveTab('activity');
        onPhaseChange('idle');
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Update check failed.';
        setExecError(msg);
        onPhaseChange('confirm');
        if (!silent) voice.speak(msg);
      } finally {
        setIsExecuting(false);
      }
    },
    [appendTasks, onPhaseChange, voice]
  );

  const executeLocalAction = useCallback(
    async (
      action: 'create_project_file' | 'list_workspace_files' | 'open_preview' | 'run_safe_script',
      payload: Record<string, unknown> = {},
      confirm = false,
      silent = false
    ) => {
      setExecError(null);
      if (confirm) setPendingApproval(null);
      setIsExecuting(true);
      onPhaseChange(confirm ? 'coding' : 'thinking');

      try {
        const resp = await fetch('/api/agent/execute', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, payload, confirm }),
        });

        const data: LocalExecuteResponse = await resp.json();
        const logText = Array.isArray(data.logs) ? data.logs.join('\n') : '';

        if (data.spokenReply && !silent) {
          voice.speak(data.spokenReply);
        }

        if (data.requiresConfirmation && !confirm) {
          setPendingApproval({
            source: 'local',
            command: action,
            reason: data.summary,
            riskLevel: 'medium',
            action,
            payload,
            previewText: logText,
          });
          onPhaseChange('confirm');
          appendTasks([
            {
              kind: 'safety',
              title: `Sandbox dry-run: ${action}`,
              detail: data.summary,
              terminalOutput: logText,
            },
          ]);
          setActiveTab('activity');
          return;
        }

        if (!resp.ok || data.status === 'blocked' || data.status === 'error') {
          setExecError(data.summary || 'Local sandbox action failed.');
          onPhaseChange('confirm');
          appendTasks([
            {
              kind: 'error',
              title: `Sandbox action ${data.status}: ${action}`,
              detail: data.summary,
              terminalOutput: logText,
            },
          ]);
          setActiveTab('activity');
          return;
        }

        if (data.previewHtml) {
          setPreviewHtml(data.previewHtml);
          setPreviewKey((k) => k + 1);
          setActiveTab('builder');
          setBuilderView('preview');
        } else {
          setActiveTab('activity');
        }

        appendTasks([
          {
            kind: action === 'run_safe_script' ? 'command' : 'file',
            title: `Sandbox: ${action}`,
            detail: data.summary,
            terminalOutput: logText,
          },
        ]);
        if (action === 'create_project_file' || action === 'run_safe_script') {
          const outFiles: Array<{ name: string; content: string }> = [
            { name: 'sandbox-log.txt', content: logText || data.summary },
          ];
          if (typeof payload.filePath === 'string' && typeof payload.content === 'string') {
            outFiles.push({
              name: payload.filePath.replace(/[\\/]+/g, '-'),
              content: payload.content,
            });
          }
          await saveToDesktopFolder({
            folderName: `script-${action}`,
            prompt: `Sandbox action: ${action}`,
            summary: data.summary,
            taskType: action === 'run_safe_script' ? 'script' : 'project-file',
            files: outFiles,
            announce: true,
          });
        }
        onPhaseChange('idle');
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to reach /api/agent/execute.';
        setExecError(message);
        onPhaseChange('confirm');
        appendTasks([
          {
            kind: 'error',
            title: `Sandbox error: ${action}`,
            detail: message,
          },
        ]);
        if (!silent) voice.speak(message);
        setActiveTab('activity');
      } finally {
        setIsExecuting(false);
      }
    },
    [appendTasks, onPhaseChange, saveToDesktopFolder, voice]
  );

  const handleLaunchSite = useCallback(
    (site: LauncherSite, customUrl?: string, reason = 'Quick Launch') => {
      voice.speak(`Opening ${site.name} for you, sir.`);
      setExecError(null);

      if (site.kind === 'sandbox_files') {
        recordActiveSession(site, undefined, reason);
        appendTasks([
          {
            kind: 'file',
            intent: 'pc_task',
            title: `Opened ${site.name}`,
            detail: 'Inspecting generated files inside ./byte-workspace/.',
          },
        ]);
        void executeLocalAction('list_workspace_files', {}, false, true);
        return;
      }

      if (site.kind === 'workspace_updates') {
        recordActiveSession(site, undefined, reason);
        appendTasks([
          {
            kind: 'command',
            intent: 'system_update',
            title: `Opened ${site.name}`,
            detail: 'Running read-only workspace dependency check.',
          },
        ]);
        void runUpdateCheck('check', false, true);
        return;
      }

      if (site.kind === 'local_dev') {
        const targetUrl =
          typeof window !== 'undefined' ? window.location.origin : site.url;
        openExternalTabSafely(targetUrl);
        recordActiveSession(site, targetUrl, reason);
        appendTasks([
          {
            kind: 'done',
            intent: 'open_app',
            title: `Opened ${site.name}`,
            detail: `Launched ${targetUrl} in a new tab. You can also open Builder inside Byte.`,
            linkUrl: isSafeHttpUrl(targetUrl) ? targetUrl : undefined,
            linkLabel: 'Open Dev Server',
          },
        ]);
        onPhaseChange('idle');
        return;
      }

      const targetUrl = isSafeHttpUrl(customUrl) ? customUrl : site.url;
      if (isOffline) {
        voice.speak(`${site.name} requires an internet connection. Staying in local offline mode.`);
        appendTasks([
          {
            kind: 'safety',
            intent: 'open_app',
            title: `Offline: ${site.name} paused`,
            detail: `${site.domain} needs internet access. Use Builder, Activity, Database, or Desktop Output Folder offline.`,
          },
        ]);
        onPhaseChange('idle');
        return;
      }
      openExternalTabSafely(targetUrl);
      recordActiveSession(site, targetUrl, reason);
      appendTasks([
        {
          kind: 'done',
          intent: 'open_app',
          title: `Opened ${site.name}`,
          detail: `${reason} · ${site.domain}`,
          linkUrl: targetUrl,
          linkLabel: `Open ${site.name}`,
        },
      ]);
      onPhaseChange('idle');
    },
    [
      appendTasks,
      executeLocalAction,
      isOffline,
      onPhaseChange,
      openExternalTabSafely,
      recordActiveSession,
      runUpdateCheck,
      voice,
    ]
  );

  const applyPlanOutputs = useCallback(
    (data: ByteExecuteResponse, approvedByUser = false) => {
      const generatedTasks: Array<Omit<ByteTaskItem, 'id' | 'time'>> = (data.tasks || []).map(
        (t) => ({
          kind: normalizeTaskKind(t.kind),
          title: t.title,
          detail: t.detail,
          terminalOutput: t.terminalOutput,
        })
      );

      if (approvedByUser) {
        generatedTasks.unshift({
          kind: 'safety',
          title: 'Safety Gate approved by user',
          detail: 'Proceeding with the inspected changes.',
        });
      }

      if (data.previewHtml && data.previewHtml.trim().length > 20) {
        setPreviewHtml(data.previewHtml);
        setPreviewKey((k) => k + 1);
        setActiveTab('builder');
        setBuilderView('preview');
      }

      if (Array.isArray(data.codeFiles) && data.codeFiles.length > 0) {
        setCodeFiles((prev) => {
          const map = new Map(prev.map((f) => [f.path, f]));
          for (const file of data.codeFiles!) {
            if (file.path && typeof file.content === 'string') {
              map.set(file.path, file);
            }
          }
          return Array.from(map.values());
        });
        setActiveFilePath(data.codeFiles[0].path);
        if (!data.previewHtml) {
          setActiveTab('builder');
          setBuilderView('code');
        }
      }

      if (data.sqlPreview && data.sqlPreview.trim()) {
        setSqlPreview(data.sqlPreview.trim());
      }

      if (data.dbAction === 'upsert_table' && data.targetTable) {
        const cleanName = data.targetTable.trim().replace(/[^a-zA-Z0-9_]/g, '_');
        if (cleanName && Array.isArray(data.tableColumns) && data.tableColumns.length > 0) {
          const nextRows = safeParseRowJson(data.sampleRows);
          setDbTables((prev) => {
            const exists = prev.some((t) => t.name === cleanName);
            const nextTable: ByteDbTable = {
              name: cleanName,
              columns: data.tableColumns!,
              rows: nextRows,
            };
            return exists
              ? prev.map((t) => (t.name === cleanName ? nextTable : t))
              : [...prev, nextTable];
          });
          setSelectedTableName(cleanName);
          if (!data.previewHtml && (!data.codeFiles || data.codeFiles.length === 0)) {
            setActiveTab('database');
          }
        }
      } else if (data.dbAction === 'drop_table' && data.targetTable) {
        const target = data.targetTable.trim();
        setDbTables((prev) => {
          const remaining = prev.filter((t) => t.name.toLowerCase() !== target.toLowerCase());
          if (selectedTableName.toLowerCase() === target.toLowerCase()) {
            setSelectedTableName(remaining[0]?.name ?? '');
          }
          return remaining;
        });
        setActiveTab('database');
      }

      generatedTasks.push({
        kind: 'done',
        title: 'Task completed',
        detail: data.spokenPlan || 'All planned updates have been applied.',
      });

      appendTasks(generatedTasks);
    },
    [appendTasks, selectedTableName]
  );

  const executeCommand = useCallback(
    async (rawCommand: string) => {
      const trimmed = rawCommand.trim();
      if (!trimmed || isExecuting) return;

      const decision = routeByteIntent(trimmed, { isOffline, memory: memoryRef.current });
      const command = decision.normalizedCommand || trimmed;
      setLastDecision(decision);
      setExecError(null);
      setPendingApproval(null);

      // Persist user message and task intent in local Memory Vault
      setMemory((prev) => appendMemoryMessage(prev, 'user', command, decision.intent));

      appendTasks([
        {
          kind: decision.requiresConfirmation ? 'safety' : 'plan',
          intent: decision.intent,
          title: `${decision.offlineMode ? '[Offline] ' : ''}${decision.intent.replace('_', ' ')} — "${command}"`,
          detail: decision.plan.map((s, i) => `${i + 1}. ${s}`).join(' · '),
        },
      ]);

      autoFixAttemptsRef.current = 0;
      setAutoFixNotice(null);

      // 0. Persistent Memory commands (Remember / Recall / Forget)
      if (decision.intent === 'memory') {
        const op = decision.actions.find((a) => a.kind === 'memory_op')?.payload as
          | MemoryInstruction
          | undefined;
        let spoken = decision.spokenReply;

        if (op?.kind === 'remember') {
          setMemory((prev) => {
            const withFact = upsertMemoryFact(prev, op.key, op.value, op.category);
            return appendMemoryMessage(
              appendMemoryTask(withFact, {
                command,
                intent: 'memory',
                summary: `Saved ${op.key}: ${op.value}`,
              }),
              'byte',
              spoken,
              'memory'
            );
          });
        } else if (op?.kind === 'forget') {
          const { nextState, removedCount } = forgetMatchingFacts(memoryRef.current, op.query);
          spoken =
            removedCount > 0
              ? `Done, sir. I removed ${removedCount} saved memor${removedCount === 1 ? 'y' : 'ies'} matching ${op.query}.`
              : `I didn't find any saved memories matching ${op.query}, sir.`;
          setMemory(
            appendMemoryMessage(
              appendMemoryTask(nextState, {
                command,
                intent: 'memory',
                summary: spoken,
              }),
              'byte',
              spoken,
              'memory'
            )
          );
        } else {
          if (/\b(show|list|open)\b/i.test(command)) {
            setIsMemoryOpen(true);
          }
          setMemory((prev) => appendMemoryMessage(prev, 'byte', spoken, 'memory'));
        }

        voice.speak(spoken);
        appendTasks([
          {
            kind: 'done',
            intent: 'memory',
            title: 'Memory Vault updated',
            detail: spoken,
          },
        ]);
        onPhaseChange('idle');
        return;
      }

      // 1. Conversational reply
      if (decision.intent === 'chat') {
        voice.speak(decision.spokenReply);
        setMemory((prev) => appendMemoryMessage(prev, 'byte', decision.spokenReply, 'chat'));
        appendTasks([
          {
            kind: 'done',
            intent: 'chat',
            title: 'Byte replied',
            detail: decision.spokenReply,
          },
        ]);
        onPhaseChange('idle');
        return;
      }

      // 1b. Offline Office Suite (Word / Excel / PowerPoint)
      if (
        decision.intent === 'create_word' ||
        decision.intent === 'create_excel' ||
        decision.intent === 'create_ppt'
      ) {
        const tool =
          decision.intent === 'create_excel'
            ? 'excel'
            : decision.intent === 'create_ppt'
              ? 'ppt'
              : 'word';
        const officeAction = decision.actions.find((a) => a.kind === 'open_office');
        const saveFlag = Boolean(officeAction?.payload?.saveToDesktop);

        setActiveTab('office');
        setOfficeRequest({
          id: Date.now() + Math.floor(Math.random() * 1000),
          tool,
          prompt: command,
          saveToDesktop: saveFlag,
        });
        setMemory((prev) => {
          const ctxPatch =
            tool === 'word'
              ? { lastDocument: command }
              : tool === 'excel'
                ? { lastSpreadsheet: command }
                : { lastDeck: command };
          return appendMemoryMessage(
            appendMemoryTask(updateActiveContext(prev, ctxPatch), {
              command,
              intent: decision.intent,
              summary: `Opened ${tool} studio for "${command}".`,
              artifactName: command,
            }),
            'byte',
            decision.spokenReply,
            decision.intent
          );
        });
        voice.speak(decision.spokenReply);
        appendTasks([
          {
            kind: 'file',
            intent: decision.intent,
            title: `Opened ${tool === 'ppt' ? 'PowerPoint' : tool === 'excel' ? 'Excel' : 'Word'} studio`,
            detail: `Generated offline draft for "${command}".`,
          },
        ]);
        onPhaseChange('idle');
        return;
      }

      // 1c. Offline HTML5 Canvas Paint Studio (paint_draw)
      if (decision.intent === 'paint_draw') {
        onPhaseChange('coding');
        setActiveTab('paint');
        setPaintRequest({
          id: Date.now() + Math.floor(Math.random() * 1000),
          prompt: command,
        });
        setMemory((prev) =>
          appendMemoryMessage(
            appendMemoryTask(updateActiveContext(prev, { lastDrawing: command }), {
              command,
              intent: 'paint_draw',
              summary: decision.actions[0]?.label || `Painted "${command}".`,
              artifactName: command,
            }),
            'byte',
            decision.spokenReply,
            'paint_draw'
          )
        );
        voice.speak(decision.spokenReply);
        appendTasks([
          {
            kind: 'file',
            intent: 'paint_draw',
            title: 'Byte Paint Studio active',
            detail: decision.actions[0]?.label || `Drawing "${command}" on canvas.`,
          },
        ]);
        return;
      }

      // 2. Direct site open requested by voice or prompt
      const directSiteAction = decision.actions.find((a) => a.kind === 'open_site');
      if (directSiteAction && decision.suggestedSite) {
        handleLaunchSite(
          decision.suggestedSite,
          decision.launchUrl,
          `Voice/prompt: "${command}"`
        );
        return;
      }

      // 3. Smart auto-launch when Byte detects a matching tool/website (skip external sites offline)
      let announcedSite = false;
      if (
        !isOffline &&
        decision.suggestedSite &&
        !decision.requiresConfirmation &&
        decision.suggestedSite.kind === 'external'
      ) {
        const targetUrl = isSafeHttpUrl(decision.launchUrl)
          ? decision.launchUrl
          : decision.suggestedSite.url;
        openExternalTabSafely(targetUrl);
        recordActiveSession(
          decision.suggestedSite,
          targetUrl,
          `Smart match for "${command}"`
        );
        voice.speak(`Opening ${decision.suggestedSite.name} for you, sir.`);
        announcedSite = true;
      }

      // 4. Web Search & Research (POST /api/agent/search when online, local cue offline)
      if (decision.intent === 'web_search') {
        if (isOffline) {
          voice.speak(decision.spokenReply);
          appendTasks([
            {
              kind: 'safety',
              intent: 'web_search',
              title: 'Search saved locally (offline)',
              detail: decision.spokenReply,
            },
          ]);
          setActiveTab('activity');
          onPhaseChange('idle');
          return;
        }
        const action = decision.actions[0];
        const query =
          typeof action?.payload?.query === 'string' ? action.payload.query : command;
        await runWebSearch(query, announcedSite);
        return;
      }

      // 5. Read-only Workspace Updates check
      if (decision.actions.some((a) => a.kind === 'check_updates')) {
        if (decision.suggestedSite) {
          recordActiveSession(
            decision.suggestedSite,
            undefined,
            `Requested: "${command}"`
          );
        }
        voice.speak(decision.spokenReply);
        await runUpdateCheck('check', false, true);
        return;
      }

      // 6. App Bridge & Built-in Panel Switch
      if (decision.intent === 'open_app') {
        const action = decision.actions[0];
        if (action?.kind === 'open_app' && action.target) {
          const url = typeof action.payload?.url === 'string' ? action.payload.url : undefined;
          await runAppBridge(action.target, url, false);
          return;
        }
        if (action?.kind === 'open_preview') {
          voice.speak(decision.spokenReply);
          setActiveTab('builder');
          setBuilderView('preview');
          await executeLocalAction('open_preview', action.payload ?? { filePath: 'index.html' }, false, true);
          return;
        }
        const target = action?.target;
        if (
          target === 'launcher' ||
          target === 'office' ||
          target === 'paint' ||
          target === 'builder' ||
          target === 'activity' ||
          target === 'database'
        ) {
          setActiveTab(target);
        }
        if (!announcedSite) voice.speak(decision.spokenReply);
        onPhaseChange('idle');
        return;
      }

      // 7. Direct sandbox actions (Desktop Output Folder, JSON check, Node version, etc.)
      const sandboxAction = decision.actions.find((a) => a.kind === 'sandbox');
      if (sandboxAction && sandboxAction.payload?.action) {
        const act = sandboxAction.payload.action as
          | 'create_project_file'
          | 'list_workspace_files'
          | 'open_preview'
          | 'run_safe_script';
        const payload = { ...sandboxAction.payload };
        delete payload.action;
        if (decision.suggestedSite) {
          recordActiveSession(decision.suggestedSite, undefined, `Requested: "${command}"`);
        }
        if (!announcedSite) voice.speak(decision.spokenReply);
        await executeLocalAction(act, payload, false, true);
        return;
      }

      // 8. Full-stack execution: deterministic local mode when offline, cloud /api/byte/execute when online
      setIsExecuting(true);
      onPhaseChange('thinking');

      const handlePlanResponse = async (data: ByteExecuteResponse) => {
        const localRiskTriggered =
          decision.requiresConfirmation || DESTRUCTIVE_COMMAND_RE.test(command);
        const sqlRiskTriggered = Boolean(
          data.dbAction === 'drop_table' ||
            (data.sqlPreview && /\b(drop\s+table|truncate\s+table|delete\s+from)\b/i.test(data.sqlPreview))
        );
        const mustConfirm = Boolean(data.requiresApproval || localRiskTriggered || sqlRiskTriggered);

        if (mustConfirm) {
          const reason =
            data.riskReason?.trim() ||
            decision.riskReason ||
            'This action may delete data, drop database objects, or modify system state. Review carefully before approving.';
          setPendingApproval({
            source: 'ai',
            command,
            reason,
            riskLevel: data.riskLevel || 'high',
            response: data,
          });
          onPhaseChange('confirm');
          appendTasks([
            {
              kind: 'safety',
              intent: decision.intent,
              title: 'Safety Gate paused execution',
              detail: reason,
              terminalOutput: data.sqlPreview || `PENDING APPROVAL: ${command}`,
            },
          ]);
          if (data.sqlPreview) setSqlPreview(data.sqlPreview);
          voice.speak(
            data.spokenPlan ||
              decision.spokenReply ||
              `Hold on. ${reason} Please approve or cancel before I proceed.`
          );
          return;
        }

        onPhaseChange('coding');
        applyPlanOutputs(data, false);
        const generatedFiles: Array<{ name: string; content: string }> = [];
        if (data.previewHtml && data.previewHtml.trim().length > 20) {
          generatedFiles.push({ name: 'index.html', content: data.previewHtml });
        }
        if (Array.isArray(data.codeFiles)) {
          for (const f of data.codeFiles) {
            if (f.path && typeof f.content === 'string') {
              generatedFiles.push({
                name: f.path.replace(/[\\/]+/g, '-'),
                content: f.content,
              });
            }
          }
        }
        if (data.sqlPreview && data.sqlPreview.trim()) {
          generatedFiles.push({ name: 'schema.sql', content: data.sqlPreview.trim() });
        }
        await saveToDesktopFolder({
          folderName: command,
          prompt: command,
          summary: data.spokenPlan || 'Generated by Byte.',
          taskType: decision.intent,
          files: generatedFiles,
          announce: true,
        });
        window.setTimeout(() => onPhaseChange('idle'), 900);
      };

      if (isOffline) {
        try {
          const offlineData = buildOfflineExecutionResponse(command, decision, memoryRef.current);
          setMemory((prev) =>
            appendMemoryMessage(
              appendMemoryTask(prev, {
                command,
                intent: decision.intent,
                summary: offlineData.spokenPlan,
              }),
              'byte',
              offlineData.spokenPlan,
              decision.intent
            )
          );
          await handlePlanResponse(offlineData);
        } finally {
          setIsExecuting(false);
        }
        return;
      }

      try {
        const resp = await fetch('/api/byte/execute', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            command,
            currentFiles: codeFilesRef.current.map((f) => ({
              path: f.path,
              language: f.language,
            })),
            dbSchema: dbTablesRef.current.map((t) => ({
              name: t.name,
              columns: t.columns,
            })),
            history: [
              ...memoryRef.current.facts.slice(0, 4).map((f) => ({
                step: `Memory: ${f.key}`,
                detail: f.value,
              })),
              ...taskLogRef.current.slice(0, 5).map((h) => ({
                step: h.title,
                detail: h.detail,
              })),
            ],
          }),
        });

        let data: ByteExecuteResponse | null = null;
        try {
          data = (await resp.json()) as ByteExecuteResponse;
        } catch {
          data = null;
        }

        // Strict offline fallback: if online LLM returns any error, use local planner + memory seamlessly
        if (!resp.ok || !data) {
          const fallback = buildOfflineExecutionResponse(command, decision, memoryRef.current);
          appendTasks([
            {
              kind: 'safety',
              intent: decision.intent,
              title: 'Switched to local memory planner',
              detail:
                data?.error ||
                'Online AI endpoint was unavailable — completed using offline deterministic planner.',
            },
          ]);
          setMemory((prev) =>
            appendMemoryMessage(
              appendMemoryTask(prev, {
                command,
                intent: decision.intent,
                summary: fallback.spokenPlan,
              }),
              'byte',
              fallback.spokenPlan,
              decision.intent
            )
          );
          await handlePlanResponse(fallback);
          return;
        }

        setMemory((prev) =>
          appendMemoryMessage(
            appendMemoryTask(prev, {
              command,
              intent: decision.intent,
              summary: data!.spokenPlan || 'Completed task.',
            }),
            'byte',
            data!.spokenPlan || decision.spokenReply,
            decision.intent
          )
        );
        await handlePlanResponse(data);
      } catch {
        // Seamless strict offline fallback on any network/timeout exception so Byte never crashes or goes silent
        const offlineData = buildOfflineExecutionResponse(command, decision, memoryRef.current);
        appendTasks([
          {
            kind: 'safety',
            intent: decision.intent,
            title: 'Fallback to local offline brain',
            detail: 'Could not reach the online endpoint — completed locally with memory context.',
          },
        ]);
        setMemory((prev) =>
          appendMemoryMessage(
            appendMemoryTask(prev, {
              command,
              intent: decision.intent,
              summary: offlineData.spokenPlan,
            }),
            'byte',
            offlineData.spokenPlan,
            decision.intent
          )
        );
        await handlePlanResponse(offlineData);
      } finally {
        setIsExecuting(false);
      }
    },
    [
      appendTasks,
      applyPlanOutputs,
      executeLocalAction,
      handleLaunchSite,
      isExecuting,
      isOffline,
      onPhaseChange,
      openExternalTabSafely,
      recordActiveSession,
      runAppBridge,
      runUpdateCheck,
      runWebSearch,
      saveToDesktopFolder,
      voice,
    ]
  );

  useEffect(() => {
    activeCommandRef.current = (cmd: string) => {
      void executeCommand(cmd);
    };
    return () => {
      activeCommandRef.current = null;
    };
  }, [activeCommandRef, executeCommand]);

  const handleApprovePending = useCallback(() => {
    if (!pendingApproval) return;
    const held = pendingApproval;
    setPendingApproval(null);
    if (held.source === 'local') {
      void executeLocalAction(held.action, held.payload, true);
      return;
    }
    if (held.source === 'app') {
      void runAppBridge(held.appId, held.url, true);
      return;
    }
    if (held.source === 'updates') {
      void runUpdateCheck('apply', true);
      return;
    }
    onPhaseChange('coding');
    applyPlanOutputs(held.response, true);
    const approvedFiles: Array<{ name: string; content: string }> = [];
    if (held.response.previewHtml && held.response.previewHtml.trim().length > 20) {
      approvedFiles.push({ name: 'index.html', content: held.response.previewHtml });
    }
    if (Array.isArray(held.response.codeFiles)) {
      for (const f of held.response.codeFiles) {
        if (f.path && typeof f.content === 'string') {
          approvedFiles.push({
            name: f.path.replace(/[\\/]+/g, '-'),
            content: f.content,
          });
        }
      }
    }
    if (held.response.sqlPreview && held.response.sqlPreview.trim()) {
      approvedFiles.push({ name: 'schema.sql', content: held.response.sqlPreview.trim() });
    }
    void saveToDesktopFolder({
      folderName: held.command,
      prompt: held.command,
      summary: held.response.spokenPlan || 'Approved and saved by Byte.',
      taskType: 'approved-task',
      files: approvedFiles,
      announce: true,
    });
    window.setTimeout(() => onPhaseChange('idle'), 900);
  }, [
    applyPlanOutputs,
    executeLocalAction,
    onPhaseChange,
    pendingApproval,
    runAppBridge,
    runUpdateCheck,
    saveToDesktopFolder,
    voice,
  ]);

  const handleCancelPending = useCallback(() => {
    if (!pendingApproval) return;
    const held = pendingApproval;
    setPendingApproval(null);
    onPhaseChange('idle');
    appendTasks([
      {
        kind: 'cancelled',
        title: 'Safety Gate cancelled by user',
        detail: `No changes were made for "${held.command}".`,
      },
    ]);
    voice.speak('Cancelled. No changes were made.');
  }, [appendTasks, onPhaseChange, pendingApproval, voice]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1500);
    } catch {
      // clipboard unavailable
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cmd = commandInput.trim();
    if (!cmd) return;
    setCommandInput('');
    void executeCommand(cmd);
  };

  const activeFile = useMemo(
    () => codeFiles.find((f) => f.path === activeFilePath) ?? codeFiles[0],
    [activeFilePath, codeFiles]
  );

  const activeTable = useMemo(
    () => dbTables.find((t) => t.name === selectedTableName) ?? dbTables[0] ?? null,
    [dbTables, selectedTableName]
  );

  const avatarState = pendingApproval ? 'confirm' : voice.byteState;
  const isAudioLive = voice.isSpeaking || voice.isWakeArmed || (voice.isListening && !voice.wakeWordEnabled);

  const statusMeta = useMemo(() => {
    if (pendingApproval) {
      return {
        label: 'Awaiting approval',
        ringBorder: 'border-amber-400/75',
        ringGlow: 'shadow-[0_0_32px_rgba(245,158,11,0.28)]',
        textTone: 'text-amber-300',
        waveColor: 'bg-amber-400',
      };
    }
    if (voice.isWakeArmed || (voice.isListening && !voice.wakeWordEnabled)) {
      return {
        label: 'Listening for command',
        ringBorder: 'border-[#00f0ff]/85',
        ringGlow: 'shadow-[0_0_36px_rgba(0,240,255,0.34)]',
        textTone: 'text-[#00f0ff]',
        waveColor: 'bg-[#00f0ff]',
      };
    }
    if (voice.isSpeaking) {
      return {
        label: 'Speaking',
        ringBorder: 'border-[#00f0ff]/70',
        ringGlow: 'shadow-[0_0_30px_rgba(0,240,255,0.28)]',
        textTone: 'text-[#67e8f9]',
        waveColor: 'bg-[#00f0ff]',
      };
    }
    if (isExecuting || voice.byteState === 'thinking') {
      return {
        label: 'Planning action',
        ringBorder: 'border-[#a855f7]/80',
        ringGlow: 'shadow-[0_0_34px_rgba(168,85,247,0.3)]',
        textTone: 'text-[#c084fc]',
        waveColor: 'bg-[#a855f7]',
      };
    }
    if (voice.byteState === 'coding') {
      return {
        label: 'Building output',
        ringBorder: 'border-[#ff2a85]/80',
        ringGlow: 'shadow-[0_0_34px_rgba(255,42,133,0.3)]',
        textTone: 'text-[#ff64a8]',
        waveColor: 'bg-[#ff2a85]',
      };
    }
    if (voice.wakeWordEnabled && voice.isListening) {
      return {
        label: "Ready · Say 'Hey Bytes'",
        ringBorder: 'border-[#00f0ff]/45',
        ringGlow: 'shadow-[0_0_24px_rgba(0,240,255,0.18)]',
        textTone: 'text-[#9eeff7]',
        waveColor: 'bg-[#00f0ff]/70',
      };
    }
    return {
      label: 'Ready · Desktop Launcher',
      ringBorder: 'border-[#00f0ff]/35',
      ringGlow: 'shadow-[0_0_20px_rgba(0,240,255,0.14)]',
      textTone: 'text-slate-300',
      waveColor: 'bg-[#00f0ff]/45',
    };
  }, [isExecuting, pendingApproval, voice.byteState, voice.isListening, voice.isSpeaking, voice.isWakeArmed, voice.wakeWordEnabled]);

  const transcriptDisplay = voice.isWakeArmed
    ? { prefix: 'Awake', text: voice.interimTranscript || 'Yes, sir — listening for your command.', tone: 'text-[#e0fcff]' }
    : voice.interimTranscript
      ? { prefix: 'Live', text: voice.interimTranscript, tone: 'text-[#d9fcff]' }
      : voice.lastSpokenText
        ? { prefix: 'Byte', text: voice.lastSpokenText, tone: 'text-slate-200' }
        : voice.lastTranscript
          ? { prefix: 'You', text: voice.lastTranscript, tone: 'text-slate-300' }
          : {
              prefix: 'Prompt',
              text: isOffline || voice.isSttOfflineUnavailable
                ? 'Offline mode active — type commands instantaneously below. Local voice replies still work without internet.'
                : voice.isSttSupported
                  ? 'Tell Byte to open GitHub, design in Figma, search docs, or build a webpage.'
                  : 'Type a command below to launch tools or build live previews.',
              tone: isOffline ? 'text-amber-200/90' : 'text-slate-400',
            };

  const visibleCategories = useMemo(
    () =>
      categoryFilter === 'All'
        ? LAUNCHER_CATEGORIES
        : LAUNCHER_CATEGORIES.filter((cat) => cat === categoryFilter),
    [categoryFilter]
  );

  const renderTaskIcon = (kind: TaskKind) => {
    switch (kind) {
      case 'file':
        return <FileCode2 className="w-4 h-4 text-[#00f0ff] shrink-0 mt-0.5" />;
      case 'command':
        return <Terminal className="w-4 h-4 text-[#a855f7] shrink-0 mt-0.5" />;
      case 'db':
        return <Database className="w-4 h-4 text-[#38bdf8] shrink-0 mt-0.5" />;
      case 'safety':
        return <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />;
      case 'done':
        return <CheckCircle2 className="w-4 h-4 text-[#00f0ff] shrink-0 mt-0.5" />;
      case 'cancelled':
        return <X className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />;
      case 'error':
        return <AlertTriangle className="w-4 h-4 text-[#ff2a85] shrink-0 mt-0.5" />;
      default:
        return <Sparkles className="w-4 h-4 text-[#a855f7] shrink-0 mt-0.5" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. HERO CYBER COMMAND DECK: Living ByteAvatar + Neon Status Ring + Waveform + Prompt Bar */}
      <section className="cyber-panel cyber-chamfer cyber-corners p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row items-center lg:items-stretch gap-6">
          {/* Avatar Centerpiece with Neon Status Ring */}
          <div className="flex flex-col items-center justify-center shrink-0 lg:w-[220px] gap-3">
            <div
              className={`relative w-[176px] h-[148px] sm:w-[196px] sm:h-[158px] rounded-full border-2 flex items-center justify-center bg-[#070914] transition-all duration-300 ${statusMeta.ringBorder} ${statusMeta.ringGlow}`}
            >
              <div
                aria-hidden="true"
                className="absolute -inset-2 rounded-full border border-dashed border-[#00f0ff]/28 cyber-ring-spin pointer-events-none"
              />
              <div
                aria-hidden="true"
                className="absolute inset-2 rounded-full bg-gradient-to-b from-[#00f0ff]/[0.08] via-transparent to-[#ff2a85]/[0.08] pointer-events-none"
              />
              <ByteAvatar
                state={avatarState}
                showPedestal={false}
                className="relative z-10 w-[166px] sm:w-[180px] h-auto"
              />
            </div>

            {/* Compact Live Voice Waveform */}
            <div
              aria-label="Voice activity waveform"
              className="flex items-center justify-center gap-1 h-5"
            >
              {[0.55, 0.9, 0.65, 1, 0.72, 0.95, 0.5, 0.85, 0.6].map((h, idx) => (
                <span
                  key={idx}
                  style={{
                    height: `${Math.round(h * 18)}px`,
                    animationDelay: `${idx * 0.08}s`,
                  }}
                  className={`w-[3px] rounded-full transition-colors duration-200 ${statusMeta.waveColor} ${
                    isAudioLive || isExecuting ? 'cyber-wave-bar' : 'opacity-45 scale-y-[0.38]'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Right: Status Header + Transcript + Command Bar + Voice Controls */}
          <div className="flex-1 w-full min-w-0 flex flex-col justify-between gap-4">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <h1 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-[#eef6ff]">
                    Command Deck
                  </h1>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className={`font-mono text-xs ${statusMeta.textTone}`}>
                    {statusMeta.label}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setIsMemoryOpen(true)}
                    className="cyber-chamfer-sm inline-flex items-center gap-1.5 px-2.5 py-1 border border-[#a855f7]/45 bg-[#a855f7]/[0.12] hover:bg-[#a855f7]/[0.22] text-[#ebd9ff] font-mono text-[10px] font-semibold tracking-wider uppercase whitespace-nowrap cursor-pointer"
                    title="Open persistent Memory Vault"
                  >
                    <Brain className="w-3 h-3 text-[#c084fc] shrink-0" />
                    <span>Memory ({memory.facts.length})</span>
                  </button>

                  <button
                    type="button"
                    onClick={systemAwareness.toggleMuteAlerts}
                    className={`cyber-chamfer-sm inline-flex items-center gap-1.5 px-2 py-1 border font-mono text-[10px] font-semibold tracking-wider uppercase whitespace-nowrap cursor-pointer transition-colors ${
                      systemAwareness.muteAlerts
                        ? 'border-white/15 bg-white/[0.04] text-slate-400 hover:text-slate-200'
                        : 'border-[#00f0ff]/35 bg-[#00f0ff]/[0.07] text-[#aef6ff] hover:bg-[#00f0ff]/[0.14]'
                    }`}
                    title={
                      systemAwareness.muteAlerts
                        ? 'System alerts muted (click to unmute)'
                        : 'Live system alerts active (click to mute)'
                    }
                    aria-label={
                      systemAwareness.muteAlerts ? 'Unmute system alerts' : 'Mute system alerts'
                    }
                  >
                    {systemAwareness.muteAlerts ? (
                      <BellOff className="w-3 h-3 shrink-0" />
                    ) : (
                      <Bell className="w-3 h-3 text-[#00f0ff] shrink-0" />
                    )}
                    <span className="hidden sm:inline">
                      {systemAwareness.muteAlerts ? 'Muted' : 'Alerts'}
                    </span>
                  </button>

                  <span
                    role="status"
                    aria-live="polite"
                    className={`cyber-chamfer-sm inline-flex items-center gap-1.5 px-2.5 py-1 border font-mono text-[10px] font-semibold tracking-[0.16em] uppercase whitespace-nowrap ${
                      isOnline
                        ? 'border-[#00f0ff]/45 bg-[#00f0ff]/[0.08] text-[#7cf7ff] shadow-[0_0_16px_rgba(0,240,255,0.16)]'
                        : 'border-[#ff2a85]/60 bg-[#ff2a85]/[0.14] text-[#ff9ac6] shadow-[0_0_16px_rgba(255,42,133,0.22)]'
                    }`}
                  >
                    {isOnline ? (
                      <Wifi className="w-3 h-3 text-[#00f0ff] shrink-0" />
                    ) : (
                      <WifiOff className="w-3 h-3 text-[#ff64a8] shrink-0 animate-pulse" />
                    )}
                    <span>{isOnline ? 'ONLINE' : 'OFFLINE'}</span>
                  </span>

                  {onReturnStandby && (
                    <button
                      type="button"
                      onClick={onReturnStandby}
                      className="font-mono text-xs text-slate-400 hover:text-[#00f0ff] transition-colors cursor-pointer px-2 py-1 whitespace-nowrap"
                      title="Put Byte back to sleep"
                    >
                      Sleep Mode
                    </button>
                  )}
                </div>
              </div>

              {/* Clean Live Transcript Readout */}
              <div className="border-t border-b border-white/[0.08] py-2.5 flex items-baseline gap-2.5 min-h-[42px]">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#00f0ff] shrink-0">
                  {transcriptDisplay.prefix}
                </span>
                <p className={`text-sm leading-relaxed line-clamp-2 ${transcriptDisplay.tone}`}>
                  {transcriptDisplay.text}
                </p>
              </div>
            </div>

            {/* Quick Prompt Input Bar */}
            <form onSubmit={handleFormSubmit} className="flex items-center gap-2.5">
              <input
                type="text"
                value={commandInput}
                onChange={(e) => setCommandInput(e.target.value)}
                placeholder="Tell Byte what to build, open, or search..."
                disabled={isExecuting}
                aria-label="Tell Byte what to build, open, or search"
                className="cyber-chamfer-sm flex-1 min-w-0 min-h-[46px] bg-[#07080f] border border-[#00f0ff]/28 focus:border-[#00f0ff]/80 focus:outline-none px-4 text-sm text-[#eef6ff] placeholder:text-slate-500 disabled:opacity-60 transition-colors"
              />
              <button
                type="submit"
                disabled={isExecuting || !commandInput.trim()}
                aria-label="Send command"
                className="cyber-chamfer-sm min-h-[46px] px-4 sm:px-5 inline-flex items-center justify-center gap-2 bg-gradient-to-r from-[#00f0ff]/25 via-[#a855f7]/35 to-[#ff2a85]/30 hover:from-[#00f0ff]/40 hover:via-[#a855f7]/45 hover:to-[#ff2a85]/45 border border-[#00f0ff]/55 text-[#eef6ff] text-xs font-semibold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
              >
                <Send className="w-4 h-4 text-[#00f0ff]" />
                <span className="hidden sm:inline">Run</span>
              </button>
            </form>

            {/* Voice Controls + Quick Starter Prompts */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={voice.toggleListening}
                  disabled={!voice.isSttSupported}
                  className={`cyber-chamfer-sm inline-flex items-center gap-1.5 min-h-[40px] px-3.5 border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                    voice.isWakeArmed || (voice.isListening && !voice.wakeWordEnabled)
                      ? 'border-[#ff2a85]/70 bg-[#ff2a85]/18 text-[#ffe4f0]'
                      : 'border-[#00f0ff]/30 bg-[#00f0ff]/[0.08] text-[#d9fcff] hover:border-[#00f0ff]/65'
                  }`}
                >
                  {voice.isWakeArmed || (voice.isListening && !voice.wakeWordEnabled) ? (
                    <MicOff className="w-3.5 h-3.5 text-[#ff64a8]" />
                  ) : (
                    <Mic className="w-3.5 h-3.5 text-[#00f0ff]" />
                  )}
                  <span>
                    {voice.isWakeArmed || (voice.isListening && !voice.wakeWordEnabled)
                      ? 'Stop Mic'
                      : 'Talk'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={voice.toggleWakeWord}
                  disabled={!voice.isSttSupported}
                  className={`cyber-chamfer-sm inline-flex items-center gap-1.5 min-h-[40px] px-3.5 border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                    voice.wakeWordEnabled
                      ? 'border-[#a855f7]/55 bg-[#a855f7]/[0.14] text-[#eedbff]'
                      : 'border-white/12 bg-white/[0.03] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span>
                    Wake Word: {voice.wakeWordEnabled ? 'On' : 'Off'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={voice.toggleMute}
                  className={`cyber-chamfer-sm inline-flex items-center gap-1.5 min-h-[40px] px-3.5 border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    voice.isMuted
                      ? 'border-white/12 bg-white/[0.03] text-slate-400 hover:text-slate-200'
                      : 'border-white/16 bg-white/[0.05] text-slate-200 hover:border-[#00f0ff]/45'
                  }`}
                >
                  {voice.isMuted ? (
                    <VolumeX className="w-3.5 h-3.5" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-[#00f0ff]" />
                  )}
                  <span>{voice.isMuted ? 'Muted' : 'Voice On'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleManualSaveToDesktop}
                  disabled={isSavingDesktop}
                  className="cyber-chamfer-sm inline-flex items-center gap-1.5 min-h-[40px] px-3.5 border border-[#ff2a85]/45 bg-[#ff2a85]/[0.1] hover:bg-[#ff2a85]/[0.2] hover:border-[#ff2a85]/80 text-[#ffe4f0] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-wait"
                  title="Save current preview, code, SQL, and research to a new Desktop folder"
                >
                  <FolderPlus className="w-3.5 h-3.5 text-[#ff64a8]" />
                  <span>{isSavingDesktop ? 'Saving...' : 'Save to Desktop Folder'}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {QUICK_PROMPTS.map((starter) => (
                  <button
                    key={starter.label}
                    type="button"
                    disabled={isExecuting}
                    onClick={() => void executeCommand(starter.prompt)}
                    className={`px-2.5 py-1.5 text-[11px] font-medium border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45 ${
                      starter.risky
                        ? 'border-amber-400/35 bg-amber-500/10 text-amber-200 hover:border-amber-300/70'
                        : 'border-white/12 bg-white/[0.03] text-slate-300 hover:border-[#00f0ff]/45 hover:text-[#d9fcff]'
                    }`}
                  >
                    {starter.label}
                  </button>
                ))}
              </div>
            </div>

            {lastDecision && (
              <div className="border border-white/10 bg-[#070914]/90 p-3 space-y-2.5 cyber-chamfer-sm">
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
                  <span className="truncate">
                    Reasoning · <span className="text-[#c084fc]">{lastDecision.intent.replace('_', ' ')}</span>
                    {lastDecision.suggestedSite ? (
                      <>
                        {' · '}
                        <span className="text-[#00f0ff]">{lastDecision.suggestedSite.name}</span>
                      </>
                    ) : null}
                  </span>
                  <span className="tabular-nums whitespace-nowrap text-slate-500">
                    {lastDecision.plan.length} step{lastDecision.plan.length === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2 text-[11px]">
                  <div className="border border-[#00f0ff]/20 bg-[#00f0ff]/[0.04] p-2">
                    <span className="font-mono text-[9px] uppercase tracking-wider text-[#00f0ff] block mb-0.5">
                      1 · Understand
                    </span>
                    <p className="text-slate-300 leading-snug line-clamp-2">
                      {lastDecision.reasoning.understand}
                    </p>
                  </div>
                  <div className="border border-[#a855f7]/25 bg-[#a855f7]/[0.05] p-2">
                    <span className="font-mono text-[9px] uppercase tracking-wider text-[#c084fc] block mb-0.5">
                      2 · Plan
                    </span>
                    <p className="text-slate-300 leading-snug line-clamp-2">
                      {lastDecision.reasoning.plan}
                    </p>
                  </div>
                  <div className="border border-[#ff2a85]/25 bg-[#ff2a85]/[0.05] p-2">
                    <span className="font-mono text-[9px] uppercase tracking-wider text-[#ff64a8] block mb-0.5">
                      3 · Act
                    </span>
                    <p className="text-slate-300 leading-snug line-clamp-2">
                      {lastDecision.reasoning.act}
                    </p>
                  </div>
                  <div className="border border-white/12 bg-white/[0.03] p-2">
                    <span className="font-mono text-[9px] uppercase tracking-wider text-slate-200 block mb-0.5">
                      4 · Verify &amp; Speak
                    </span>
                    <p className="text-slate-300 leading-snug line-clamp-2">
                      {lastDecision.reasoning.verifyAndSpeak}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Safety Gate Approval Alert */}
        {pendingApproval && (
          <div
            role="alertdialog"
            aria-label="Safety Gate approval required"
            className="mt-5 border border-amber-400/55 bg-[#1a1308]/95 p-4 space-y-3 cyber-chamfer-sm"
          >
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-amber-200">
                  Safety Gate · Permission Required
                </h2>
                <p className="text-xs text-amber-100/90 mt-1 leading-relaxed">
                  {pendingApproval.reason}
                </p>
              </div>
            </div>

            {((pendingApproval.source === 'ai' && pendingApproval.response.sqlPreview) ||
              ((pendingApproval.source === 'local' ||
                pendingApproval.source === 'app' ||
                pendingApproval.source === 'updates') &&
                pendingApproval.previewText)) && (
              <pre className="bg-black/50 border border-amber-400/25 p-2.5 text-[11px] font-mono text-amber-200 overflow-x-auto whitespace-pre-wrap">
                {pendingApproval.source === 'ai'
                  ? pendingApproval.response.sqlPreview
                  : pendingApproval.previewText}
              </pre>
            )}

            <div className="flex items-center gap-2.5 max-w-sm">
              <button
                type="button"
                onClick={handleApprovePending}
                className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-xs transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Approve &amp; Run</span>
              </button>
              <button
                type="button"
                onClick={handleCancelPending}
                className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 bg-white/10 hover:bg-white/15 border border-white/15 text-slate-100 font-medium text-xs transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>Cancel</span>
              </button>
            </div>
          </div>
        )}

        {/* Dismissible Error Banner */}
        {(voice.error || execError) && (
          <div className="mt-4 flex items-start justify-between gap-3 border border-[#ff2a85]/45 bg-[#ff2a85]/10 px-4 py-2.5 text-xs text-[#ffd7e7]">
            <p className="leading-relaxed">{execError || voice.error}</p>
            <button
              type="button"
              onClick={() => {
                setExecError(null);
                voice.clearError();
                if (!pendingApproval) onPhaseChange('idle');
              }}
              aria-label="Dismiss error"
              className="text-[#ff8cc0] hover:text-white cursor-pointer shrink-0 p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </section>

      {/* 2. SLEEK WORKSPACE VIEW SWITCHER */}
      <nav
        aria-label="Workspace views"
        className="flex items-center justify-between gap-4 border-b border-white/10 pb-px overflow-x-auto no-scrollbar"
      >
        <div className="flex items-center gap-5 sm:gap-7">
          {(
            [
              { id: 'launcher', label: 'Launcher', icon: LayoutGrid, activeClass: 'border-[#00f0ff] text-[#eef6ff]' },
              { id: 'office', label: 'Office', icon: FileText, activeClass: 'border-[#a855f7] text-[#eef6ff]' },
              { id: 'paint', label: 'Paint', icon: Paintbrush, activeClass: 'border-[#ff2a85] text-[#eef6ff]' },
              { id: 'builder', label: 'Builder', icon: Code2, activeClass: 'border-[#00f0ff] text-[#eef6ff]' },
              { id: 'activity', label: `Activity (${taskLog.length})`, icon: Activity, activeClass: 'border-[#a855f7] text-[#eef6ff]' },
              { id: 'database', label: `Database (${dbTables.length})`, icon: Database, activeClass: 'border-[#00f0ff] text-[#eef6ff]' },
            ] as const
          ).map(({ id, label, icon: Icon, activeClass }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-2 pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === id
                  ? activeClass
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </nav>

      {/* 3. ACTIVE VIEW CONTENT */}
      {activeTab === 'launcher' && (
        <div className="space-y-7">
          {/* Glowing Cyberpunk Desktop Artifact Card */}
          {desktopArtifact && (
            <section
              aria-label="Latest Desktop artifact folder"
              className="cyber-panel cyber-chamfer cyber-corners p-4 sm:p-5 border-[#ff2a85]/45 shadow-[0_0_32px_rgba(255,42,133,0.16)] space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 border border-[#ff2a85]/45 bg-[#ff2a85]/[0.12] flex items-center justify-center shrink-0">
                    <FolderOpen className="w-5 h-5 text-[#ff64a8]" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-display font-semibold text-[#eef6ff]">
                        Desktop Artifact
                      </h2>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="font-mono text-[11px] text-[#00f0ff] tabular-nums">
                        {desktopArtifact.createdAt}
                      </span>
                      {desktopArtifact.usedFallback && (
                        <>
                          <span className="text-slate-600" aria-hidden="true">·</span>
                          <span className="font-mono text-[11px] text-amber-300">
                            Fallback output folder
                          </span>
                        </>
                      )}
                    </div>
                    <p className="font-mono text-xs text-slate-200 mt-1 break-all select-all">
                      {desktopArtifact.folderPath}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopy('artifact-path', desktopArtifact.folderPath)}
                    className="cyber-chamfer-sm inline-flex items-center gap-1.5 px-3 py-2 border border-[#00f0ff]/45 bg-[#00f0ff]/12 hover:bg-[#00f0ff]/22 text-xs font-medium text-[#e4fdff] transition-colors cursor-pointer"
                  >
                    {copiedId === 'artifact-path' ? (
                      <Check className="w-3.5 h-3.5 text-[#00f0ff]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-[#00f0ff]" />
                    )}
                    <span>{copiedId === 'artifact-path' ? 'Copied Path' : 'Copy Path'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDesktopArtifact(null)}
                    aria-label="Dismiss Desktop artifact card"
                    className="p-2 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="pt-2 border-t border-white/[0.08] flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400 mr-1">
                  Saved ({desktopArtifact.filesCreated.length}):
                </span>
                {desktopArtifact.filesCreated.map((fileName) => (
                  <span
                    key={fileName}
                    className="font-mono text-[11px] text-[#aef6ff] border border-[#00f0ff]/25 bg-[#00f0ff]/[0.06] px-2 py-0.5"
                  >
                    {fileName}
                  </span>
                ))}
              </div>
            </section>
          )}

          {/* Active Sessions Strip (logged automatically when Byte opens tools/sites) */}
          {activeSessions.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-display font-semibold text-[#eef6ff] tracking-tight">
                  Active Sessions
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveSessions([])}
                  className="font-mono text-[11px] text-slate-400 hover:text-[#ff64a8] transition-colors cursor-pointer"
                >
                  Clear sessions
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {activeSessions.map((session) => (
                  <div
                    key={session.id}
                    className={`cyber-launch-card cyber-chamfer-sm p-3.5 flex flex-col gap-2.5 ${getAccentCardClass(
                      session.accent
                    )}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#eef6ff] truncate">
                          {session.name}
                        </p>
                        <p className="font-mono text-[11px] text-slate-400 truncate mt-0.5 tabular-nums">
                          {session.domain} · {session.openedAt}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveSessions((prev) => prev.filter((item) => item.id !== session.id))
                        }
                        aria-label={`Dismiss ${session.name} session`}
                        className="text-slate-500 hover:text-slate-200 cursor-pointer shrink-0 p-0.5"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-xs text-slate-300 line-clamp-1">{session.reason}</p>
                    {session.url && (
                      <a
                        href={session.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex items-center gap-1 text-xs font-medium mt-auto ${getAccentTextClass(
                          session.accent
                        )} hover:underline`}
                      >
                        <span>Open tab</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Category Filter Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-display font-semibold text-[#eef6ff]">
                Quick-Launch Deck
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Click any card or ask Byte by voice to launch the best tool automatically.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(['All', ...LAUNCHER_CATEGORIES] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    categoryFilter === cat
                      ? 'border-[#00f0ff]/65 bg-[#00f0ff]/16 text-[#e4fdff]'
                      : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200 hover:border-white/25'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Categorized Cyberpunk Glassmorphic Quick-Launch Grid */}
          <div className="space-y-6">
            {visibleCategories.map((category) => {
              const items = CYBER_LAUNCHER_SITES.filter((s) => s.category === category);
              return (
                <section key={category} className="space-y-3">
                  <div className="flex items-center gap-3">
                    <h3 className="font-mono text-xs uppercase tracking-[0.16em] text-slate-300 whitespace-nowrap">
                      {category}
                    </h3>
                    <div
                      aria-hidden="true"
                      className="flex-1 h-px bg-gradient-to-r from-[#00f0ff]/28 via-white/10 to-transparent"
                    />
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {items.length}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {items.map((site) => (
                      <button
                        key={site.id}
                        type="button"
                        onClick={() => handleLaunchSite(site)}
                        className={`cyber-launch-card cyber-chamfer-sm group text-left p-4 flex flex-col justify-between gap-4 min-h-[138px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] ${getAccentCardClass(
                          site.accent
                        )}`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div
                            className={`w-10 h-10 flex items-center justify-center border shrink-0 ${getAccentIconFrame(
                              site.accent
                            )}`}
                          >
                            {renderSiteIcon(site.id, site.accent)}
                          </div>
                          <ArrowUpRight
                            className={`w-4 h-4 text-slate-500 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0 ${
                              site.accent === 'magenta'
                                ? 'group-hover:text-[#ff2a85]'
                                : site.accent === 'violet'
                                  ? 'group-hover:text-[#a855f7]'
                                  : 'group-hover:text-[#00f0ff]'
                            }`}
                          />
                        </div>

                        <div className="space-y-1 min-w-0">
                          <h4 className="text-sm font-display font-semibold text-[#eef6ff] truncate">
                            {site.name}
                          </h4>
                          <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">
                            {site.description}
                          </p>
                          <p
                            className={`font-mono text-[11px] pt-1 truncate ${getAccentTextClass(
                              site.accent
                            )} opacity-85`}
                          >
                            {site.domain}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}

      {/* OFFICE SUITE VIEW (Word Writer / Excel Builder / PowerPoint Creator) */}
      {activeTab === 'office' && (
        <ByteOfficeStudio
          incomingRequest={officeRequest}
          onSaveToDesktop={(opts) => saveToDesktopFolder(opts)}
          onSpeak={(text) => voice.speak(text)}
          onLog={(title, detail) =>
            appendTasks([{ kind: 'file', intent: 'pc_task', title, detail }])
          }
          isSavingDesktop={isSavingDesktop}
        />
      )}

      {/* PAINT STUDIO VIEW (Offline HTML5 Canvas + Procedural AI Drawing) */}
      {activeTab === 'paint' && (
        <BytePaintStudio
          incomingRequest={paintRequest}
          onPhaseChange={onPhaseChange}
          onSpeak={(text) => voice.speak(text)}
          onLog={(title, detail) =>
            appendTasks([{ kind: 'file', intent: 'paint_draw', title, detail }])
          }
          onSaveToDesktop={(opts) => saveToDesktopFolder(opts)}
          isSavingDesktop={isSavingDesktop}
        />
      )}

      {/* BUILDER VIEW */}
      {activeTab === 'builder' && (
        <section className="cyber-panel cyber-chamfer p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex border border-white/12 bg-[#07080f] p-1 gap-1">
              <button
                type="button"
                onClick={() => setBuilderView('preview')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  builderView === 'preview'
                    ? 'bg-[#00f0ff]/18 text-[#e4fdff]'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Live Preview</span>
              </button>
              <button
                type="button"
                onClick={() => setBuilderView('code')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  builderView === 'code'
                    ? 'bg-[#a855f7]/22 text-[#f0e2ff]'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <FolderGit2 className="w-3.5 h-3.5" />
                <span>Code Files ({codeFiles.length})</span>
              </button>
            </div>

            {builderView === 'preview' ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPreviewWidth('desktop')}
                  aria-label="Desktop preview"
                  className={`p-2 border transition-colors cursor-pointer ${
                    previewWidth === 'desktop'
                      ? 'border-[#00f0ff]/55 bg-[#00f0ff]/14 text-[#00f0ff]'
                      : 'border-white/12 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewWidth('mobile')}
                  aria-label="Mobile preview"
                  className={`p-2 border transition-colors cursor-pointer ${
                    previewWidth === 'mobile'
                      ? 'border-[#00f0ff]/55 bg-[#00f0ff]/14 text-[#00f0ff]'
                      : 'border-white/12 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewKey((k) => k + 1)}
                  aria-label="Reload preview"
                  className="p-2 border border-white/12 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              activeFile && (
                <button
                  type="button"
                  onClick={() => void handleCopy('code', activeFile.content)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-white/12 text-xs text-slate-200 hover:border-[#00f0ff]/45 transition-colors cursor-pointer"
                >
                  {copiedId === 'code' ? (
                    <Check className="w-3.5 h-3.5 text-[#00f0ff]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedId === 'code' ? 'Copied' : 'Copy file'}</span>
                </button>
              )
            )}
          </div>

          {builderView === 'preview' ? (
            <ByteErrorBoundary
              fallbackTitle="Builder preview hit a runtime error"
              onErrorDetected={(msg) => void triggerAutoFix(msg)}
            >
              <div className="flex flex-col gap-3">
                {autoFixNotice && (
                  <div className="flex items-center justify-between gap-2 border border-[#00f0ff]/40 bg-[#00f0ff]/10 px-3.5 py-2 text-xs text-[#e0fcff]">
                    <span className="inline-flex items-center gap-2">
                      <Wrench className="w-3.5 h-3.5 text-[#00f0ff] shrink-0" />
                      <span>{autoFixNotice}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setAutoFixNotice(null)}
                      aria-label="Dismiss auto-fix notice"
                      className="text-[#00f0ff] hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <div className="flex justify-center border border-white/10 bg-[#05060b] p-2 overflow-hidden">
                  <iframe
                    ref={previewIframeRef}
                    key={previewKey}
                    title="Byte live builder preview"
                    sandbox="allow-scripts"
                    srcDoc={injectPreviewErrorListener(previewHtml)}
                    className={`h-[560px] border border-white/10 bg-[#07080f] transition-all duration-200 ${
                      previewWidth === 'mobile' ? 'w-[390px] max-w-full' : 'w-full'
                    }`}
                  />
                </div>
              </div>
            </ByteErrorBoundary>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 min-h-[520px]">
              <div className="md:col-span-4 border border-white/10 bg-[#07080f] p-2.5 space-y-1 overflow-y-auto">
                {codeFiles.map((file) => (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => setActiveFilePath(file.path)}
                    className={`w-full text-left px-3 py-2 text-xs transition-colors cursor-pointer flex items-center gap-2 border ${
                      activeFile?.path === file.path
                        ? 'bg-[#a855f7]/20 border-[#a855f7]/50 text-[#eef6ff]'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.04] border-transparent'
                    }`}
                  >
                    <FileCode2 className="w-3.5 h-3.5 text-[#00f0ff] shrink-0" />
                    <span className="truncate font-mono">{file.path}</span>
                  </button>
                ))}
              </div>

              <div className="md:col-span-8 border border-white/10 bg-[#05060b] flex flex-col overflow-hidden">
                <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between text-xs">
                  <span className="font-mono text-[#00f0ff] truncate">{activeFile?.path}</span>
                  <span className="font-mono text-[11px] uppercase text-slate-500">
                    {activeFile?.language}
                  </span>
                </div>
                <pre className="flex-1 p-4 overflow-auto text-xs leading-relaxed font-mono text-slate-200">
                  <code>{activeFile?.content}</code>
                </pre>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ACTIVITY & SYSTEM VIEW */}
      {activeTab === 'activity' && (
        <section className="cyber-panel cyber-chamfer p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-display font-semibold text-[#eef6ff]">
                Activity &amp; System Tools
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Launched sessions, web search summaries, sandbox checks, and dependency health.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isExecuting}
                onClick={() => void executeLocalAction('list_workspace_files', {}, false)}
                className="px-3 py-1.5 border border-white/14 bg-white/[0.04] hover:border-[#00f0ff]/50 text-xs text-slate-200 transition-colors cursor-pointer disabled:opacity-45"
              >
                List files
              </button>
              <button
                type="button"
                disabled={isExecuting}
                onClick={() => void runUpdateCheck('check', false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#00f0ff]/35 bg-[#00f0ff]/10 hover:bg-[#00f0ff]/20 text-xs text-[#e0fcff] transition-colors cursor-pointer disabled:opacity-45"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Check Updates</span>
              </button>
              <button
                type="button"
                onClick={() => setTaskLog([])}
                disabled={taskLog.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-white/12 text-xs text-slate-400 hover:text-slate-200 transition-colors cursor-pointer disabled:opacity-40"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            </div>
          </div>

          {/* Live PC System Watcher */}
          <div className="border border-[#00f0ff]/30 bg-[#070b14]/90 p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <Radio
                  className={`w-4 h-4 shrink-0 ${
                    systemAwareness.connectionState === 'live'
                      ? 'text-[#00f0ff] animate-pulse'
                      : systemAwareness.connectionState === 'polling'
                        ? 'text-[#c084fc]'
                        : 'text-[#ff64a8]'
                  }`}
                />
                <h3 className="text-xs font-semibold text-[#eef6ff]">
                  Live PC System Watcher
                </h3>
                <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 border border-white/12 bg-white/[0.04] text-slate-300">
                  {systemAwareness.connectionState === 'live'
                    ? 'SSE Live'
                    : systemAwareness.connectionState === 'polling'
                      ? 'Polling'
                      : systemAwareness.connectionState === 'connecting'
                        ? 'Connecting'
                        : 'Offline'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {systemAwareness.notificationPermission === 'default' && (
                  <button
                    type="button"
                    onClick={() => void systemAwareness.requestNotificationPermission()}
                    className="px-2.5 py-1 border border-[#a855f7]/45 bg-[#a855f7]/12 hover:bg-[#a855f7]/22 text-[11px] text-[#f0e2ff] cursor-pointer"
                  >
                    Enable Notifications
                  </button>
                )}
                <button
                  type="button"
                  onClick={systemAwareness.toggleMuteAlerts}
                  className="inline-flex items-center gap-1 px-2.5 py-1 border border-white/14 bg-white/[0.04] hover:border-[#00f0ff]/45 text-[11px] text-slate-200 cursor-pointer"
                >
                  {systemAwareness.muteAlerts ? (
                    <BellOff className="w-3 h-3 text-slate-400" />
                  ) : (
                    <Bell className="w-3 h-3 text-[#00f0ff]" />
                  )}
                  <span>{systemAwareness.muteAlerts ? 'Unmute Alerts' : 'Mute Alerts'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void systemAwareness.sendNotice(
                      'Byte System Check',
                      'Real-time watcher notice delivered successfully.',
                      'info'
                    )
                  }
                  className="px-2.5 py-1 border border-[#00f0ff]/35 bg-[#00f0ff]/10 hover:bg-[#00f0ff]/20 text-[11px] text-[#aef6ff] cursor-pointer"
                >
                  Test Notice
                </button>
                {systemAwareness.events.length > 0 && (
                  <button
                    type="button"
                    onClick={systemAwareness.clearEvents}
                    className="px-2 py-1 text-[11px] text-slate-400 hover:text-white cursor-pointer"
                  >
                    Clear Feed
                  </button>
                )}
              </div>
            </div>

            {/* Live Metrics Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="border border-white/10 bg-white/[0.02] px-3 py-2">
                <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase text-slate-400">
                  <Cpu className="w-3 h-3 text-[#00f0ff]" />
                  <span>CPU Load</span>
                </div>
                <p className="text-sm font-mono font-semibold text-[#eef6ff] mt-0.5 tabular-nums">
                  {systemAwareness.status ? `${systemAwareness.status.cpuPercent}%` : '—'}
                </p>
              </div>
              <div className="border border-white/10 bg-white/[0.02] px-3 py-2">
                <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase text-slate-400">
                  <Activity className="w-3 h-3 text-[#c084fc]" />
                  <span>RAM Used</span>
                </div>
                <p className="text-sm font-mono font-semibold text-[#eef6ff] mt-0.5 tabular-nums">
                  {systemAwareness.status ? `${systemAwareness.status.ramUsedPercent}%` : '—'}
                </p>
              </div>
              <div className="border border-white/10 bg-white/[0.02] px-3 py-2">
                <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase text-slate-400">
                  <HardDrive className="w-3 h-3 text-[#00f0ff]" />
                  <span>Disk Free</span>
                </div>
                <p className="text-sm font-mono font-semibold text-[#eef6ff] mt-0.5 tabular-nums">
                  {systemAwareness.status?.diskFreeGB !== null &&
                  systemAwareness.status?.diskFreeGB !== undefined
                    ? `${systemAwareness.status.diskFreeGB} GB`
                    : '—'}
                </p>
              </div>
              <div className="border border-white/10 bg-white/[0.02] px-3 py-2">
                <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase text-slate-400">
                  <BatteryCharging className="w-3 h-3 text-[#00f0ff]" />
                  <span>Battery</span>
                </div>
                <p className="text-sm font-mono font-semibold text-[#eef6ff] mt-0.5 tabular-nums">
                  {systemAwareness.battery.supported &&
                  systemAwareness.battery.levelPercent !== null
                    ? `${systemAwareness.battery.levelPercent}%${
                        systemAwareness.battery.charging ? ' +' : ''
                      }`
                    : 'AC / N/A'}
                </p>
              </div>
            </div>

            {/* Rolling System Events */}
            {systemAwareness.events.length === 0 ? (
              <p className="text-xs text-slate-500">
                Watching Desktop files, workspace tasks, CPU/RAM load, battery, and network changes in real time.
              </p>
            ) : (
              <ul className="divide-y divide-white/[0.06] max-h-56 overflow-y-auto pr-1">
                {systemAwareness.events.slice(0, 12).map((ev) => (
                  <li key={ev.id} className="py-2 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-block w-1.5 h-1.5 rounded-full shrink-0 ${
                            ev.severity === 'critical'
                              ? 'bg-[#ff2a85]'
                              : ev.severity === 'warning'
                                ? 'bg-amber-400'
                                : 'bg-[#00f0ff]'
                          }`}
                        />
                        <span className="text-xs font-medium text-[#eef6ff] truncate">
                          {ev.title}
                        </span>
                        <span className="font-mono text-[10px] uppercase text-slate-500">
                          {ev.type.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5 pl-3.5 break-words">
                        {ev.message}
                      </p>
                    </div>
                    <span className="font-mono text-[10px] text-slate-500 shrink-0 tabular-nums">
                      {new Date(ev.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Search Results Card */}
          {searchCard && (
            <div className="border border-[#00f0ff]/35 bg-[#091220]/90 p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-[#00f0ff] shrink-0" />
                  <h3 className="text-xs font-semibold text-[#eef6ff] truncate">
                    Search Results: {searchCard.query}
                  </h3>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => voice.speak(searchCard.spokenReply || searchCard.summary)}
                    className="text-[11px] text-[#00f0ff] hover:text-white cursor-pointer"
                  >
                    Read aloud
                  </button>
                  <button
                    type="button"
                    onClick={() => setSearchCard(null)}
                    aria-label="Close search card"
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <p className="text-xs text-slate-200 leading-relaxed">{searchCard.summary}</p>
              <div className="flex flex-wrap gap-2 pt-0.5">
                {searchCard.sources
                  .filter((src) => isSafeHttpUrl(src.url))
                  .map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 border border-white/12 bg-white/[0.04] hover:border-[#00f0ff]/55 text-[11px] text-[#aef6ff] transition-colors"
                    >
                      <span className="max-w-[200px] truncate">{src.title}</span>
                      <span aria-hidden="true">↗</span>
                    </a>
                  ))}
                {isSafeHttpUrl(searchCard.fallbackUrl) && (
                  <a
                    href={searchCard.fallbackUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#00f0ff]/40 bg-[#00f0ff]/10 text-[11px] text-[#e0fcff]"
                  >
                    <span>Open in Google</span>
                    <span aria-hidden="true">↗</span>
                  </a>
                )}
              </div>
            </div>
          )}

          {/* App Bridge Status Card */}
          {appStatusCard && (
            <div className="border border-[#a855f7]/40 bg-[#120d22]/90 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <AppWindow className="w-4 h-4 text-[#c084fc] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#eef6ff]">
                    {appStatusCard.appLabel}
                    <span className="ml-2 font-mono text-[10px] uppercase text-[#c084fc]">
                      {appStatusCard.mode.replace('_', ' ')}
                    </span>
                  </p>
                  <p className="text-xs text-slate-300 mt-0.5">{appStatusCard.summary}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {isSafeHttpUrl(appStatusCard.fallbackUrl) && (
                  <a
                    href={appStatusCard.fallbackUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1.5 border border-[#a855f7]/45 bg-[#a855f7]/15 text-[11px] font-medium text-[#f0e2ff]"
                  >
                    Open Link ↗
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setAppStatusCard(null)}
                  aria-label="Dismiss app card"
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Workspace Updates Card */}
          {updatesCard && (
            <div className="border border-[#00f0ff]/30 bg-[#091221]/90 p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 text-[#00f0ff] shrink-0" />
                  <h3 className="text-xs font-semibold text-[#eef6ff]">
                    Workspace Health &amp; Updates
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setUpdatesCard(null)}
                  aria-label="Close updates card"
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-xs text-slate-200">{updatesCard.summary}</p>
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-400 tabular-nums">
                <span>Node {updatesCard.nodeVersion}</span>
                <span>·</span>
                <span>{updatesCard.totalDeps} deps</span>
                <span>·</span>
                <span>{updatesCard.sandboxFileCount} sandbox files</span>
              </div>
              {updatesCard.outdated.length > 0 && (
                <div className="space-y-2.5 pt-1">
                  <div className="max-h-40 overflow-y-auto border border-white/10 bg-black/35">
                    <table className="w-full text-left text-[11px] font-mono tabular-nums">
                      <thead className="bg-white/[0.04] text-slate-400">
                        <tr>
                          <th className="px-3 py-1.5 font-medium">Package</th>
                          <th className="px-3 py-1.5 font-medium">Current</th>
                          <th className="px-3 py-1.5 font-medium">Latest</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {updatesCard.outdated.slice(0, 12).map((pkg) => (
                          <tr key={pkg.name}>
                            <td className="px-3 py-1.5 text-[#aef6ff]">{pkg.name}</td>
                            <td className="px-3 py-1.5 text-slate-400">{pkg.current}</td>
                            <td className="px-3 py-1.5 text-amber-300">{pkg.latest}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <button
                    type="button"
                    onClick={() => void runUpdateCheck('apply', false)}
                    className="px-3 py-1.5 border border-amber-400/45 bg-amber-500/15 hover:bg-amber-500/25 text-xs font-medium text-amber-200 transition-colors cursor-pointer"
                  >
                    Preview Upgrades (requires approval)
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Clean Scrollable Event List */}
          <div className="divide-y divide-white/[0.07] border border-white/10 bg-[#07080f] max-h-[460px] overflow-y-auto">
            {taskLog.length === 0 ? (
              <p className="text-xs font-mono text-slate-500 py-10 text-center">
                No activity yet. Click a launcher card or give Byte a command.
              </p>
            ) : (
              taskLog.map((item) => (
                <div key={item.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      {renderTaskIcon(item.kind)}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#eef6ff]">{item.title}</p>
                        <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                          {item.detail}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-[10px] text-slate-500 whitespace-nowrap shrink-0 tabular-nums">
                      {item.time}
                    </span>
                  </div>

                  {item.terminalOutput && (
                    <pre className="bg-black/45 border border-white/10 px-3 py-2 text-[11px] font-mono text-[#aef6ff] overflow-x-auto whitespace-pre-wrap">
                      {item.terminalOutput}
                    </pre>
                  )}

                  {isSafeHttpUrl(item.linkUrl) && (
                    <a
                      href={item.linkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#00f0ff] hover:underline"
                    >
                      <span>{item.linkLabel || 'Open link'}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* DATABASE VIEW */}
      {activeTab === 'database' && (
        <section className="cyber-panel cyber-chamfer p-5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            <div className="md:col-span-3 space-y-1.5">
              <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400 px-1 pb-1">
                Tables ({dbTables.length})
              </p>
              {dbTables.length === 0 ? (
                <p className="text-xs text-slate-500 px-1 py-2">No tables in workspace.</p>
              ) : (
                dbTables.map((table) => (
                  <button
                    key={table.name}
                    type="button"
                    onClick={() => {
                      setSelectedTableName(table.name);
                      setSqlPreview(
                        `SELECT ${table.columns.map((c) => c.name).join(', ')}\nFROM ${table.name}\nLIMIT 25;`
                      );
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs transition-colors cursor-pointer border ${
                      activeTable?.name === table.name
                        ? 'bg-[#00f0ff]/14 border-[#00f0ff]/45 text-[#eef6ff]'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.04] border-transparent'
                    }`}
                  >
                    <span className="font-mono truncate">{table.name}</span>
                    <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                      {table.rows.length}
                    </span>
                  </button>
                ))
              )}
            </div>

            <div className="md:col-span-9 space-y-4 min-w-0">
              {activeTable ? (
                <>
                  <div className="border border-white/10 bg-[#07080f] overflow-hidden">
                    <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between">
                      <h3 className="text-xs font-semibold text-[#eef6ff] font-mono">
                        {activeTable.name} · schema
                      </h3>
                      <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                        {activeTable.columns.length} columns
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-white/[0.03] text-slate-400 font-mono text-[11px]">
                          <tr>
                            <th className="px-4 py-2 font-medium">Column</th>
                            <th className="px-4 py-2 font-medium">Type</th>
                            <th className="px-4 py-2 font-medium">Constraint</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {activeTable.columns.map((col) => (
                            <tr key={col.name}>
                              <td className="px-4 py-2 font-mono text-[#00f0ff]">{col.name}</td>
                              <td className="px-4 py-2 font-mono text-[#c084fc]">{col.type}</td>
                              <td className="px-4 py-2 font-mono text-slate-400">
                                {col.constraint || '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="border border-white/10 bg-[#07080f] overflow-hidden">
                    <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between">
                      <h3 className="text-xs font-semibold text-[#eef6ff]">Sample Rows</h3>
                      <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                        {activeTable.rows.length} rows
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      {activeTable.rows.length === 0 ? (
                        <p className="px-4 py-5 text-xs text-slate-500">
                          No sample rows recorded for this table.
                        </p>
                      ) : (
                        <table className="w-full text-left text-xs">
                          <thead className="bg-white/[0.03] text-slate-400 font-mono text-[11px]">
                            <tr>
                              {activeTable.columns.map((col) => (
                                <th key={col.name} className="px-4 py-2 font-medium whitespace-nowrap">
                                  {col.name}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/5">
                            {activeTable.rows.map((row, idx) => (
                              <tr key={idx}>
                                {activeTable.columns.map((col) => (
                                  <td
                                    key={col.name}
                                    className="px-4 py-2 font-mono text-slate-200 whitespace-nowrap tabular-nums"
                                  >
                                    {String(row[col.name] ?? '—')}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <div className="border border-white/10 bg-[#07080f] p-8 text-center text-xs text-slate-500">
                  No tables available. Ask Byte to create a SQL schema.
                </div>
              )}

              <div className="border border-white/10 bg-[#05060b] overflow-hidden">
                <div className="px-4 py-2 border-b border-white/10 flex items-center justify-between">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[#00f0ff]">
                    SQL Preview
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy('sql', sqlPreview)}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white cursor-pointer"
                  >
                    {copiedId === 'sql' ? (
                      <Check className="w-3 h-3 text-[#00f0ff]" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedId === 'sql' ? 'Copied' : 'Copy SQL'}</span>
                  </button>
                </div>
                <pre className="p-4 text-xs font-mono text-[#aef6ff] overflow-x-auto leading-relaxed">
                  {sqlPreview}
                </pre>
              </div>
            </div>
          </div>
        </section>
      )}

      <ByteMemoryVault
        isOpen={isMemoryOpen}
        memory={memory}
        onClose={() => setIsMemoryOpen(false)}
        onAddFact={(key, value, category) =>
          setMemory((prev) => upsertMemoryFact(prev, key, value, category))
        }
        onDeleteFact={(id) => setMemory((prev) => deleteMemoryFact(prev, id))}
        onClearAll={() => setMemory(clearAllByteMemory())}
      />
    </div>
  );
}
