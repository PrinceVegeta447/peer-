import { useCallback, useEffect, useRef, useState } from "react";
import { basicSetup } from "codemirror";
import { Compartment, EditorState, Annotation, type Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { oneDark } from "@codemirror/theme-one-dark";
import { cpp } from "@codemirror/lang-cpp";
import { css } from "@codemirror/lang-css";
import { html } from "@codemirror/lang-html";
import { java } from "@codemirror/lang-java";
import { javascript } from "@codemirror/lang-javascript";
import { json } from "@codemirror/lang-json";
import { markdown } from "@codemirror/lang-markdown";
import { python } from "@codemirror/lang-python";
import { sql } from "@codemirror/lang-sql";
import {
  Check,
  Code2,
  Copy,
  Download,
  Minus,
  Moon,
  Plus,
  RotateCcw,
  Sun,
  WrapText,
} from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";

type LanguageId =
  | "python"
  | "javascript"
  | "typescript"
  | "cpp"
  | "java"
  | "html"
  | "css"
  | "sql"
  | "json"
  | "markdown";

interface LanguageConfig {
  id: LanguageId;
  label: string;
  ext: string;
  extension: () => Extension;
  template: string;
}

const LANGUAGES: LanguageConfig[] = [
  {
    id: "python",
    label: "Python",
    ext: "py",
    extension: () => python(),
    template: `# PeerLoop Collaborative Session\ndef two_sum(nums: list[int], target: int) -> list[int]:\n    seen = {}\n    for i, n in enumerate(nums):\n        diff = target - n\n        if diff in seen:\n            return [seen[diff], i]\n        seen[n] = i\n    return []\n\nprint(two_sum([2, 7, 11, 15], 9))\n`,
  },
  {
    id: "javascript",
    label: "JavaScript",
    ext: "js",
    extension: () => javascript({ jsx: true }),
    template: `// PeerLoop Collaborative Session\nfunction greet(name) {\n  return \`Hey \${name}, ready to learn together?\`;\n}\n\nconsole.log(greet("Peer"));\n`,
  },
  {
    id: "typescript",
    label: "TypeScript",
    ext: "ts",
    extension: () => javascript({ typescript: true, jsx: true }),
    template: `// PeerLoop Collaborative Session\ninterface LearningGoal {\n  skill: string;\n  hoursPerWeek: number;\n}\n\nconst goal: LearningGoal = {\n  skill: "System Design",\n  hoursPerWeek: 4,\n};\n\nconsole.log(goal);\n`,
  },
  {
    id: "cpp",
    label: "C++",
    ext: "cpp",
    extension: () => cpp(),
    template: `// PeerLoop Collaborative Session\n#include <iostream>\n#include <vector>\n\nint main() {\n    std::vector<int> nums = {1, 2, 3, 4};\n    int sum = 0;\n    for (int n : nums) sum += n;\n    std::cout << "Sum: " << sum << std::endl;\n    return 0;\n}\n`,
  },
  {
    id: "java",
    label: "Java",
    ext: "java",
    extension: () => java(),
    template: `// PeerLoop Collaborative Session\npublic class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello from PeerLoop!");\n    }\n}\n`,
  },
  {
    id: "html",
    label: "HTML",
    ext: "html",
    extension: () => html(),
    template: `<!DOCTYPE html>\n<html lang="en">\n  <head>\n    <meta charset="UTF-8" />\n    <title>PeerLoop Practice</title>\n  </head>\n  <body>\n    <h1>Hello, PeerLoop!</h1>\n  </body>\n</html>\n`,
  },
  {
    id: "css",
    label: "CSS",
    ext: "css",
    extension: () => css(),
    template: `/* PeerLoop Collaborative Session */\n.card {\n  display: grid;\n  gap: 0.75rem;\n  padding: 1.5rem;\n  border-radius: 1rem;\n  background: #121620;\n  color: #f8fafc;\n}\n`,
  },
  {
    id: "sql",
    label: "SQL",
    ext: "sql",
    extension: () => sql(),
    template: `-- PeerLoop Collaborative Session\nSELECT\n  p.full_name,\n  p.total_xp,\n  p.sessions_completed\nFROM profiles p\nORDER BY p.total_xp DESC\nLIMIT 10;\n`,
  },
  {
    id: "json",
    label: "JSON",
    ext: "json",
    extension: () => json(),
    template: `{\n  "platform": "PeerLoop",\n  "mode": "skill-exchange",\n  "topics": ["Algorithms", "UI/UX", "System Design"]\n}\n`,
  },
  {
    id: "markdown",
    label: "Markdown",
    ext: "md",
    extension: () => markdown(),
    template: `# Session Notes\n\n## Key Concepts\n- \n\n## Action Items\n- [ ] \n`,
  },
];

const DEFAULT_LANGUAGE: LanguageId = "python";
const remoteChangeAnnotation = Annotation.define<boolean>();

function getLanguageConfig(id: string): LanguageConfig {
  return LANGUAGES.find((l) => l.id === id) ?? LANGUAGES[0];
}

function buildLightTheme(fontSize: number): Extension {
  return EditorView.theme({
    "&": {
      backgroundColor: "#ffffff",
      color: "#0f172a",
      height: "100%",
      fontSize: `${fontSize}px`,
    },
    ".cm-scroller": {
      fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
      lineHeight: "1.6",
    },
    ".cm-gutters": {
      backgroundColor: "#f8fafc",
      color: "#94a3b8",
      borderRight: "1px solid #e2e8f0",
    },
    ".cm-activeLine": { backgroundColor: "#f1f5f9" },
    ".cm-activeLineGutter": { backgroundColor: "#e2e8f0", color: "#334155" },
  });
}

function buildDarkTheme(fontSize: number): Extension {
  return [
    oneDark,
    EditorView.theme({
      "&": {
        backgroundColor: "#0c101a",
        height: "100%",
        fontSize: `${fontSize}px`,
      },
      ".cm-scroller": {
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
        lineHeight: "1.6",
      },
      ".cm-gutters": {
        backgroundColor: "#0a0d15",
        borderRight: "1px solid rgba(255,255,255,0.08)",
      },
      ".cm-activeLine": { backgroundColor: "rgba(99, 102, 241, 0.08)" },
      ".cm-activeLineGutter": { backgroundColor: "rgba(99, 102, 241, 0.14)" },
    }),
  ];
}

function computeMinimalChange(prev: string, next: string) {
  let start = 0;
  const minLen = Math.min(prev.length, next.length);
  while (start < minLen && prev.charCodeAt(start) === next.charCodeAt(start)) {
    start++;
  }
  let prevEnd = prev.length;
  let nextEnd = next.length;
  while (
    prevEnd > start &&
    nextEnd > start &&
    prev.charCodeAt(prevEnd - 1) === next.charCodeAt(nextEnd - 1)
  ) {
    prevEnd--;
    nextEnd--;
  }
  return { from: start, to: prevEnd, insert: next.slice(start, nextEnd) };
}

interface StoredEditorState {
  code: string;
  language: LanguageId;
  updatedAt: number;
}

interface CollaborativeCodeEditorProps {
  sessionId: string;
  displayName?: string;
}

export function CollaborativeCodeEditor({ sessionId, displayName }: CollaborativeCodeEditorProps) {
  const userId = useAuthStore((s) => s.profile?.id || s.supabaseUser?.id || "local");
  const fullName = useAuthStore((s) => s.profile?.full_name || "");
  const authorName = displayName || fullName || "Peer";

  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const channelRef = useRef<ReturnType<NonNullable<typeof supabase>["channel"]> | null>(null);
  const broadcastTimerRef = useRef<number | null>(null);
  const peerIndicatorTimerRef = useRef<number | null>(null);
  const updatedAtRef = useRef<number>(0);

  const langCompartmentRef = useRef(new Compartment());
  const themeCompartmentRef = useRef(new Compartment());
  const wrapCompartmentRef = useRef(new Compartment());

  const storageKey = `peerloop-code-${sessionId}`;

  const readStoredState = useCallback((): StoredEditorState => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoredEditorState>;
        if (typeof parsed.code === "string" && typeof parsed.language === "string") {
          const validLang = getLanguageConfig(parsed.language).id;
          return {
            code: parsed.code,
            language: validLang,
            updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : 0,
          };
        }
      }
    } catch {
      // Ignore corrupt local state
    }
    return {
      code: getLanguageConfig(DEFAULT_LANGUAGE).template,
      language: DEFAULT_LANGUAGE,
      updatedAt: 0,
    };
  }, [storageKey]);

  const [language, setLanguage] = useState<LanguageId>(() => readStoredState().language);
  const [darkEditor, setDarkEditor] = useState(true);
  const [wordWrap, setWordWrap] = useState(false);
  const [fontSize, setFontSize] = useState(14);
  const [synced, setSynced] = useState(false);
  const [copied, setCopied] = useState(false);
  const [remoteEditor, setRemoteEditor] = useState<string | null>(null);
  const [stats, setStats] = useState({ lines: 1, chars: 0, line: 1, col: 1 });

  const languageRef = useRef<LanguageId>(language);
  languageRef.current = language;
  const authorNameRef = useRef(authorName);
  authorNameRef.current = authorName;

  const persist = useCallback(
    (code: string, lang: LanguageId, ts: number) => {
      try {
        const payload: StoredEditorState = { code, language: lang, updatedAt: ts };
        localStorage.setItem(storageKey, JSON.stringify(payload));
      } catch {
        // Ignore quota errors
      }
    },
    [storageKey]
  );

  const flashRemoteEditor = useCallback((name: string) => {
    setRemoteEditor(name);
    if (peerIndicatorTimerRef.current) window.clearTimeout(peerIndicatorTimerRef.current);
    peerIndicatorTimerRef.current = window.setTimeout(() => {
      setRemoteEditor(null);
    }, 2200);
  }, []);

  const applyRemoteCode = useCallback((nextCode: string, ts: number) => {
    const view = viewRef.current;
    if (!view) return;
    if (ts > 0 && ts < updatedAtRef.current) return;
    const current = view.state.doc.toString();
    if (current === nextCode) return;

    updatedAtRef.current = ts || Date.now();
    const change = computeMinimalChange(current, nextCode);
    view.dispatch({
      changes: change,
      annotations: remoteChangeAnnotation.of(true),
    });
  }, []);

  // Mount CodeMirror 6 EditorView
  useEffect(() => {
    if (!hostRef.current) return;
    const initial = readStoredState();
    setLanguage(initial.language);
    updatedAtRef.current = initial.updatedAt;

    const updateListener = EditorView.updateListener.of((update) => {
      const doc = update.state.doc;
      const head = update.state.selection.main.head;
      const lineObj = doc.lineAt(head);
      setStats({
        lines: doc.lines,
        chars: doc.length,
        line: lineObj.number,
        col: head - lineObj.from + 1,
      });

      if (!update.docChanged) return;
      const isRemote = update.transactions.some((tr) => tr.annotation(remoteChangeAnnotation));
      const code = doc.toString();

      if (isRemote) {
        persist(code, languageRef.current, updatedAtRef.current);
        return;
      }

      const now = Date.now();
      updatedAtRef.current = now;
      persist(code, languageRef.current, now);

      if (broadcastTimerRef.current) window.clearTimeout(broadcastTimerRef.current);
      broadcastTimerRef.current = window.setTimeout(() => {
        channelRef.current?.send({
          type: "broadcast",
          event: "code_update",
          payload: {
            code,
            authorId: userId,
            authorName: authorNameRef.current,
            updatedAt: now,
          },
        });
      }, 120);
    });

    const state = EditorState.create({
      doc: initial.code,
      extensions: [
        basicSetup,
        langCompartmentRef.current.of(getLanguageConfig(initial.language).extension()),
        themeCompartmentRef.current.of(buildDarkTheme(14)),
        wrapCompartmentRef.current.of([]),
        updateListener,
      ],
    });

    const view = new EditorView({
      state,
      parent: hostRef.current,
    });
    viewRef.current = view;

    const lineObj = state.doc.lineAt(0);
    setStats({ lines: state.doc.lines, chars: state.doc.length, line: lineObj.number, col: 1 });

    return () => {
      if (broadcastTimerRef.current) window.clearTimeout(broadcastTimerRef.current);
      if (peerIndicatorTimerRef.current) window.clearTimeout(peerIndicatorTimerRef.current);
      view.destroy();
      viewRef.current = null;
    };
  }, [sessionId, userId, readStoredState, persist]);

  // Reconfigure language compartment dynamically
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: langCompartmentRef.current.reconfigure(getLanguageConfig(language).extension()),
    });
  }, [language]);

  // Reconfigure theme & font size compartment
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: themeCompartmentRef.current.reconfigure(
        darkEditor ? buildDarkTheme(fontSize) : buildLightTheme(fontSize)
      ),
    });
  }, [darkEditor, fontSize]);

  // Reconfigure word wrap compartment
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: wrapCompartmentRef.current.reconfigure(wordWrap ? EditorView.lineWrapping : []),
    });
  }, [wordWrap]);

  // Real-time sync over Supabase Realtime Broadcast
  useEffect(() => {
    if (!supabase) return;
    const channel = supabase.channel(`code-editor:${sessionId}`, {
      config: { broadcast: { self: false } },
    });

    channel
      .on("broadcast", { event: "code_update" }, ({ payload }) => {
        if (typeof payload?.code !== "string") return;
        const ts = typeof payload.updatedAt === "number" ? payload.updatedAt : Date.now();
        applyRemoteCode(payload.code, ts);
        if (payload.authorName) {
          flashRemoteEditor(String(payload.authorName));
        }
      })
      .on("broadcast", { event: "code_lang" }, ({ payload }) => {
        const nextLang = getLanguageConfig(String(payload?.language || "")).id;
        if (nextLang !== languageRef.current) {
          setLanguage(nextLang);
          const currentCode = viewRef.current?.state.doc.toString() ?? "";
          persist(currentCode, nextLang, updatedAtRef.current);
          if (payload?.authorName) {
            toast.info(`${payload.authorName} switched language to ${getLanguageConfig(nextLang).label}.`);
          }
        }
      })
      .on("broadcast", { event: "code_request_sync" }, () => {
        const code = viewRef.current?.state.doc.toString();
        if (typeof code === "string" && updatedAtRef.current > 0) {
          channel.send({
            type: "broadcast",
            event: "code_full_sync",
            payload: {
              code,
              language: languageRef.current,
              updatedAt: updatedAtRef.current,
            },
          });
        }
      })
      .on("broadcast", { event: "code_full_sync" }, ({ payload }) => {
        if (typeof payload?.code !== "string") return;
        const ts = typeof payload.updatedAt === "number" ? payload.updatedAt : 0;
        if (ts > updatedAtRef.current) {
          applyRemoteCode(payload.code, ts);
          if (typeof payload.language === "string") {
            const nextLang = getLanguageConfig(payload.language).id;
            setLanguage(nextLang);
            persist(payload.code, nextLang, ts);
          }
        }
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setSynced(true);
          channel.send({ type: "broadcast", event: "code_request_sync", payload: {} });
        } else {
          setSynced(false);
        }
      });

    channelRef.current = channel;
    return () => {
      setSynced(false);
      supabase?.removeChannel(channel);
      channelRef.current = null;
    };
  }, [sessionId, applyRemoteCode, flashRemoteEditor, persist]);

  const handleLanguageChange = (nextLang: LanguageId) => {
    setLanguage(nextLang);
    const view = viewRef.current;
    const currentCode = view?.state.doc.toString() ?? "";
    const now = Date.now();
    updatedAtRef.current = now;
    persist(currentCode, nextLang, now);

    channelRef.current?.send({
      type: "broadcast",
      event: "code_lang",
      payload: { language: nextLang, authorName },
    });
  };

  const handleCopy = async () => {
    const code = viewRef.current?.state.doc.toString() ?? "";
    await navigator.clipboard.writeText(code);
    setCopied(true);
    toast.success("Code copied to clipboard!");
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const cfg = getLanguageConfig(language);
    const code = viewRef.current?.state.doc.toString() ?? "";
    const blob = new Blob([code], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `peerloop-session-${sessionId.slice(0, 8)}.${cfg.ext}`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Downloaded .${cfg.ext} snippet!`);
  };

  const handleReset = () => {
    const cfg = getLanguageConfig(language);
    if (!window.confirm(`Reset editor to the ${cfg.label} starter snippet for everyone?`)) return;
    const view = viewRef.current;
    if (!view) return;
    const now = Date.now();
    updatedAtRef.current = now;
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: cfg.template },
      annotations: remoteChangeAnnotation.of(true),
    });
    persist(cfg.template, language, now);
    channelRef.current?.send({
      type: "broadcast",
      event: "code_update",
      payload: { code: cfg.template, authorId: userId, authorName, updatedAt: now },
    });
    toast.info(`Reset to ${cfg.label} starter snippet.`);
  };

  const activeConfig = getLanguageConfig(language);

  return (
    <div className={cn("flex h-full w-full flex-col", darkEditor ? "bg-[#0c101a]" : "bg-white")}>
      {/* Editor Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#121620] px-3 py-2">
        <div className="flex items-center gap-2">
          <div className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white/5 px-2.5 text-xs font-semibold text-indigo-300">
            <Code2 className="h-3.5 w-3.5" />
            <select
              value={language}
              onChange={(e) => handleLanguageChange(e.target.value as LanguageId)}
              aria-label="Programming language"
              className="bg-transparent text-xs font-semibold text-slate-100 focus:outline-none cursor-pointer"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang.id} value={lang.id} className="bg-[#121620] text-slate-100">
                  {lang.label}
                </option>
              ))}
            </select>
          </div>

          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[10px] font-medium",
              synced ? "bg-emerald-500/20 text-emerald-300" : "bg-white/10 text-slate-300"
            )}
          >
            {synced ? "Live sync" : "Local"}
          </span>

          {remoteEditor && (
            <span className="hidden animate-pulse rounded-full bg-indigo-500/20 px-2 py-0.5 text-[10px] font-medium text-indigo-200 sm:inline-flex">
              {remoteEditor} editing…
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {/* Font size */}
          <div className="hidden items-center gap-0.5 rounded-lg bg-white/5 px-1 py-0.5 sm:flex">
            <button
              type="button"
              onClick={() => setFontSize((s) => Math.max(11, s - 1))}
              title="Decrease font size"
              aria-label="Decrease font size"
              className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-300 hover:bg-white/10 cursor-pointer"
            >
              <Minus className="h-3 w-3" />
            </button>
            <span className="w-7 text-center text-[10px] font-semibold text-slate-200">
              {fontSize}
            </span>
            <button
              type="button"
              onClick={() => setFontSize((s) => Math.min(22, s + 1))}
              title="Increase font size"
              aria-label="Increase font size"
              className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-300 hover:bg-white/10 cursor-pointer"
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setWordWrap((v) => !v)}
            title={wordWrap ? "Disable word wrap" : "Enable word wrap"}
            aria-label="Toggle word wrap"
            aria-pressed={wordWrap}
            className={cn(
              "inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors cursor-pointer",
              wordWrap ? "bg-indigo-600 text-white" : "text-slate-300 hover:bg-white/10"
            )}
          >
            <WrapText className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setDarkEditor((v) => !v)}
            title={darkEditor ? "Switch to light editor" : "Switch to dark editor"}
            aria-label="Toggle editor theme"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 cursor-pointer"
          >
            {darkEditor ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={handleReset}
            title="Reset to starter snippet"
            aria-label="Reset code"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={handleCopy}
            title="Copy code"
            aria-label="Copy code"
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-white/5 px-2 text-xs font-medium text-slate-200 hover:bg-white/10 cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            <span className="hidden md:inline">{copied ? "Copied" : "Copy"}</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            title={`Download .${activeConfig.ext} file`}
            aria-label="Download snippet"
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-indigo-600 px-2.5 text-xs font-semibold text-white hover:bg-indigo-500 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden md:inline">.{activeConfig.ext}</span>
          </button>
        </div>
      </div>

      {/* CodeMirror 6 Mount */}
      <div ref={hostRef} className="min-h-0 flex-1 overflow-auto" />

      {/* Status Footer */}
      <div className="flex shrink-0 items-center justify-between border-t border-white/10 bg-[#121620] px-3 py-1 text-[10px] font-medium text-slate-400">
        <div className="flex items-center gap-3">
          <span>{activeConfig.label}</span>
          <span>
            Ln {stats.line}, Col {stats.col}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span>{stats.lines} lines</span>
          <span>{stats.chars} chars</span>
        </div>
      </div>
    </div>
  );
}
