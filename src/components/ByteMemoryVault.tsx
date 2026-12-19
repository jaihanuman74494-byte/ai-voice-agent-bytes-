import React, { useMemo, useState } from 'react';
import { Brain, Plus, Search, Trash2, X } from 'lucide-react';
import {
  searchByteMemory,
  type ByteMemoryState,
  type MemoryFactCategory,
} from '../utils/byteMemory';

type VaultTab = 'facts' | 'tasks' | 'history' | 'context';

export interface ByteMemoryVaultProps {
  isOpen: boolean;
  memory: ByteMemoryState;
  onClose: () => void;
  onAddFact: (key: string, value: string, category?: MemoryFactCategory) => void;
  onDeleteFact: (id: string) => void;
  onClearAll: () => void;
}

function formatShortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function ByteMemoryVault({
  isOpen,
  memory,
  onClose,
  onAddFact,
  onDeleteFact,
  onClearAll,
}: ByteMemoryVaultProps) {
  const [tab, setTab] = useState<VaultTab>('facts');
  const [query, setQuery] = useState('');
  const [newKey, setNewKey] = useState('');
  const [newValue, setNewValue] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => searchByteMemory(memory, query), [memory, query]);

  if (!isOpen) return null;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newValue.trim()) return;
    onAddFact(newKey.trim() || 'note', newValue.trim());
    setNewKey('');
    setNewValue('');
  };

  const contextEntries = [
    { label: 'User Name', value: memory.activeContext.preferredName },
    { label: 'Company', value: memory.activeContext.companyName },
    { label: 'Active Project', value: memory.activeContext.projectName },
    { label: 'Last Word Doc', value: memory.activeContext.lastDocument },
    { label: 'Last Spreadsheet', value: memory.activeContext.lastSpreadsheet },
    { label: 'Last Deck', value: memory.activeContext.lastDeck },
    { label: 'Last Drawing', value: memory.activeContext.lastDrawing },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Byte Memory Vault"
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm"
    >
      <div
        className="flex-1"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="relative w-full max-w-md h-full bg-[#090b16] border-l border-[#00f0ff]/35 shadow-[-24px_0_60px_rgba(0,0,0,0.75)] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 border border-[#a855f7]/55 bg-[#a855f7]/15 flex items-center justify-center shrink-0">
              <Brain className="w-4 h-4 text-[#c084fc]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-display font-bold text-[#eef6ff]">
                Memory Vault
              </h2>
              <p className="font-mono text-[10px] text-slate-400">
                Stored locally in localStorage · {memory.facts.length} fact
                {memory.facts.length === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Memory Vault"
            className="p-2 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search */}
        <div className="px-5 pt-3.5 pb-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search facts, tasks, or history..."
              aria-label="Search Memory Vault"
              className="w-full bg-[#07080f] border border-white/15 focus:border-[#00f0ff]/65 focus:outline-none pl-9 pr-3 py-2 text-xs text-[#eef6ff] placeholder:text-slate-500"
            />
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="px-5 flex items-center gap-4 border-b border-white/10 text-xs">
          {(
            [
              { id: 'facts', label: `Facts (${filtered.facts.length})` },
              { id: 'tasks', label: `Tasks (${filtered.tasks.length})` },
              { id: 'history', label: `Chat (${filtered.messages.length})` },
              { id: 'context', label: 'Context' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`py-2.5 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                tab === item.id
                  ? 'border-[#00f0ff] text-[#eef6ff] font-medium'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {tab === 'facts' && (
            <>
              <form
                onSubmit={handleAdd}
                className="border border-[#a855f7]/30 bg-[#a855f7]/[0.06] p-3 space-y-2"
              >
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#c084fc]">
                  Teach Byte a Fact
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-2">
                  <input
                    type="text"
                    value={newKey}
                    onChange={(e) => setNewKey(e.target.value)}
                    placeholder="Label (e.g. Company)"
                    className="bg-[#07080f] border border-white/15 px-2.5 py-1.5 text-xs text-[#eef6ff] placeholder:text-slate-500 focus:border-[#00f0ff]/60 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newValue}
                    onChange={(e) => setNewValue(e.target.value)}
                    placeholder="Value (e.g. NovaLabs)"
                    className="bg-[#07080f] border border-white/15 px-2.5 py-1.5 text-xs text-[#eef6ff] placeholder:text-slate-500 focus:border-[#00f0ff]/60 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!newValue.trim()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#00f0ff]/55 bg-[#00f0ff]/14 hover:bg-[#00f0ff]/24 text-xs font-medium text-[#e6fcff] cursor-pointer disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Save to Memory</span>
                </button>
              </form>

              {filtered.facts.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">
                  No saved facts yet. Say &ldquo;Remember that my company name is NovaLabs&rdquo; or add one above.
                </p>
              ) : (
                filtered.facts.map((fact) => (
                  <div
                    key={fact.id}
                    className="border border-white/10 bg-[#0b0e1c] p-3 flex items-start justify-between gap-2.5"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[10px] uppercase tracking-wider text-[#00f0ff]">
                          {fact.key}
                        </span>
                        <span className="font-mono text-[9px] uppercase text-slate-500 border border-white/10 px-1.5 py-0.5">
                          {fact.category}
                        </span>
                      </div>
                      <p className="text-xs text-slate-100 leading-relaxed break-words">
                        {fact.value}
                      </p>
                      <p className="font-mono text-[10px] text-slate-500">
                        {formatShortTime(fact.updatedAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteFact(fact.id)}
                      aria-label={`Delete memory ${fact.key}`}
                      className="p-1 text-slate-500 hover:text-[#ff64a8] cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </>
          )}

          {tab === 'tasks' && (
            filtered.tasks.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                No recent tasks recorded yet.
              </p>
            ) : (
              filtered.tasks.map((task) => (
                <div
                  key={task.id}
                  className="border border-white/10 bg-[#0b0e1c] p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase text-[#c084fc]">
                      {task.intent.replace('_', ' ')}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {formatShortTime(task.timestamp)}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-[#eef6ff]">{task.command}</p>
                  <p className="text-[11px] text-slate-400 leading-relaxed">{task.summary}</p>
                </div>
              ))
            )
          )}

          {tab === 'history' && (
            filtered.messages.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                No conversation history yet.
              </p>
            ) : (
              filtered.messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`border p-3 space-y-1 ${
                    msg.role === 'byte'
                      ? 'border-[#00f0ff]/25 bg-[#00f0ff]/[0.05]'
                      : 'border-white/10 bg-[#0b0e1c]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-mono text-[10px] uppercase tracking-wider ${
                        msg.role === 'byte' ? 'text-[#00f0ff]' : 'text-[#ff64a8]'
                      }`}
                    >
                      {msg.role === 'byte' ? 'Byte' : 'You'}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {formatShortTime(msg.timestamp)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed break-words">
                    {msg.text}
                  </p>
                </div>
              ))
            )
          )}

          {tab === 'context' && (
            <div className="space-y-2">
              {contextEntries.map((entry) => (
                <div
                  key={entry.label}
                  className="border border-white/10 bg-[#0b0e1c] px-3 py-2.5 flex items-center justify-between gap-3"
                >
                  <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    {entry.label}
                  </span>
                  <span className="text-xs text-[#eef6ff] text-right truncate">
                    {entry.value || '—'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-white/10 flex items-center justify-between gap-2">
          {confirmClear ? (
            <div className="flex items-center gap-2 w-full">
              <span className="text-[11px] text-amber-200 flex-1">Clear all memories?</span>
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setConfirmClear(false);
                }}
                className="px-2.5 py-1.5 bg-[#ff2a85] text-white text-[11px] font-semibold cursor-pointer"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-2.5 py-1.5 border border-white/15 text-slate-200 text-[11px] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="font-mono text-[11px] text-slate-400 hover:text-[#ff64a8] transition-colors cursor-pointer"
            >
              Clear All Memory
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}
