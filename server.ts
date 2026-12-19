import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { randomUUID } from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '15mb' }));

function createGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const PLANNER_SYSTEM_INSTRUCTION = `You are the on-device VoiceAgent Accessibility Action Planner for Android.
You operate a simulated Android device via VoiceAccessibilityService.kt.
At each step of the agent loop, you receive:
1. The user's voice command goal.
2. The current screen tree JSON produced by VoiceAccessibilityService.getScreenTree().
3. History of previous steps taken in this run.

Your job is to choose the SINGLE next accessibility action to execute via VoiceAccessibilityService:
- "tapNode": tap an element by its numeric "id" from the current screenTree. Prefer this whenever a clickable element has an id!
- "tapText": find & tap by text string (fuzzy match).
- "tapAt": tap exact [x, y] coordinates on the 1080x2400 screen (for OpenGL/canvas/coordinate targets).
- "longPress": long press at [x, y] coordinates.
- "swipe": swipe finger in direction ("UP", "DOWN", "LEFT", "RIGHT") with distanceFraction (0.3-0.8). Remember: UP = finger moves up = next reel / scroll down a list!
- "typeText": type text into the focused or first editable field (set append=true to append). NEVER attempt to type into password fields or read "[hidden]" fields.
- "performGlobal": execute a global Android command ("BACK", "HOME", "RECENTS", "NOTIFICATIONS", "QUICK_SETTINGS", "LOCK_SCREEN", "POWER_DIALOG", "TAKE_SCREENSHOT").
- "done": the user's goal has been achieved on screen; explain concisely in "reason".
- "cannotComply": the screen is FLAG_SECURE / password-protected / empty or the request cannot be fulfilled safely.

Rules:
- Node ids are ONLY valid for the current snapshot; after any action, the caller calls getScreenTree() again.
- Keep "thought" concise (1 sentence).
- Never attempt to bypass FLAG_SECURE or read password fields ("[hidden]").`;

app.post('/api/agent/plan', async (req, res) => {
  try {
    const { goal, screenTree, history } = req.body as {
      goal?: string;
      screenTree?: unknown;
      history?: Array<{ step: number; action: string; result: string }>;
    };

    if (!goal || typeof goal !== 'string') {
      return res.status(400).json({ error: 'Missing voice command goal.' });
    }

    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Set it in Settings > Secrets to run live AI planning.',
      });
    }

    const prompt = [
      `User voice command: "${goal}"`,
      '',
      'Previous steps in this loop:',
      history && history.length > 0
        ? history.map((h) => `- Step ${h.step}: ${h.action} -> ${h.result}`).join('\n')
        : '(none yet)',
      '',
      'Current VoiceAccessibilityService.getScreenTree() JSON:',
      JSON.stringify(screenTree),
    ].join('\n');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction: PLANNER_SYSTEM_INSTRUCTION,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            thought: {
              type: Type.STRING,
              description: 'Brief 1-sentence reasoning for the chosen next action.',
            },
            action: {
              type: Type.STRING,
              description:
                'One of: tapNode, tapText, tapAt, longPress, swipe, typeText, performGlobal, done, cannotComply',
            },
            nodeId: {
              type: Type.INTEGER,
              description: 'Target node id from screenTree when action is tapNode.',
            },
            text: {
              type: Type.STRING,
              description: 'Text to tap (tapText) or type (typeText).',
            },
            fuzzy: {
              type: Type.BOOLEAN,
              description: 'Whether tapText uses fuzzy Levenshtein matching (default true).',
            },
            append: {
              type: Type.BOOLEAN,
              description: 'Whether typeText appends to existing field text.',
            },
            x: {
              type: Type.NUMBER,
              description: 'X coordinate (0-1080) for tapAt or longPress.',
            },
            y: {
              type: Type.NUMBER,
              description: 'Y coordinate (0-2400) for tapAt or longPress.',
            },
            direction: {
              type: Type.STRING,
              description: 'UP, DOWN, LEFT, or RIGHT for swipe.',
            },
            distanceFraction: {
              type: Type.NUMBER,
              description: 'Swipe fraction 0.05..0.9 (default 0.6 for reels, 0.4 for lists).',
            },
            command: {
              type: Type.STRING,
              description:
                'GlobalCommand: BACK, HOME, RECENTS, NOTIFICATIONS, QUICK_SETTINGS, LOCK_SCREEN, POWER_DIALOG, TAKE_SCREENSHOT.',
            },
            reason: {
              type: Type.STRING,
              description: 'Final summary when action is done or cannotComply.',
            },
          },
          required: ['thought', 'action'],
        },
      },
    });

    const raw = (response.text ?? '{}').trim();
    const parsed = JSON.parse(raw);
    return res.json(parsed);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to plan next accessibility action.';
    console.error('[/api/agent/plan] Error:', err);
    return res.status(500).json({ error: message });
  }
});

const BYTE_DEVELOPER_SYSTEM_INSTRUCTION = `You are Byte, a strict, high-precision senior full-stack engineer living inside the user's PC.
You work alongside a voice-controlled developer workspace with three panels: Builder / Preview, Tasks & Terminal, and Database.

Core engineering standards (NON-NEGOTIABLE):
- Never hallucinate file paths, packages, environment variables, or external APIs. Only reference files, tables, and APIs explicitly present in the provided workspace context or files you explicitly create in "codeFiles".
- Always produce clean, modular, production-ready code with explicit input validation and error handling.
- Break multi-step commands into clear, ordered execution steps in "tasks".
- Provide a concise, natural spoken summary in "spokenPlan" (1–2 sentences) describing what you are about to do before executing, suitable for Text-to-Speech aloud.

Safety Gate (MANDATORY):
Before proposing or running ANY destructive or risky action, you MUST set "requiresApproval": true, "riskLevel": "high", and clearly explain what will be affected in "riskReason" and "spokenPlan".
Destructive/risky actions include:
- Deleting or wiping files or directories (rm, delete, unlink, clean).
- Dropping, truncating, resetting, or overwriting database tables or schemas.
- Running shell commands that modify the filesystem, network, permissions, or system state.
- Installing unknown, unverified, or global packages.
When "requiresApproval" is true, still populate the proposed "tasks", "sqlPreview", and "dbChanges" so the user can inspect exactly what will run if they click Approve.`;

app.post('/api/byte/execute', async (req, res) => {
  try {
    const { command, currentFiles, dbSchema, history } = req.body as {
      command?: string;
      currentFiles?: Array<{ path: string; language: string }>;
      dbSchema?: Array<{ name: string; columns: Array<{ name: string; type: string; constraint?: string }> }>;
      history?: Array<{ step: string; detail: string }>;
    };

    if (!command || typeof command !== 'string' || !command.trim()) {
      return res.status(400).json({ error: 'Missing developer command.' });
    }

    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to run Byte developer tasks.',
      });
    }

    const contextPrompt = [
      `User command: "${command.trim()}"`,
      '',
      'Known workspace files:',
      currentFiles && currentFiles.length > 0
        ? currentFiles.map((f) => `- ${f.path} (${f.language})`).join('\n')
        : '(none yet)',
      '',
      'Current Database Schema:',
      dbSchema && dbSchema.length > 0
        ? dbSchema
            .map(
              (t) =>
                `- Table "${t.name}": ${t.columns
                  .map((c) => `${c.name} ${c.type}${c.constraint ? ` ${c.constraint}` : ''}`)
                  .join(', ')}`
            )
            .join('\n')
        : '(no tables yet)',
      '',
      'Recent Task Log:',
      history && history.length > 0
        ? history.slice(-6).map((h) => `- ${h.step}: ${h.detail}`).join('\n')
        : '(empty)',
    ].join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      system_instruction: BYTE_DEVELOPER_SYSTEM_INSTRUCTION,
      input: contextPrompt,
      store: false,
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            spokenPlan: {
              type: 'string',
              description: 'Short 1-2 sentence spoken response stating what Byte is about to do or asking for approval.',
            },
            requiresApproval: {
              type: 'boolean',
              description: 'True when the request deletes files, drops/overwrites DB data, runs risky shell commands, or installs unknown packages.',
            },
            riskLevel: {
              type: 'string',
              description: 'One of: low, medium, high.',
            },
            riskReason: {
              type: 'string',
              description: 'Plain-language warning when requiresApproval is true.',
            },
            tasks: {
              type: 'array',
              description: 'Ordered step-by-step execution plan.',
              items: {
                type: 'object',
                properties: {
                  kind: {
                    type: 'string',
                    description: 'One of: plan, file, command, db, safety.',
                  },
                  title: { type: 'string' },
                  detail: { type: 'string' },
                  terminalOutput: { type: 'string' },
                },
                required: ['kind', 'title', 'detail'],
              },
            },
            previewHtml: {
              type: 'string',
              description: 'Optional complete self-contained HTML+CSS+JS document for the live Builder/Preview iframe when building a web page or UI.',
            },
            codeFiles: {
              type: 'array',
              description: 'Optional generated or updated clean code files.',
              items: {
                type: 'object',
                properties: {
                  path: { type: 'string' },
                  language: { type: 'string' },
                  content: { type: 'string' },
                },
                required: ['path', 'language', 'content'],
              },
            },
            sqlPreview: {
              type: 'string',
              description: 'Optional SQL statement preview for database tasks.',
            },
            dbAction: {
              type: 'string',
              description: 'Optional DB change type: none, upsert_table, drop_table.',
            },
            targetTable: {
              type: 'string',
              description: 'Target table name when dbAction is upsert_table or drop_table.',
            },
            tableColumns: {
              type: 'array',
              description: 'Columns when dbAction is upsert_table.',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  type: { type: 'string' },
                  constraint: { type: 'string' },
                },
                required: ['name', 'type'],
              },
            },
            sampleRows: {
              type: 'array',
              description: 'Up to 3 concise JSON-stringified sample row objects for upsert_table.',
              items: { type: 'string' },
            },
          },
          required: ['spokenPlan', 'requiresApproval', 'riskLevel', 'tasks'],
        },
      },
    });

    const raw = (interaction.output_text ?? '{}').trim();
    const parsed = JSON.parse(raw);
    emitSystemEvent('task_complete', {
      severity: 'info',
      title: 'Byte task completed',
      message:
        typeof parsed.spokenPlan === 'string' && parsed.spokenPlan.trim()
          ? parsed.spokenPlan.trim().slice(0, 180)
          : `Finished executing "${command.trim().slice(0, 80)}".`,
      source: 'byte-execute',
      meta: {
        requiresApproval: Boolean(parsed.requiresApproval),
        taskCount: Array.isArray(parsed.tasks) ? parsed.tasks.length : 0,
      },
    });
    return res.json(parsed);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Byte developer execution failed.';
    console.error('[/api/byte/execute] Error:', err);
    return res.status(500).json({ error: message });
  }
});

app.post('/api/agent/transcribe', async (req, res) => {
  try {
    const { audioBase64, mimeType } = req.body as {
      audioBase64?: string;
      mimeType?: string;
    };

    if (!audioBase64 || typeof audioBase64 !== 'string') {
      return res.status(400).json({ error: 'Missing audioBase64 payload.' });
    }

    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Set it in Settings > Secrets to transcribe audio.',
      });
    }

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: mimeType || 'audio/webm',
              data: audioBase64,
            },
          },
          {
            text: 'Transcribe the spoken Android voice command accurately. Return only the transcribed command text with no extra commentary.',
          },
        ],
      },
    });

    const transcript = (response.text ?? '').trim();
    return res.json({ transcript });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Audio transcription failed.';
    console.error('[/api/agent/transcribe] Error:', err);
    return res.status(500).json({ error: message });
  }
});

// ============================================================
// Sandboxed Local Action Endpoint: POST /api/agent/execute
// ============================================================
const BYTE_WORKSPACE_DIR = path.resolve(__dirname, 'byte-workspace');
const MAX_SANDBOX_FILE_BYTES = 200 * 1024;
const ALLOWED_SANDBOX_EXTENSIONS = new Set([
  '.html',
  '.css',
  '.js',
  '.mjs',
  '.ts',
  '.tsx',
  '.jsx',
  '.json',
  '.md',
  '.txt',
  '.sql',
  '.svg',
  '.csv',
  '.yml',
  '.yaml',
]);
const ALLOWED_LOCAL_ACTIONS = new Set([
  'create_project_file',
  'list_workspace_files',
  'open_preview',
  'run_safe_script',
]);
const ALLOWED_SAFE_SCRIPTS = {
  workspace_summary: 'Summarize file counts and sizes inside ./byte-workspace/',
  check_node_version: 'Check the local Node.js runtime version',
  validate_json_files: 'Validate syntax of JSON files inside ./byte-workspace/',
  list_dir_stat: 'List detailed entries inside ./byte-workspace/',
} as const;

type SafeScriptId = keyof typeof ALLOWED_SAFE_SCRIPTS;

function ensureSandboxDir(): string {
  if (!fs.existsSync(BYTE_WORKSPACE_DIR)) {
    fs.mkdirSync(BYTE_WORKSPACE_DIR, { recursive: true });
  }
  return fs.realpathSync(BYTE_WORKSPACE_DIR);
}

function resolveSandboxPath(rawRelPath: unknown): { ok: true; relPath: string; absPath: string } | { ok: false; error: string } {
  if (typeof rawRelPath !== 'string' || !rawRelPath.trim()) {
    return { ok: false, error: 'A relative file path inside ./byte-workspace/ is required.' };
  }
  if (rawRelPath.includes('\0')) {
    return { ok: false, error: 'Invalid null byte detected in file path.' };
  }
  const normalizedInput = rawRelPath.trim().replace(/\\/g, '/');
  if (normalizedInput.startsWith('/') || /^[a-zA-Z]:/.test(normalizedInput)) {
    return { ok: false, error: 'Absolute paths are blocked. Use a relative path inside ./byte-workspace/.' };
  }
  const cleanRel = path.posix.normalize(normalizedInput).replace(/^(\.\/)+/, '');
  if (!cleanRel || cleanRel === '.' || cleanRel === '..' || cleanRel.startsWith('../')) {
    return { ok: false, error: 'Path traversal outside ./byte-workspace/ is blocked.' };
  }

  const baseDir = ensureSandboxDir();
  const absPath = path.resolve(BYTE_WORKSPACE_DIR, cleanRel);
  if (!absPath.startsWith(BYTE_WORKSPACE_DIR + path.sep)) {
    return { ok: false, error: 'Resolved path escapes ./byte-workspace/.' };
  }

  // Verify existing ancestor stays inside real sandbox directory (blocks symlink escape)
  let probe = absPath;
  while (!fs.existsSync(probe) && probe !== BYTE_WORKSPACE_DIR) {
    const parent = path.dirname(probe);
    if (parent === probe) break;
    probe = parent;
  }
  if (fs.existsSync(probe)) {
    const realProbe = fs.realpathSync(probe);
    if (realProbe !== baseDir && !realProbe.startsWith(baseDir + path.sep)) {
      return { ok: false, error: 'Symlink target outside ./byte-workspace/ is blocked.' };
    }
  }

  return { ok: true, relPath: cleanRel, absPath };
}

function collectSandboxFiles(dir: string, realBase: string, prefix = '', maxFiles = 200): Array<{ path: string; sizeBytes: number; updatedAt: string }> {
  const results: Array<{ path: string; sizeBytes: number; updatedAt: string }> = [];
  if (!fs.existsSync(dir)) return results;

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (results.length >= maxFiles) break;
    if (entry.isSymbolicLink()) continue;
    const fullPath = path.join(dir, entry.name);
    const relPath = prefix ? `${prefix}/${entry.name}` : entry.name;
    const realEntry = fs.realpathSync(fullPath);
    if (!realEntry.startsWith(realBase + path.sep)) continue;

    if (entry.isDirectory()) {
      const nested = collectSandboxFiles(fullPath, realBase, relPath, maxFiles - results.length);
      results.push(...nested);
    } else if (entry.isFile()) {
      const stat = fs.statSync(fullPath);
      results.push({
        path: relPath,
        sizeBytes: stat.size,
        updatedAt: stat.mtime.toISOString(),
      });
    }
  }
  return results;
}

app.post('/api/agent/execute', async (req, res) => {
  try {
    const body = (req.body ?? {}) as {
      action?: unknown;
      payload?: Record<string, unknown>;
      confirm?: unknown;
    };

    const action = typeof body.action === 'string' ? body.action.trim() : '';
    const payload =
      body.payload && typeof body.payload === 'object' && !Array.isArray(body.payload)
        ? body.payload
        : {};
    const confirmed = body.confirm === true;

    if (!ALLOWED_LOCAL_ACTIONS.has(action)) {
      return res.status(400).json({
        status: 'blocked',
        summary: `Action "${action || '(empty)'}" is not on the allowlist.`,
        spokenReply: 'I blocked that request because the action is not on my safe allowlist.',
        logs: [
          `[allowlist] Rejected action: ${action || '(empty)'}`,
          `[allowlist] Allowed actions: ${Array.from(ALLOWED_LOCAL_ACTIONS).join(', ')}`,
        ],
        requiresConfirmation: false,
      });
    }

    const realBase = ensureSandboxDir();

    if (action === 'list_workspace_files') {
      const files = collectSandboxFiles(BYTE_WORKSPACE_DIR, realBase);
      const totalBytes = files.reduce((acc, f) => acc + f.sizeBytes, 0);
      const spokenReply =
        files.length === 0
          ? 'Your Byte workspace sandbox is currently empty.'
          : `I found ${files.length} ${files.length === 1 ? 'file' : 'files'} inside the Byte workspace.`;

      return res.json({
        status: 'executed',
        summary: `Listed ${files.length} file(s) in ./byte-workspace/ (${totalBytes} bytes).`,
        spokenReply,
        logs: [
          '[sandbox] Directory: ./byte-workspace/',
          `[list] ${files.length} file(s), ${totalBytes} bytes total`,
          ...files.slice(0, 25).map((f) => `  - ${f.path} (${f.sizeBytes} B)`),
          ...(files.length > 25 ? [`  ...and ${files.length - 25} more file(s)`] : []),
        ],
        requiresConfirmation: false,
        files,
      });
    }

    if (action === 'create_project_file') {
      const resolved = resolveSandboxPath(payload.filePath ?? payload.path);
      if (!resolved.ok) {
        return res.status(400).json({
          status: 'blocked',
          summary: resolved.error,
          spokenReply: 'I blocked that file path to keep writes safely inside the workspace folder.',
          logs: [`[sandbox] BLOCKED: ${resolved.error}`],
          requiresConfirmation: false,
        });
      }

      const ext = path.extname(resolved.relPath).toLowerCase();
      if (!ALLOWED_SANDBOX_EXTENSIONS.has(ext)) {
        return res.status(400).json({
          status: 'blocked',
          summary: `File extension "${ext || '(none)'}" is not allowed inside ./byte-workspace/.`,
          spokenReply: 'I cannot create that file type because only safe project source files are allowed.',
          logs: [
            `[allowlist] Blocked extension: ${ext || '(none)'}`,
            `[allowlist] Allowed: ${Array.from(ALLOWED_SANDBOX_EXTENSIONS).join(' ')}`,
          ],
          requiresConfirmation: false,
        });
      }

      const content = typeof payload.content === 'string' ? payload.content : '';
      const byteLength = Buffer.byteLength(content, 'utf8');
      if (byteLength > MAX_SANDBOX_FILE_BYTES) {
        return res.status(400).json({
          status: 'blocked',
          summary: `File content exceeds maximum allowed size (${MAX_SANDBOX_FILE_BYTES} bytes).`,
          spokenReply: 'That file is too large for a safe sandbox write.',
          logs: [`[limit] Content size ${byteLength} B > max ${MAX_SANDBOX_FILE_BYTES} B`],
          requiresConfirmation: false,
        });
      }

      const lineCount = content ? content.split('\n').length : 0;
      const existed = fs.existsSync(resolved.absPath);

      if (!confirmed) {
        return res.json({
          status: 'dry_run',
          summary: `Dry-run preview: ready to ${existed ? 'overwrite' : 'create'} ./byte-workspace/${resolved.relPath} (${byteLength} bytes).`,
          spokenReply: `Preview ready to ${existed ? 'update' : 'create'} ${resolved.relPath} in your Byte workspace. Approve to write it to disk.`,
          logs: [
            '[dry-run] No file written yet (confirm: true required).',
            `[target] ./byte-workspace/${resolved.relPath}`,
            `[details] ${existed ? 'Overwrite existing file' : 'Create new file'} · ${lineCount} line(s) · ${byteLength} bytes`,
          ],
          requiresConfirmation: true,
        });
      }

      const parentDir = path.dirname(resolved.absPath);
      fs.mkdirSync(parentDir, { recursive: true });
      const realParent = fs.realpathSync(parentDir);
      if (realParent !== realBase && !realParent.startsWith(realBase + path.sep)) {
        return res.status(400).json({
          status: 'blocked',
          summary: 'Target parent directory resolves outside ./byte-workspace/.',
          spokenReply: 'Write blocked because the folder points outside the workspace sandbox.',
          logs: ['[sandbox] Symlink escape blocked before write.'],
          requiresConfirmation: false,
        });
      }

      fs.writeFileSync(resolved.absPath, content, { encoding: 'utf8', flag: 'w' });
      emitSystemEvent('task_complete', {
        severity: 'info',
        title: existed ? 'Workspace file updated' : 'Workspace file created',
        message: `${existed ? 'Updated' : 'Created'} ./byte-workspace/${resolved.relPath} (${byteLength} bytes).`,
        source: 'byte-sandbox',
        meta: { action: 'create_project_file', path: resolved.relPath, sizeBytes: byteLength },
      });
      return res.json({
        status: 'executed',
        summary: `${existed ? 'Updated' : 'Created'} ./byte-workspace/${resolved.relPath} (${byteLength} bytes).`,
        spokenReply: `Done. I saved ${resolved.relPath} inside your Byte workspace.`,
        logs: [
          `[write] ${existed ? 'Overwrote' : 'Created'} ./byte-workspace/${resolved.relPath}`,
          `[metrics] ${lineCount} line(s) · ${byteLength} bytes`,
        ],
        requiresConfirmation: false,
        file: {
          path: resolved.relPath,
          sizeBytes: byteLength,
          content,
        },
      });
    }

    if (action === 'open_preview') {
      const requested = payload.filePath ?? payload.path ?? 'index.html';
      const resolved = resolveSandboxPath(requested);
      if (!resolved.ok) {
        return res.status(400).json({
          status: 'blocked',
          summary: resolved.error,
          spokenReply: 'I blocked that preview path because it points outside the Byte workspace.',
          logs: [`[sandbox] BLOCKED preview path: ${resolved.error}`],
          requiresConfirmation: false,
        });
      }

      if (!fs.existsSync(resolved.absPath) || !fs.statSync(resolved.absPath).isFile()) {
        return res.json({
          status: 'dry_run',
          summary: `Preview target ./byte-workspace/${resolved.relPath} does not exist yet.`,
          spokenReply: `I could not find ${resolved.relPath} in the Byte workspace yet. Create it first to preview it.`,
          logs: [
            `[preview] Missing file: ./byte-workspace/${resolved.relPath}`,
            '[hint] Use create_project_file with confirm: true to create an HTML preview file.',
          ],
          requiresConfirmation: false,
        });
      }

      const content = fs.readFileSync(resolved.absPath, 'utf8');
      const ext = path.extname(resolved.relPath).toLowerCase();
      return res.json({
        status: 'executed',
        summary: `Opened preview for ./byte-workspace/${resolved.relPath}.`,
        spokenReply: `Opening ${resolved.relPath} in the Builder preview panel.`,
        logs: [
          `[preview] Loaded ./byte-workspace/${resolved.relPath}`,
          `[size] ${Buffer.byteLength(content, 'utf8')} bytes`,
        ],
        requiresConfirmation: false,
        previewPath: resolved.relPath,
        previewHtml: ext === '.html' ? content : undefined,
        previewContent: content,
      });
    }

    if (action === 'run_safe_script') {
      const scriptId = typeof payload.script === 'string' ? payload.script.trim() : '';
      if (!Object.prototype.hasOwnProperty.call(ALLOWED_SAFE_SCRIPTS, scriptId)) {
        return res.status(400).json({
          status: 'blocked',
          summary: `Script "${scriptId || '(empty)'}" is not on the safe script allowlist.`,
          spokenReply: 'I blocked that script because only verified allowlisted scripts can run.',
          logs: [
            `[allowlist] Rejected script: ${scriptId || '(empty)'}`,
            `[allowlist] Allowed scripts: ${Object.keys(ALLOWED_SAFE_SCRIPTS).join(', ')}`,
          ],
          requiresConfirmation: false,
        });
      }

      const validScriptId = scriptId as SafeScriptId;
      const description = ALLOWED_SAFE_SCRIPTS[validScriptId];

      if (!confirmed) {
        return res.json({
          status: 'confirmation_required',
          summary: `Approval required to run safe script "${validScriptId}": ${description}.`,
          spokenReply: `Please approve running the safe script ${validScriptId.replace(/_/g, ' ')} before I execute it.`,
          logs: [
            `[safety-gate] Script "${validScriptId}" requires explicit confirmation (confirm: true).`,
            `[purpose] ${description}`,
            '[mode] Dry-run preview only — nothing executed.',
          ],
          requiresConfirmation: true,
          script: validScriptId,
        });
      }

      if (validScriptId === 'workspace_summary') {
        const files = collectSandboxFiles(BYTE_WORKSPACE_DIR, realBase);
        const totalBytes = files.reduce((acc, f) => acc + f.sizeBytes, 0);
        emitSystemEvent('task_complete', {
          severity: 'info',
          title: 'Workspace summary complete',
          message: `${files.length} file(s), ${totalBytes} bytes inside ./byte-workspace/.`,
          source: 'byte-sandbox',
          meta: { action: 'run_safe_script', script: validScriptId },
        });
        return res.json({
          status: 'executed',
          summary: `Workspace summary complete: ${files.length} file(s), ${totalBytes} bytes.`,
          spokenReply: `Summary complete. Your workspace has ${files.length} files using ${totalBytes} bytes.`,
          logs: [
            '[script] workspace_summary (exit 0)',
            `[summary] Files: ${files.length}`,
            `[summary] Total size: ${totalBytes} bytes`,
            `[summary] Sandbox root: ./byte-workspace/`,
          ],
          requiresConfirmation: false,
        });
      }

      if (validScriptId === 'validate_json_files') {
        const files = collectSandboxFiles(BYTE_WORKSPACE_DIR, realBase).filter((f) =>
          f.path.toLowerCase().endsWith('.json')
        );
        const logs = ['[script] validate_json_files'];
        let invalidCount = 0;
        for (const f of files) {
          const check = resolveSandboxPath(f.path);
          if (!check.ok) continue;
          try {
            JSON.parse(fs.readFileSync(check.absPath, 'utf8'));
            logs.push(`  [OK] ${f.path}`);
          } catch (e: unknown) {
            invalidCount++;
            logs.push(`  [ERR] ${f.path}: ${e instanceof Error ? e.message : 'Invalid JSON'}`);
          }
        }
        if (files.length === 0) {
          logs.push('  No .json files found in ./byte-workspace/.');
        }
        return res.json({
          status: invalidCount === 0 ? 'executed' : 'error',
          summary:
            invalidCount === 0
              ? `Validated ${files.length} JSON file(s): all valid.`
              : `Validated ${files.length} JSON file(s): ${invalidCount} invalid.`,
          spokenReply:
            invalidCount === 0
              ? `All ${files.length} JSON files look valid.`
              : `Found ${invalidCount} invalid JSON files in the workspace.`,
          logs,
          requiresConfirmation: false,
        });
      }

      if (validScriptId === 'check_node_version') {
        const { stdout } = await execFileAsync(process.execPath, ['-v'], {
          timeout: 4000,
          shell: false,
        });
        const version = stdout.trim();
        return res.json({
          status: 'executed',
          summary: `Local Node.js runtime version: ${version}.`,
          spokenReply: `Your local environment is running Node version ${version}.`,
          logs: [`[script] check_node_version (exit 0)`, `[stdout] ${version}`],
          requiresConfirmation: false,
        });
      }

      // list_dir_stat
      const { stdout } = await execFileAsync('ls', ['-la', BYTE_WORKSPACE_DIR], {
        timeout: 4000,
        shell: false,
      });
      return res.json({
        status: 'executed',
        summary: 'Listed directory stats for ./byte-workspace/.',
        spokenReply: 'Finished listing the sandbox directory details.',
        logs: ['[script] list_dir_stat (exit 0)', ...stdout.trim().split('\n').slice(0, 30)],
        requiresConfirmation: false,
      });
    }

    return res.status(400).json({
      status: 'blocked',
      summary: 'Unsupported action request.',
      spokenReply: 'That action is not supported.',
      logs: ['[allowlist] Unhandled action branch.'],
      requiresConfirmation: false,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Local action execution failed.';
    console.error('[/api/agent/execute] Error:', err);
    return res.status(500).json({
      status: 'error',
      summary: message,
      spokenReply: 'Something went wrong while running that local sandbox action.',
      logs: [`[error] ${message}`],
      requiresConfirmation: false,
    });
  }
});

// ============================================================
// 1. Web Search & Browse Tool: POST /api/agent/search
// ============================================================
function sanitizeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

app.post('/api/agent/search', async (req, res) => {
  try {
    const { query, url } = (req.body ?? {}) as { query?: unknown; url?: unknown };
    const cleanQuery = typeof query === 'string' ? query.trim().slice(0, 400) : '';
    const safeBrowseUrl = sanitizeHttpUrl(url);

    if (!cleanQuery && !safeBrowseUrl) {
      return res.status(400).json({ error: 'Provide a search query or valid http/https URL.' });
    }

    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to run live web search.',
      });
    }

    const prompt = safeBrowseUrl
      ? `Browse and summarize the key takeaways from this topic/URL in 2–4 concise, plain-language sentences suitable for speaking aloud: ${safeBrowseUrl}${cleanQuery ? ` (focus: ${cleanQuery})` : ''}`
      : `Search the web for: "${cleanQuery}". Give a crisp, accurate 2–4 sentence summary of the key findings suitable for reading aloud.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      tools: [{ type: 'google_search' }],
      store: false,
    });

    const summary = (interaction.output_text ?? '').trim() || 'No grounded summary returned.';
    const seen = new Set<string>();
    const sources: Array<{ title: string; url: string }> = [];

    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'url_citation' && ann.url) {
                const validUrl = sanitizeHttpUrl(ann.url);
                if (validUrl && !seen.has(validUrl)) {
                  seen.add(validUrl);
                  let fallbackTitle = validUrl;
                  try {
                    fallbackTitle = new URL(validUrl).hostname.replace(/^www\./, '');
                  } catch {
                    // keep raw url
                  }
                  sources.push({
                    title: (ann.title || fallbackTitle).slice(0, 120),
                    url: validUrl,
                  });
                }
              }
            }
          }
        }
      }
    }

    const spokenReply = summary.length > 320 ? `${summary.slice(0, 315).trim()}...` : summary;
    const fallbackUrl =
      safeBrowseUrl ||
      `https://www.google.com/search?q=${encodeURIComponent(cleanQuery)}`;

    emitSystemEvent('task_complete', {
      severity: 'info',
      title: 'Web search finished',
      message: `Gathered ${sources.slice(0, 8).length} source(s) for "${(cleanQuery || safeBrowseUrl || '').slice(0, 80)}".`,
      source: 'byte-search',
      meta: { sourceCount: sources.slice(0, 8).length },
    });

    return res.json({
      query: cleanQuery || safeBrowseUrl || '',
      summary,
      spokenReply,
      sources: sources.slice(0, 8),
      fallbackUrl,
      searchedAt: new Date().toISOString(),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Web search failed.';
    console.error('[/api/agent/search] Error:', err);
    return res.status(500).json({ error: message });
  }
});

// ============================================================
// 2. Open & Work With Apps: POST /api/agent/app
// ============================================================
const ALLOWED_APPS = {
  browser: {
    label: 'Web Browser',
    kind: 'desktop',
    description: 'Open a safe https:// link in your default browser or a new tab.',
    defaultUrl: 'https://developer.mozilla.org/',
  },
  editor: {
    label: 'Code Editor',
    kind: 'desktop',
    description: 'Open the project in your code editor or switch to built-in Code Files.',
    fallbackTab: 'workspace',
  },
  terminal: {
    label: 'Terminal',
    kind: 'desktop',
    description: 'Prepare terminal access or switch to the built-in Tasks & Terminal panel.',
    fallbackTab: 'workspace',
  },
  calculator: {
    label: 'Calculator',
    kind: 'desktop',
    description: 'Request launching the desktop calculator app (browser-safe notice if remote).',
  },
  builder: {
    label: 'Builder / Preview',
    kind: 'builtin',
    description: 'Open the built-in live Builder / Preview panel.',
    fallbackTab: 'workspace',
  },
  simulator: {
    label: 'Android Simulator',
    kind: 'builtin',
    description: 'Open the built-in Android phone simulator.',
    fallbackTab: 'simulator',
  },
  codebase: {
    label: 'Codebase Explorer',
    kind: 'builtin',
    description: 'Open the built-in Android codebase explorer.',
    fallbackTab: 'codebase',
  },
  architecture: {
    label: 'Architecture View',
    kind: 'builtin',
    description: 'Open the built-in architecture overview.',
    fallbackTab: 'architecture',
  },
  debug: {
    label: 'Debug Console',
    kind: 'builtin',
    description: 'Open the built-in Accessibility Debug console.',
    fallbackTab: 'debug',
  },
} as const;

type AllowedAppId = keyof typeof ALLOWED_APPS;

app.post('/api/agent/app', async (req, res) => {
  try {
    const body = (req.body ?? {}) as {
      appId?: unknown;
      url?: unknown;
      confirm?: unknown;
    };

    const appId = typeof body.appId === 'string' ? body.appId.trim().toLowerCase() : '';
    const confirmed = body.confirm === true;
    const requestedUrl = body.url ? sanitizeHttpUrl(body.url) : null;

    if (body.url && !requestedUrl) {
      return res.status(400).json({
        status: 'blocked',
        summary: 'Blocked unsafe URL scheme. Only http:// and https:// URLs are allowed.',
        spokenReply: 'I blocked that link because only safe web addresses are permitted.',
        logs: ['[allowlist] Rejected non-http/https URL.'],
        requiresConfirmation: false,
      });
    }

    if (!Object.prototype.hasOwnProperty.call(ALLOWED_APPS, appId)) {
      return res.status(400).json({
        status: 'blocked',
        summary: `App "${appId || '(empty)'}" is not on the allowlist.`,
        spokenReply: 'I blocked that app request because it is not on my allowlist.',
        logs: [`[allowlist] Allowed apps: ${Object.keys(ALLOWED_APPS).join(', ')}`],
        requiresConfirmation: false,
      });
    }

    const validId = appId as AllowedAppId;
    const meta = ALLOWED_APPS[validId];
    const fallbackUrl =
      validId === 'browser' ? requestedUrl || ALLOWED_APPS.browser.defaultUrl : requestedUrl;
    const fallbackTab = 'fallbackTab' in meta ? meta.fallbackTab : undefined;

    if (meta.kind === 'builtin') {
      return res.json({
        status: 'executed',
        appId: validId,
        appLabel: meta.label,
        mode: 'builtin_panel',
        targetTab: fallbackTab,
        summary: `Opened built-in ${meta.label}.`,
        spokenReply: `Opening ${meta.label} now.`,
        logs: [`[app] Switched to built-in panel: ${meta.label}`],
        requiresConfirmation: false,
      });
    }

    if (!confirmed) {
      return res.json({
        status: 'confirmation_required',
        appId: validId,
        appLabel: meta.label,
        mode: 'desktop_bridge',
        fallbackUrl,
        targetTab: fallbackTab,
        summary: `Approval required before opening ${meta.label}. ${meta.description}`,
        spokenReply: `Please approve opening ${meta.label} before I launch it.`,
        logs: [
          `[safety-gate] Desktop app "${meta.label}" requires confirmation (confirm: true).`,
          fallbackUrl ? `[fallback-url] ${fallbackUrl}` : '[fallback] Browser-safe workspace panel',
        ],
        requiresConfirmation: true,
      });
    }

    // Confirmed: report honest runtime mode (never spawn arbitrary desktop shells in headless cloud host)
    return res.json({
      status: 'executed',
      appId: validId,
      appLabel: meta.label,
      mode: 'browser_fallback',
      fallbackUrl: fallbackUrl || undefined,
      targetTab: fallbackTab,
      summary:
        validId === 'browser'
          ? `${meta.label} link prepared. Use the safe link button to open in a new tab.`
          : `${meta.label} desktop bridge is unavailable in this browser container; switched to the safe workspace fallback.`,
      spokenReply:
        validId === 'browser'
          ? `Your link is ready in the ${meta.label} card.`
          : `I cannot launch the native ${meta.label} from a browser container, so I opened the safe workspace fallback instead.`,
      logs: [
        `[app] Confirmed request for "${meta.label}".`,
        `[bridge] Headless browser container detected — using browser-safe fallback.`,
        ...(fallbackUrl ? [`[url] ${fallbackUrl}`] : []),
      ],
      requiresConfirmation: false,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'App bridge request failed.';
    console.error('[/api/agent/app] Error:', err);
    return res.status(500).json({ error: message });
  }
});

// ============================================================
// 3. PC / Workspace Update Checker: POST /api/agent/updates
// ============================================================
app.post('/api/agent/updates', async (req, res) => {
  try {
    const body = (req.body ?? {}) as { action?: unknown; confirm?: unknown };
    const action = body.action === 'apply' ? 'apply' : 'check';
    const confirmed = body.confirm === true;

    const pkgPath = path.resolve(__dirname, 'package.json');
    let pkgName = 'workspace';
    let dependencies: Record<string, string> = {};
    let devDependencies: Record<string, string> = {};

    if (fs.existsSync(pkgPath)) {
      const parsedPkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
        name?: string;
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      pkgName = parsedPkg.name || pkgName;
      dependencies = parsedPkg.dependencies || {};
      devDependencies = parsedPkg.devDependencies || {};
    }

    const totalDeps = Object.keys(dependencies).length + Object.keys(devDependencies).length;
    const realBase = ensureSandboxDir();
    const sandboxFiles = collectSandboxFiles(BYTE_WORKSPACE_DIR, realBase);

    if (action === 'apply' && !confirmed) {
      return res.json({
        status: 'confirmation_required',
        requiresConfirmation: true,
        summary: 'Approval required before running a package upgrade preview.',
        spokenReply:
          'Please approve before I check and preview package upgrades for your workspace.',
        logs: [
          '[safety-gate] Package upgrades require explicit user confirmation (confirm: true).',
          `[workspace] ${pkgName} • ${totalDeps} dependencies tracked.`,
        ],
        outdated: [],
        totalDeps,
        sandboxFileCount: sandboxFiles.length,
        nodeVersion: process.version,
      });
    }

    if (action === 'apply' && confirmed) {
      let stdout = '';
      let dryRunNote = 'Executed safe npm update --dry-run preview.';
      try {
        const result = await execFileAsync('npm', ['update', '--dry-run'], {
          cwd: __dirname,
          timeout: 12000,
          shell: false,
        });
        stdout = (result.stdout || result.stderr || '').trim();
      } catch (e: unknown) {
        const errObj = e as { stdout?: string; stderr?: string; message?: string };
        stdout = (errObj.stdout || errObj.stderr || errObj.message || 'Dry-run unavailable.').trim();
        dryRunNote = 'npm update --dry-run reported a notice; no packages were mutated.';
      }

      emitSystemEvent('task_complete', {
        severity: 'info',
        title: 'Upgrade preview finished',
        message: dryRunNote,
        source: 'byte-updates',
        meta: { action: 'apply', totalDeps },
      });

      return res.json({
        status: 'executed',
        requiresConfirmation: false,
        summary: `${dryRunNote} Review the terminal log before updating lockfiles.`,
        spokenReply: 'I finished a safe dry-run upgrade preview. No files were overwritten.',
        logs: [
          '[updates] npm update --dry-run (safe preview)',
          ...stdout.split('\n').slice(0, 25),
        ],
        outdated: [],
        totalDeps,
        sandboxFileCount: sandboxFiles.length,
        nodeVersion: process.version,
      });
    }

    // Read-only outdated check
    let outdated: Array<{
      name: string;
      current: string;
      wanted: string;
      latest: string;
    }> = [];
    let checkStatus: 'checked' | 'registry_offline' = 'checked';

    try {
      const result = await execFileAsync('npm', ['outdated', '--json'], {
        cwd: __dirname,
        timeout: 7000,
        shell: false,
      });
      const rawJson = (result.stdout || '').trim();
      if (rawJson) {
        const parsed = JSON.parse(rawJson) as Record<
          string,
          { current?: string; wanted?: string; latest?: string }
        >;
        outdated = Object.entries(parsed).map(([name, info]) => ({
          name,
          current: info.current || '—',
          wanted: info.wanted || '—',
          latest: info.latest || '—',
        }));
      }
    } catch (e: unknown) {
      // npm outdated exits with status 1 when outdated packages exist!
      const errObj = e as { stdout?: string };
      const maybeJson = (errObj.stdout || '').trim();
      if (maybeJson.startsWith('{')) {
        try {
          const parsed = JSON.parse(maybeJson) as Record<
            string,
            { current?: string; wanted?: string; latest?: string }
          >;
          outdated = Object.entries(parsed).map(([name, info]) => ({
            name,
            current: info.current || '—',
            wanted: info.wanted || '—',
            latest: info.latest || '—',
          }));
        } catch {
          checkStatus = 'registry_offline';
        }
      } else {
        checkStatus = 'registry_offline';
      }
    }

    const summary =
      checkStatus === 'registry_offline'
        ? `Inspected ${totalDeps} packages in ${pkgName} (Node ${process.version}). Live registry check was unavailable.`
        : outdated.length === 0
          ? `All ${totalDeps} packages in ${pkgName} appear up to date (Node ${process.version}).`
          : `Found ${outdated.length} outdated package${outdated.length === 1 ? '' : 's'} out of ${totalDeps} in ${pkgName}.`;

    const spokenReply =
      checkStatus === 'registry_offline'
        ? `I checked your ${totalDeps} project packages locally, though the package registry could not be reached right now.`
        : outdated.length === 0
          ? `Good news. All ${totalDeps} packages in your workspace look up to date.`
          : `I found ${outdated.length} outdated ${outdated.length === 1 ? 'package' : 'packages'}. Approve if you want to preview upgrades.`;

    emitSystemEvent('task_complete', {
      severity: outdated.length > 0 ? 'warning' : 'info',
      title: 'Update check complete',
      message: summary,
      source: 'byte-updates',
      meta: { checkStatus, outdatedCount: outdated.length, totalDeps },
    });

    return res.json({
      status: 'executed',
      checkStatus,
      requiresConfirmation: false,
      summary,
      spokenReply,
      outdated,
      totalDeps,
      sandboxFileCount: sandboxFiles.length,
      nodeVersion: process.version,
      checkedAt: new Date().toISOString(),
      logs: [
        `[updates] Workspace: ${pkgName} • Node ${process.version}`,
        `[updates] Dependencies tracked: ${totalDeps} • Sandbox files: ${sandboxFiles.length}`,
        ...(checkStatus === 'registry_offline'
          ? ['[updates] npm registry check timed out or is offline.']
          : outdated.length === 0
            ? ['[updates] 0 outdated packages reported.']
            : outdated.slice(0, 15).map((p) => `  - ${p.name}: ${p.current} -> ${p.latest}`)),
      ],
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Update check failed.';
    console.error('[/api/agent/updates] Error:', err);
    return res.status(500).json({ error: message });
  }
});

// ============================================================
// 4. Auto-Fix / Self-Healing Patch Endpoint: POST /api/agent/autofix
// ============================================================
const AUTOFIX_SYSTEM_INSTRUCTION = `You are Bytes' self-healing senior debugging engine.
Given an exact runtime, syntax, or build error log and the offending code snippet/HTML document, produce the SMALLEST safe fix that resolves the root cause without stripping working features or adding unnecessary dependencies.
Return strictly structured JSON matching the response schema.`;

app.post('/api/agent/autofix', async (req, res) => {
  try {
    const { errorLog, code, fileName, attempt } = (req.body ?? {}) as {
      errorLog?: unknown;
      code?: unknown;
      fileName?: unknown;
      attempt?: unknown;
    };

    const cleanError = typeof errorLog === 'string' ? errorLog.trim().slice(0, 4000) : '';
    const cleanCode = typeof code === 'string' ? code.slice(0, 50000) : '';
    const cleanFile = typeof fileName === 'string' ? fileName.slice(0, 120) : 'preview.html';
    const attemptNum = typeof attempt === 'number' ? attempt : 1;

    if (!cleanError || !cleanCode) {
      return res.status(400).json({ error: 'Both errorLog and code are required for auto-fix.' });
    }

    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to enable auto-fix.',
      });
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      system_instruction: AUTOFIX_SYSTEM_INSTRUCTION,
      input: [
        `File: ${cleanFile}`,
        `Auto-fix attempt: ${attemptNum} of 2`,
        '',
        'Exact error log:',
        cleanError,
        '',
        'Current code:',
        cleanCode,
      ].join('\n'),
      store: false,
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            diagnosis: {
              type: 'string',
              description: 'Concise 1-sentence root cause.',
            },
            explanation: {
              type: 'string',
              description: 'Brief plain-language description of the minimal patch applied.',
            },
            spokenReply: {
              type: 'string',
              description: 'Short spoken confirmation for TTS once the fix is applied.',
            },
            fixedCode: {
              type: 'string',
              description: 'The complete patched code/HTML document ready to apply.',
            },
          },
          required: ['diagnosis', 'explanation', 'spokenReply', 'fixedCode'],
        },
      },
    });

    const raw = (interaction.output_text ?? '{}').trim();
    const parsed = JSON.parse(raw);
    emitSystemEvent('task_complete', {
      severity: 'info',
      title: 'Auto-fix patch ready',
      message:
        typeof parsed.diagnosis === 'string' && parsed.diagnosis.trim()
          ? parsed.diagnosis.trim().slice(0, 180)
          : `Generated patch for ${cleanFile}.`,
      source: 'byte-autofix',
      meta: { fileName: cleanFile, attempt: attemptNum },
    });
    return res.json(parsed);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Auto-fix patch generation failed.';
    console.error('[/api/agent/autofix] Error:', err);
    return res.status(500).json({ error: message });
  }
});

const ARTIFACT_ALLOWED_EXTS = new Set([
  '.html',
  '.htm',
  '.css',
  '.js',
  '.mjs',
  '.cjs',
  '.ts',
  '.tsx',
  '.jsx',
  '.json',
  '.md',
  '.txt',
  '.sql',
  '.csv',
  '.svg',
  '.xml',
  '.yaml',
  '.yml',
  '.py',
  '.sh',
]);

function sanitizeDesktopFolderName(raw: unknown): string {
  const input = typeof raw === 'string' ? raw : '';
  const stripped = input
    .replace(/\0/g, '')
    .replace(/\.{2,}/g, '-')
    .replace(/[\\/]+/g, '-')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, 60);

  if (stripped.length >= 2) {
    return stripped;
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  return `byte-project-${stamp}`;
}

function sanitizeArtifactFileName(raw: unknown, index: number): string {
  const input = typeof raw === 'string' ? raw : '';
  const base = path.basename(input.replace(/\0/g, '').replace(/\\/g, '/'));
  const cleaned = base
    .replace(/\.{2,}/g, '.')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^\.+/, '')
    .slice(0, 96);

  if (!cleaned) {
    return `artifact-${index + 1}.txt`;
  }

  const ext = path.extname(cleaned).toLowerCase();
  if (!ext || !ARTIFACT_ALLOWED_EXTS.has(ext)) {
    return `${cleaned}.txt`;
  }
  return cleaned;
}

function ensureWritableFolder(primaryDir: string, fallbackDir: string): {
  folderPath: string;
  usedFallback: boolean;
} {
  try {
    const resolvedPrimary = path.resolve(primaryDir);
    fs.mkdirSync(resolvedPrimary, { recursive: true });
    fs.accessSync(resolvedPrimary, fs.constants.W_OK);
    return { folderPath: resolvedPrimary, usedFallback: false };
  } catch {
    const resolvedFallback = path.resolve(fallbackDir);
    fs.mkdirSync(resolvedFallback, { recursive: true });
    fs.accessSync(resolvedFallback, fs.constants.W_OK);
    return { folderPath: resolvedFallback, usedFallback: true };
  }
}

app.post('/api/agent/create-desktop-folder', (req, res) => {
  try {
    const body = (req.body ?? {}) as {
      folderName?: unknown;
      prompt?: unknown;
      summary?: unknown;
      taskType?: unknown;
      files?: unknown;
    };

    const safeFolderName = sanitizeDesktopFolderName(body.folderName);
    const desktopRoot = path.resolve(path.join(os.homedir(), 'Desktop'));
    const fallbackRoot = path.resolve(path.join(process.cwd(), 'Byte-Desktop-Output'));

    const candidatePrimary = path.resolve(desktopRoot, safeFolderName);
    const candidateFallback = path.resolve(fallbackRoot, safeFolderName);

    // Strictly guarantee containment inside Desktop or Byte-Desktop-Output root
    if (
      !candidatePrimary.startsWith(desktopRoot + path.sep) ||
      !candidateFallback.startsWith(fallbackRoot + path.sep)
    ) {
      return res.status(400).json({
        success: false,
        error: 'Invalid folder name.',
      });
    }

    const { folderPath, usedFallback } = ensureWritableFolder(
      candidatePrimary,
      candidateFallback
    );

    const rawFiles = Array.isArray(body.files) ? body.files.slice(0, 30) : [];
    const filesCreated: string[] = [];
    const usedNames = new Set<string>();
    const MAX_FILE_BYTES = 512 * 1024;

    for (let i = 0; i < rawFiles.length; i += 1) {
      const entry = rawFiles[i] as { name?: unknown; content?: unknown } | null;
      if (!entry || typeof entry !== 'object') continue;
      const content = typeof entry.content === 'string' ? entry.content : '';
      if (Buffer.byteLength(content, 'utf8') > MAX_FILE_BYTES) {
        return res.status(413).json({
          success: false,
          error: 'One of the generated files exceeds the 512 KB size limit.',
        });
      }

      let safeName = sanitizeArtifactFileName(entry.name, i);
      if (safeName.toUpperCase() === 'TASK_SUMMARY.MD') {
        safeName = `user-${safeName}`;
      }
      if (usedNames.has(safeName)) {
        const ext = path.extname(safeName);
        const stem = safeName.slice(0, safeName.length - ext.length);
        safeName = `${stem}-${i + 1}${ext}`;
      }

      const targetFile = path.resolve(folderPath, safeName);
      if (!targetFile.startsWith(folderPath + path.sep)) {
        return res.status(400).json({
          success: false,
          error: 'Invalid file path detected.',
        });
      }
      if (fs.existsSync(targetFile) && fs.lstatSync(targetFile).isSymbolicLink()) {
        return res.status(400).json({
          success: false,
          error: 'Refusing to overwrite a symbolic link.',
        });
      }

      fs.writeFileSync(targetFile, content, 'utf8');
      usedNames.add(safeName);
      filesCreated.push(safeName);
    }

    const timestamp = new Date().toISOString();
    const taskType =
      typeof body.taskType === 'string' && body.taskType.trim()
        ? body.taskType.trim().slice(0, 80)
        : 'workspace-task';
    const promptText =
      typeof body.prompt === 'string' && body.prompt.trim()
        ? body.prompt.trim().slice(0, 2000)
        : 'Manual save from Byte Cyberpunk Launcher.';
    const summaryText =
      typeof body.summary === 'string' && body.summary.trim()
        ? body.summary.trim().slice(0, 2000)
        : 'Project files saved automatically by Byte.';

    const summaryLines = [
      `# Byte Task Summary`,
      '',
      `- **Folder:** \`${safeFolderName}\``,
      `- **Task Type:** ${taskType}`,
      `- **Timestamp:** ${timestamp}`,
      `- **Location:** \`${folderPath}\`${usedFallback ? ' (fallback output directory)' : ''}`,
      '',
      '## Prompt',
      '',
      promptText,
      '',
      '## Summary',
      '',
      summaryText,
      '',
      '## Files Saved',
      '',
      ...(filesCreated.length > 0
        ? filesCreated.map((name) => `- \`${name}\``)
        : ['- _(summary only)_']),
      '- `TASK_SUMMARY.md`',
      '',
    ];

    const summaryPath = path.resolve(folderPath, 'TASK_SUMMARY.md');
    if (summaryPath.startsWith(folderPath + path.sep)) {
      fs.writeFileSync(summaryPath, summaryLines.join('\n'), 'utf8');
      filesCreated.push('TASK_SUMMARY.md');
    }

    emitSystemEvent('task_complete', {
      severity: 'info',
      title: 'Desktop folder saved',
      message: `Saved ${filesCreated.length} file(s) to ${safeFolderName}${usedFallback ? ' (fallback output directory)' : ''}.`,
      source: 'desktop-output',
      meta: { folderName: safeFolderName, filesCount: filesCreated.length, usedFallback },
    });

    return res.json({
      success: true,
      folderName: safeFolderName,
      folderPath,
      usedFallback,
      filesCreated,
      spokenReply: "Task complete, sir. I've saved everything to a new folder on your Desktop.",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to create Desktop output folder.';
    console.error('[/api/agent/create-desktop-folder] Error:', err);
    return res.status(500).json({ success: false, error: message });
  }
});

// ============================================================
// 5. Real-Time PC System Watcher (SSE + Polling + Notify)
// ============================================================
type SystemEventType =
  | 'resource_alert'
  | 'desktop_file_event'
  | 'task_complete'
  | 'system_notice';

type SystemSeverity = 'info' | 'warning' | 'critical';

interface SystemWatcherEvent {
  id: string;
  type: SystemEventType;
  severity: SystemSeverity;
  title: string;
  message: string;
  source: string;
  timestamp: string;
  meta?: Record<string, string | number | boolean | null>;
}

interface SystemStatusSnapshot {
  timestamp: string;
  platform: NodeJS.Platform;
  arch: string;
  hostname: string;
  uptimeSec: number;
  cpuPercent: number;
  cpuCores: number;
  loadAvg1m: number;
  ramUsedPercent: number;
  freeRamMB: number;
  totalRamMB: number;
  diskFreeGB: number | null;
  watchedPaths: Array<{ scope: 'desktop' | 'workspace'; path: string; active: boolean }>;
  activeClients: number;
  thresholds: { cpuPercent: number; ramUsedPercent: number };
}

const SYSTEM_EVENT_BUFFER_MAX = 60;
const MAX_SSE_CLIENTS = 25;
const RESOURCE_SAMPLE_INTERVAL_MS = 5000;
const RESOURCE_ALERT_COOLDOWN_MS = 60_000;
const FILE_EVENT_DEBOUNCE_MS = 800;
const CPU_ALERT_THRESHOLD = 85;
const RAM_ALERT_THRESHOLD = 88;
const NOTIFY_RATE_WINDOW_MS = 60_000;
const NOTIFY_RATE_LIMIT = 30;
const IGNORED_WATCH_FILES = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini']);

const systemEventBuffer: SystemWatcherEvent[] = [];
const sseClients = new Set<express.Response>();
const resourceAlertTimestamps = new Map<string, number>();
const notifyTimestamps: number[] = [];
const fileWatchDebounce = new Map<string, NodeJS.Timeout>();
const fileStateSnapshots = new Map<string, Set<string>>();
const activeWatchers: fs.FSWatcher[] = [];
const watchedPathStatus: Array<{ scope: 'desktop' | 'workspace'; path: string; active: boolean }> = [];

let prevCpuTimes: { idle: number; total: number } | null = null;
let lastCpuPercent = 0;
let watcherTimer: NodeJS.Timeout | null = null;
let watcherStarted = false;

function sampleCpuTimes(): { idle: number; total: number } {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    idle += cpu.times.idle;
    total +=
      cpu.times.user +
      cpu.times.nice +
      cpu.times.sys +
      cpu.times.idle +
      cpu.times.irq;
  }
  return { idle, total };
}

function computeCpuPercent(): number {
  const current = sampleCpuTimes();
  if (!prevCpuTimes) {
    prevCpuTimes = current;
    const load1m = os.loadavg()[0] ?? 0;
    const cores = Math.max(1, os.cpus().length);
    lastCpuPercent = Math.min(100, Math.max(0, Math.round((load1m / cores) * 100)));
    return lastCpuPercent;
  }
  const idleDelta = current.idle - prevCpuTimes.idle;
  const totalDelta = current.total - prevCpuTimes.total;
  prevCpuTimes = current;
  if (totalDelta > 0) {
    lastCpuPercent = Math.min(
      100,
      Math.max(0, Math.round(((totalDelta - idleDelta) / totalDelta) * 100))
    );
  }
  return lastCpuPercent;
}

function getDiskFreeGB(): number | null {
  try {
    if (typeof fs.statfsSync === 'function') {
      const target = os.platform() === 'win32' ? os.homedir() : __dirname;
      const stats = fs.statfsSync(target);
      const freeBytes = Number(stats.bavail) * Number(stats.bsize);
      if (Number.isFinite(freeBytes) && freeBytes >= 0) {
        return Math.round((freeBytes / 1024 ** 3) * 10) / 10;
      }
    }
  } catch {
    // Restricted filesystem permissions — skip gracefully
  }
  return null;
}

function getSystemStatusSnapshot(recomputeCpu = false): SystemStatusSnapshot {
  const totalBytes = os.totalmem();
  const freeBytes = os.freemem();
  const ramUsedPercent =
    totalBytes > 0 ? Math.round(((totalBytes - freeBytes) / totalBytes) * 100) : 0;
  const cpuPercent = recomputeCpu ? computeCpuPercent() : lastCpuPercent;
  const loadAvg = os.loadavg();

  return {
    timestamp: new Date().toISOString(),
    platform: os.platform(),
    arch: os.arch(),
    hostname: os.hostname(),
    uptimeSec: Math.round(os.uptime()),
    cpuPercent,
    cpuCores: Math.max(1, os.cpus().length),
    loadAvg1m: Math.round((loadAvg[0] ?? 0) * 100) / 100,
    ramUsedPercent,
    freeRamMB: Math.round(freeBytes / (1024 * 1024)),
    totalRamMB: Math.round(totalBytes / (1024 * 1024)),
    diskFreeGB: getDiskFreeGB(),
    watchedPaths: [...watchedPathStatus],
    activeClients: sseClients.size,
    thresholds: {
      cpuPercent: CPU_ALERT_THRESHOLD,
      ramUsedPercent: RAM_ALERT_THRESHOLD,
    },
  };
}

function sanitizePlainText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function emitSystemEvent(
  type: SystemEventType,
  input: {
    severity?: SystemSeverity;
    title: string;
    message: string;
    source?: string;
    meta?: Record<string, string | number | boolean | null>;
  }
): SystemWatcherEvent {
  const event: SystemWatcherEvent = {
    id: randomUUID(),
    type,
    severity: input.severity ?? 'info',
    title: sanitizePlainText(input.title, 120) || 'System Event',
    message: sanitizePlainText(input.message, 400),
    source: sanitizePlainText(input.source, 60) || 'system-watcher',
    timestamp: new Date().toISOString(),
    ...(input.meta ? { meta: input.meta } : {}),
  };

  systemEventBuffer.push(event);
  if (systemEventBuffer.length > SYSTEM_EVENT_BUFFER_MAX) {
    systemEventBuffer.splice(0, systemEventBuffer.length - SYSTEM_EVENT_BUFFER_MAX);
  }

  const payload = `event: ${event.type}\nid: ${event.id}\ndata: ${JSON.stringify(event)}\n\n`;
  for (const client of sseClients) {
    try {
      if (client.writableEnded || client.destroyed) {
        sseClients.delete(client);
        continue;
      }
      client.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
  return event;
}

function checkResourceThresholds() {
  const snap = getSystemStatusSnapshot(true);
  const now = Date.now();

  if (snap.cpuPercent >= CPU_ALERT_THRESHOLD) {
    const last = resourceAlertTimestamps.get('cpu_high') ?? 0;
    if (now - last >= RESOURCE_ALERT_COOLDOWN_MS) {
      resourceAlertTimestamps.set('cpu_high', now);
      emitSystemEvent('resource_alert', {
        severity: snap.cpuPercent >= 95 ? 'critical' : 'warning',
        title: `High CPU load (${snap.cpuPercent}%)`,
        message: `CPU usage is at ${snap.cpuPercent}% across ${snap.cpuCores} core(s) (1m load ${snap.loadAvg1m}).`,
        source: 'resource-monitor',
        meta: { metric: 'cpu', percent: snap.cpuPercent, threshold: CPU_ALERT_THRESHOLD },
      });
    }
  }

  if (snap.ramUsedPercent >= RAM_ALERT_THRESHOLD) {
    const last = resourceAlertTimestamps.get('ram_low') ?? 0;
    if (now - last >= RESOURCE_ALERT_COOLDOWN_MS) {
      resourceAlertTimestamps.set('ram_low', now);
      const freePercent = Math.max(0, 100 - snap.ramUsedPercent);
      emitSystemEvent('resource_alert', {
        severity: snap.ramUsedPercent >= 95 ? 'critical' : 'warning',
        title: `Low free RAM (${freePercent}% free)`,
        message: `Memory usage is at ${snap.ramUsedPercent}% (${snap.freeRamMB} MB free of ${snap.totalRamMB} MB).`,
        source: 'resource-monitor',
        meta: {
          metric: 'ram',
          usedPercent: snap.ramUsedPercent,
          freePercent,
          freeRamMB: snap.freeRamMB,
        },
      });
    }
  }
}

function snapshotDirEntries(dirPath: string): Set<string> {
  const entries = new Set<string>();
  try {
    for (const name of fs.readdirSync(dirPath)) {
      if (IGNORED_WATCH_FILES.has(name)) continue;
      entries.add(name);
    }
  } catch {
    // Directory unreadable or missing
  }
  return entries;
}

function registerDirectoryWatcher(scope: 'desktop' | 'workspace', dirPath: string) {
  const resolved = path.resolve(dirPath);
  if (!fs.existsSync(resolved)) {
    if (scope === 'workspace') {
      try {
        fs.mkdirSync(resolved, { recursive: true });
      } catch {
        watchedPathStatus.push({ scope, path: resolved, active: false });
        return;
      }
    } else {
      watchedPathStatus.push({ scope, path: resolved, active: false });
      return;
    }
  }

  fileStateSnapshots.set(scope, snapshotDirEntries(resolved));

  try {
    const watcher = fs.watch(resolved, { persistent: false }, (_eventType, rawFilename) => {
      const filename =
        typeof rawFilename === 'string'
          ? sanitizePlainText(path.basename(rawFilename), 140)
          : '';
      if (!filename || IGNORED_WATCH_FILES.has(filename)) return;
      if (filename.startsWith('~$') || filename.endsWith('.crdownload')) return;

      const debounceKey = `${scope}:${filename}`;
      const existingTimer = fileWatchDebounce.get(debounceKey);
      if (existingTimer) clearTimeout(existingTimer);

      const timer = setTimeout(() => {
        fileWatchDebounce.delete(debounceKey);
        const known = fileStateSnapshots.get(scope) ?? new Set<string>();
        const target = path.resolve(resolved, filename);
        if (!target.startsWith(resolved + path.sep)) return;

        let existsNow = false;
        let isDirectory = false;
        try {
          const stat = fs.lstatSync(target);
          if (stat.isSymbolicLink()) return;
          existsNow = true;
          isDirectory = stat.isDirectory();
        } catch {
          existsNow = false;
        }

        let change: 'created' | 'modified' | 'removed' = 'modified';
        if (existsNow && !known.has(filename)) {
          change = 'created';
          known.add(filename);
        } else if (!existsNow && known.has(filename)) {
          change = 'removed';
          known.delete(filename);
        } else if (!existsNow) {
          change = 'removed';
        }
        fileStateSnapshots.set(scope, known);

        const label = scope === 'desktop' ? 'Desktop' : 'Workspace';
        const kindLabel = isDirectory ? 'folder' : 'file';
        emitSystemEvent('desktop_file_event', {
          severity: 'info',
          title: `${label} ${kindLabel} ${change}`,
          message: `"${filename}" was ${change} in ${label}.`,
          source: `${scope}-watcher`,
          meta: {
            scope,
            change,
            name: filename,
            isDirectory,
          },
        });
      }, FILE_EVENT_DEBOUNCE_MS);

      fileWatchDebounce.set(debounceKey, timer);
    });

    watcher.on('error', () => {
      const item = watchedPathStatus.find((w) => w.scope === scope);
      if (item) item.active = false;
    });

    activeWatchers.push(watcher);
    watchedPathStatus.push({ scope, path: resolved, active: true });
  } catch {
    watchedPathStatus.push({ scope, path: resolved, active: false });
  }
}

function startSystemWatcher() {
  if (watcherStarted) return;
  watcherStarted = true;

  prevCpuTimes = sampleCpuTimes();
  computeCpuPercent();

  const desktopDir = path.join(os.homedir(), 'Desktop');
  registerDirectoryWatcher('desktop', desktopDir);
  registerDirectoryWatcher('workspace', BYTE_WORKSPACE_DIR);

  watcherTimer = setInterval(() => {
    try {
      checkResourceThresholds();
    } catch {
      // Never crash the server from background resource polling
    }
  }, RESOURCE_SAMPLE_INTERVAL_MS);
  watcherTimer.unref?.();
}

function stopSystemWatcher() {
  if (watcherTimer) {
    clearInterval(watcherTimer);
    watcherTimer = null;
  }
  for (const timer of fileWatchDebounce.values()) {
    clearTimeout(timer);
  }
  fileWatchDebounce.clear();
  for (const watcher of activeWatchers) {
    try {
      watcher.close();
    } catch {
      // Ignore close failures
    }
  }
  activeWatchers.length = 0;
  for (const client of sseClients) {
    try {
      client.end();
    } catch {
      // Ignore close failures
    }
  }
  sseClients.clear();
}

app.get('/api/system/status', (_req, res) => {
  try {
    const status = getSystemStatusSnapshot(false);
    return res.json({
      status,
      recentEvents: systemEventBuffer.slice(-25),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to read system status.';
    return res.status(500).json({ error: message });
  }
});

app.get('/api/system/events', (req, res) => {
  if (sseClients.size >= MAX_SSE_CLIENTS) {
    return res.status(503).json({ error: 'Too many active system event streams.' });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  sseClients.add(res);

  const initPayload = {
    status: getSystemStatusSnapshot(false),
    recentEvents: systemEventBuffer.slice(-25),
  };
  res.write(`event: init\ndata: ${JSON.stringify(initPayload)}\n\n`);

  const keepAlive = setInterval(() => {
    try {
      if (res.writableEnded || res.destroyed) {
        clearInterval(keepAlive);
        sseClients.delete(res);
        return;
      }
      const heartbeat = getSystemStatusSnapshot(false);
      res.write(`event: heartbeat\ndata: ${JSON.stringify(heartbeat)}\n\n`);
    } catch {
      clearInterval(keepAlive);
      sseClients.delete(res);
    }
  }, 15_000);

  req.on('close', () => {
    clearInterval(keepAlive);
    sseClients.delete(res);
  });
});

app.post('/api/system/notify', (req, res) => {
  try {
    const now = Date.now();
    while (notifyTimestamps.length > 0 && now - notifyTimestamps[0] > NOTIFY_RATE_WINDOW_MS) {
      notifyTimestamps.shift();
    }
    if (notifyTimestamps.length >= NOTIFY_RATE_LIMIT) {
      return res.status(429).json({ error: 'Rate limit exceeded for system notices.' });
    }
    notifyTimestamps.push(now);

    const body = (req.body ?? {}) as {
      title?: unknown;
      message?: unknown;
      severity?: unknown;
      source?: unknown;
    };

    const message = sanitizePlainText(body.message, 400);
    if (!message) {
      return res.status(400).json({ error: 'A non-empty message string is required.' });
    }

    const title = sanitizePlainText(body.title, 120) || 'External System Notice';
    const source = sanitizePlainText(body.source, 60) || 'external-script';
    const rawSeverity = typeof body.severity === 'string' ? body.severity.trim().toLowerCase() : 'info';
    const severity: SystemSeverity =
      rawSeverity === 'critical' || rawSeverity === 'warning' ? rawSeverity : 'info';

    const event = emitSystemEvent('system_notice', {
      severity,
      title,
      message,
      source,
    });

    return res.status(201).json({ ok: true, event });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to broadcast system notice.';
    return res.status(500).json({ error: message });
  }
});

async function startServer() {
  startSystemWatcher();

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`VoiceAgent Studio server running on http://0.0.0.0:${PORT}`);
  });

  const handleShutdown = () => {
    stopSystemWatcher();
    server.close(() => process.exit(0));
  };
  process.once('SIGINT', handleShutdown);
  process.once('SIGTERM', handleShutdown);
}

startServer();
