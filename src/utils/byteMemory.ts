/**
 * Persistent local-first memory store for Byte OS (stored in localStorage).
 * Remembers user preferences, custom facts, active project/document names,
 * recent tasks, and conversation history across sessions—100% offline.
 */

export type MemoryFactCategory =
  | 'identity'
  | 'company'
  | 'preference'
  | 'project'
  | 'fact';

export interface MemoryFact {
  id: string;
  key: string;
  value: string;
  category: MemoryFactCategory;
  createdAt: string;
  updatedAt: string;
}

export interface MemoryTask {
  id: string;
  command: string;
  intent: string;
  summary: string;
  artifactName?: string;
  timestamp: string;
}

export interface MemoryMessage {
  id: string;
  role: 'user' | 'byte';
  text: string;
  intent?: string;
  timestamp: string;
}

export interface ByteActiveContext {
  preferredName?: string;
  companyName?: string;
  projectName?: string;
  lastDocument?: string;
  lastSpreadsheet?: string;
  lastDeck?: string;
  lastDrawing?: string;
}

export interface ByteMemoryState {
  version: 1;
  facts: MemoryFact[];
  recentTasks: MemoryTask[];
  activeContext: ByteActiveContext;
  conversation: MemoryMessage[];
}

export interface MemoryRecallMatch {
  facts: MemoryFact[];
  tasks: MemoryTask[];
  contextNotes: string[];
}

export type MemoryInstruction =
  | { kind: 'remember'; key: string; value: string; category: MemoryFactCategory }
  | { kind: 'recall'; query: string }
  | { kind: 'forget'; query: string };

const STORAGE_KEY = 'byte_os_memory_v1';
const MAX_FACTS = 120;
const MAX_TASKS = 50;
const MAX_MESSAGES = 80;

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

export function createEmptyMemory(): ByteMemoryState {
  return {
    version: 1,
    facts: [],
    recentTasks: [],
    activeContext: {},
    conversation: [],
  };
}

function hasLocalStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

export function loadByteMemory(): ByteMemoryState {
  if (!hasLocalStorage()) return createEmptyMemory();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyMemory();
    const parsed = JSON.parse(raw) as Partial<ByteMemoryState> | null;
    if (!parsed || typeof parsed !== 'object') return createEmptyMemory();

    return {
      version: 1,
      facts: Array.isArray(parsed.facts) ? parsed.facts.slice(0, MAX_FACTS) : [],
      recentTasks: Array.isArray(parsed.recentTasks)
        ? parsed.recentTasks.slice(0, MAX_TASKS)
        : [],
      activeContext:
        parsed.activeContext && typeof parsed.activeContext === 'object'
          ? parsed.activeContext
          : {},
      conversation: Array.isArray(parsed.conversation)
        ? parsed.conversation.slice(0, MAX_MESSAGES)
        : [],
    };
  } catch {
    return createEmptyMemory();
  }
}

export function saveByteMemory(state: ByteMemoryState): void {
  if (!hasLocalStorage()) return;
  try {
    const trimmed: ByteMemoryState = {
      version: 1,
      facts: state.facts.slice(0, MAX_FACTS),
      recentTasks: state.recentTasks.slice(0, MAX_TASKS),
      activeContext: state.activeContext,
      conversation: state.conversation.slice(0, MAX_MESSAGES),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota or private-browsing exceptions cleanly
  }
}

function inferFactCategory(key: string): MemoryFactCategory {
  const lower = key.toLowerCase();
  if (/\b(company|brand|business|startup|org|organization|agency|studio|team)\b/.test(lower)) {
    return 'company';
  }
  if (/\b(name|role|title|job|email|city|location|country)\b/.test(lower)) {
    return 'identity';
  }
  if (/\b(project|app|repo|product|site|client)\b/.test(lower)) {
    return 'project';
  }
  if (/\b(prefer|favorite|favourite|theme|color|colour|style|tone|font|stack|language|framework)\b/.test(lower)) {
    return 'preference';
  }
  return 'fact';
}

function cleanFactKey(raw: string): string {
  return raw
    .replace(/^\s*(?:my|our|the)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 64);
}

function cleanFactValue(raw: string): string {
  return raw
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, '')
    .replace(/[.!?]+$/, '')
    .trim()
    .slice(0, 220);
}

export function parseMemoryInstruction(rawInput: string): MemoryInstruction | null {
  const input = rawInput.replace(/^\s*(?:hey|hello|hi)\s+bytes?[,.:!?\s-]*/i, '').trim();

  // Forget commands
  const forgetMatch = /^\s*(?:forget|delete\s+memory|remove\s+memory)\s+(?:that\s+|about\s+|my\s+|our\s+)?(.+?)[.!?]*$/i.exec(
    input
  );
  if (forgetMatch?.[1]?.trim()) {
    return { kind: 'forget', query: forgetMatch[1].trim() };
  }

  // Recall questions
  const recallMatch =
    /\b(?:what\s+do\s+you\s+remember(?:\s+about)?|show\s+(?:my\s+)?memory|list\s+(?:my\s+)?memories)\s*(.*)/i.exec(
      input
    );
  if (recallMatch) {
    return { kind: 'recall', query: (recallMatch[1] || '').replace(/[?.!]+$/, '').trim() };
  }

  const directWhatIsMy =
    /^\s*what(?:'s|\s+is)\s+my\s+([a-z0-9\s_-]{2,40})\??$/i.exec(input);
  if (directWhatIsMy?.[1]) {
    return { kind: 'recall', query: directWhatIsMy[1].trim() };
  }

  // Explicit "Remember that X is Y" / "Remember X = Y" / "Remember: ..."
  const remKV =
    /\bremember(?:\s+that)?\s+(?:my\s+|our\s+|the\s+)?([a-z0-9\s_-]{2,48}?)\s+(?:is|are|=|:)\s+(.+?)[.!?]*$/i.exec(
      input
    );
  if (remKV?.[1] && remKV?.[2]) {
    const key = cleanFactKey(remKV[1]);
    const value = cleanFactValue(remKV[2]);
    if (key && value) {
      return { kind: 'remember', key, value, category: inferFactCategory(key) };
    }
  }

  const remGeneric = /\bremember(?:\s+that)?\s+(.+?)[.!?]*$/i.exec(input);
  if (remGeneric?.[1]?.trim()) {
    const note = cleanFactValue(remGeneric[1]);
    if (note) {
      return { kind: 'remember', key: 'note', value: note, category: 'fact' };
    }
  }

  // Implicit preference/identity statement: "My company name is NovaLabs" / "I prefer dark themes"
  const implicitMyIs =
    /^\s*(?:my|our)\s+(company(?:\s+name)?|business(?:\s+name)?|brand(?:\s+name)?|name|project(?:\s+name)?|favorite\s+[a-z]+|preferred\s+[a-z]+|email|role|title|tech\s+stack)\s+(?:is|are)\s+(.+?)[.!?]*$/i.exec(
      input
    );
  if (implicitMyIs?.[1] && implicitMyIs?.[2]) {
    const key = cleanFactKey(implicitMyIs[1]);
    const value = cleanFactValue(implicitMyIs[2]);
    if (key && value) {
      return { kind: 'remember', key, value, category: inferFactCategory(key) };
    }
  }

  return null;
}

export function upsertMemoryFact(
  state: ByteMemoryState,
  keyInput: string,
  valueInput: string,
  category?: MemoryFactCategory
): ByteMemoryState {
  const key = cleanFactKey(keyInput) || 'note';
  const value = cleanFactValue(valueInput);
  if (!value) return state;

  const resolvedCategory = category ?? inferFactCategory(key);
  const stamp = nowIso();
  const normalizedKey = key.toLowerCase();

  const existingIdx =
    normalizedKey === 'note'
      ? -1
      : state.facts.findIndex((f) => f.key.toLowerCase() === normalizedKey);

  const nextFacts = [...state.facts];
  if (existingIdx >= 0) {
    nextFacts[existingIdx] = {
      ...nextFacts[existingIdx],
      value,
      category: resolvedCategory,
      updatedAt: stamp,
    };
  } else {
    nextFacts.unshift({
      id: makeId('mem'),
      key,
      value,
      category: resolvedCategory,
      createdAt: stamp,
      updatedAt: stamp,
    });
  }

  const nextContext: ByteActiveContext = { ...state.activeContext };
  if (/^company(?:\s+name)?$|^business(?:\s+name)?$|^brand(?:\s+name)?$/.test(normalizedKey)) {
    nextContext.companyName = value;
  } else if (/^(?:my\s+)?name$|^preferred\s+name$/.test(normalizedKey)) {
    nextContext.preferredName = value;
  } else if (/^project(?:\s+name)?$/.test(normalizedKey)) {
    nextContext.projectName = value;
  }

  const updated: ByteMemoryState = {
    ...state,
    facts: nextFacts.slice(0, MAX_FACTS),
    activeContext: nextContext,
  };
  saveByteMemory(updated);
  return updated;
}

export function deleteMemoryFact(state: ByteMemoryState, id: string): ByteMemoryState {
  const updated: ByteMemoryState = {
    ...state,
    facts: state.facts.filter((f) => f.id !== id),
  };
  saveByteMemory(updated);
  return updated;
}

export function forgetMatchingFacts(
  state: ByteMemoryState,
  query: string
): { nextState: ByteMemoryState; removedCount: number } {
  const q = query.toLowerCase().trim();
  if (!q) return { nextState: state, removedCount: 0 };

  const kept = state.facts.filter(
    (f) => !f.key.toLowerCase().includes(q) && !f.value.toLowerCase().includes(q)
  );
  const removedCount = state.facts.length - kept.length;
  const nextState: ByteMemoryState = { ...state, facts: kept };
  saveByteMemory(nextState);
  return { nextState, removedCount };
}

export function appendMemoryTask(
  state: ByteMemoryState,
  entry: Omit<MemoryTask, 'id' | 'timestamp'>
): ByteMemoryState {
  const nextTask: MemoryTask = {
    ...entry,
    id: makeId('mtask'),
    timestamp: nowIso(),
  };
  const updated: ByteMemoryState = {
    ...state,
    recentTasks: [nextTask, ...state.recentTasks].slice(0, MAX_TASKS),
  };
  saveByteMemory(updated);
  return updated;
}

export function appendMemoryMessage(
  state: ByteMemoryState,
  role: 'user' | 'byte',
  text: string,
  intent?: string
): ByteMemoryState {
  const trimmed = text.trim();
  if (!trimmed) return state;
  const nextMsg: MemoryMessage = {
    id: makeId('mmsg'),
    role,
    text: trimmed.slice(0, 400),
    intent,
    timestamp: nowIso(),
  };
  const updated: ByteMemoryState = {
    ...state,
    conversation: [nextMsg, ...state.conversation].slice(0, MAX_MESSAGES),
  };
  saveByteMemory(updated);
  return updated;
}

export function updateActiveContext(
  state: ByteMemoryState,
  patch: Partial<ByteActiveContext>
): ByteMemoryState {
  const updated: ByteMemoryState = {
    ...state,
    activeContext: { ...state.activeContext, ...patch },
  };
  saveByteMemory(updated);
  return updated;
}

export function clearAllByteMemory(): ByteMemoryState {
  const fresh = createEmptyMemory();
  saveByteMemory(fresh);
  return fresh;
}

export function findRelevantMemories(
  state: ByteMemoryState,
  query: string
): MemoryRecallMatch {
  const clean = query.toLowerCase().trim();
  const tokens = clean
    .split(/[^a-z0-9]+/)
    .filter((tok) => tok.length >= 3 && !['the', 'and', 'for', 'with', 'that', 'this', 'from', 'what', 'remember', 'about'].includes(tok));

  const matchedFacts = clean
    ? state.facts.filter((f) => {
        const hay = `${f.key} ${f.value} ${f.category}`.toLowerCase();
        return hay.includes(clean) || tokens.some((tok) => hay.includes(tok));
      })
    : state.facts.slice(0, 5);

  const matchedTasks = clean
    ? state.recentTasks.filter((t) => {
        const hay = `${t.command} ${t.summary} ${t.intent} ${t.artifactName ?? ''}`.toLowerCase();
        return tokens.some((tok) => hay.includes(tok));
      })
    : state.recentTasks.slice(0, 3);

  const contextNotes: string[] = [];
  if (state.activeContext.companyName) {
    contextNotes.push(`Company: ${state.activeContext.companyName}`);
  }
  if (state.activeContext.preferredName) {
    contextNotes.push(`User: ${state.activeContext.preferredName}`);
  }
  if (state.activeContext.projectName) {
    contextNotes.push(`Active project: ${state.activeContext.projectName}`);
  }
  if (state.activeContext.lastDocument && /\b(word|doc|letter|report|resume)\b/.test(clean)) {
    contextNotes.push(`Last Word doc: ${state.activeContext.lastDocument}`);
  }
  if (state.activeContext.lastSpreadsheet && /\b(excel|sheet|budget|csv|xlsx)\b/.test(clean)) {
    contextNotes.push(`Last Excel sheet: ${state.activeContext.lastSpreadsheet}`);
  }
  if (state.activeContext.lastDeck && /\b(powerpoint|ppt|slide|deck|presentation)\b/.test(clean)) {
    contextNotes.push(`Last deck: ${state.activeContext.lastDeck}`);
  }
  if (state.activeContext.lastDrawing && /\b(paint|draw|canvas|image|art)\b/.test(clean)) {
    contextNotes.push(`Last drawing: ${state.activeContext.lastDrawing}`);
  }

  return {
    facts: matchedFacts.slice(0, 6),
    tasks: matchedTasks.slice(0, 4),
    contextNotes,
  };
}

export function searchByteMemory(
  state: ByteMemoryState,
  query: string
): {
  facts: MemoryFact[];
  tasks: MemoryTask[];
  messages: MemoryMessage[];
} {
  const q = query.toLowerCase().trim();
  if (!q) {
    return {
      facts: state.facts,
      tasks: state.recentTasks,
      messages: state.conversation,
    };
  }
  return {
    facts: state.facts.filter((f) =>
      `${f.key} ${f.value} ${f.category}`.toLowerCase().includes(q)
    ),
    tasks: state.recentTasks.filter((t) =>
      `${t.command} ${t.summary} ${t.intent} ${t.artifactName ?? ''}`.toLowerCase().includes(q)
    ),
    messages: state.conversation.filter((m) =>
      `${m.role} ${m.text} ${m.intent ?? ''}`.toLowerCase().includes(q)
    ),
  };
}
