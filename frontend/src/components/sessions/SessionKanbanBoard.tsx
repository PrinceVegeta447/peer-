import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  KanbanSquare,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabase";
import { cn, getInitials } from "@/lib/utils";
import { api } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";

type KanbanColumn = "todo" | "studying" | "done";
type Priority = "low" | "medium" | "high";

interface KanbanTask {
  id: string;
  title: string;
  column: KanbanColumn;
  priority: Priority;
  authorId: string;
  authorName: string;
  createdAt: number;
}

interface SessionKanbanBoardProps {
  sessionId: string;
  displayName?: string;
}

const COLUMNS: Array<{ id: KanbanColumn; label: string; accent: string }> = [
  { id: "todo", label: "To Do", accent: "border-slate-500/40" },
  { id: "studying", label: "Studying", accent: "border-indigo-500/60" },
  { id: "done", label: "Done", accent: "border-emerald-500/60" },
];

const PRIORITY_STYLES: Record<Priority, string> = {
  low: "bg-slate-500/20 text-slate-300",
  medium: "bg-amber-500/20 text-amber-300",
  high: "bg-rose-500/20 text-rose-300",
};

export function SessionKanbanBoard({ sessionId, displayName }: SessionKanbanBoardProps) {
  const userId = useAuthStore((s) => s.profile?.id || s.supabaseUser?.id || "local");
  const fullName = useAuthStore((s) => s.profile?.full_name || "");
  const authorName = displayName || fullName || "Peer";
  const storageKey = `peerloop-kanban-${sessionId}`;

  const [tasks, setTasks] = useState<KanbanTask[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore corrupt local state
    }
    return [];
  });
  const [draftTitle, setDraftTitle] = useState("");
  const [draftPriority, setDraftPriority] = useState<Priority>("medium");
  const [synced, setSynced] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<KanbanColumn | null>(null);

  const channelRef = useRef<ReturnType<NonNullable<typeof supabase>["channel"]> | null>(null);
  const cloudSaveTimerRef = useRef<number | null>(null);
  const tasksRef = useRef<KanbanTask[]>(tasks);
  tasksRef.current = tasks;

  const persist = useCallback(
    (next: KanbanTask[]) => {
      const sliced = next.slice(-150);
      try {
        localStorage.setItem(storageKey, JSON.stringify(sliced));
      } catch {
        // Ignore quota errors
      }
      if (cloudSaveTimerRef.current) window.clearTimeout(cloudSaveTimerRef.current);
      cloudSaveTimerRef.current = window.setTimeout(() => {
        api.saveSessionSnapshot(sessionId, "kanban", JSON.stringify(sliced)).catch(() => {});
      }, 2000);
    },
    [storageKey, sessionId]
  );

  // Hydrate latest cloud snapshot on mount
  useEffect(() => {
    let active = true;
    api
      .getSessionSnapshots(sessionId)
      .then((snaps) => {
        if (!active) return;
        const snap = snaps.find((s) => s.kind === "kanban");
        if (!snap) return;
        const parsed = JSON.parse(snap.payload_json);
        if (Array.isArray(parsed) && parsed.length > tasksRef.current.length) {
          setTasks(parsed as KanbanTask[]);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [sessionId]);

  const commitAndBroadcast = useCallback(
    (next: KanbanTask[]) => {
      setTasks(next);
      persist(next);
      channelRef.current?.send({
        type: "broadcast",
        event: "kanban_sync",
        payload: { tasks: next },
      });
    },
    [persist]
  );

  // Live Supabase Realtime Broadcast sync
  useEffect(() => {
    if (!supabase) return;
    const channel = supabase.channel(`kanban:${sessionId}`, {
      config: { broadcast: { self: false } },
    });

    channel
      .on("broadcast", { event: "kanban_sync" }, ({ payload }) => {
        if (!Array.isArray(payload?.tasks)) return;
        setTasks(payload.tasks as KanbanTask[]);
        persist(payload.tasks as KanbanTask[]);
      })
      .on("broadcast", { event: "kanban_request_sync" }, () => {
        if (tasksRef.current.length > 0) {
          channel.send({
            type: "broadcast",
            event: "kanban_sync",
            payload: { tasks: tasksRef.current },
          });
        }
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setSynced(true);
          channel.send({ type: "broadcast", event: "kanban_request_sync", payload: {} });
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
  }, [sessionId, persist]);

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const title = draftTitle.trim();
    if (!title) return;
    const task: KanbanTask = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: title.slice(0, 140),
      column: "todo",
      priority: draftPriority,
      authorId: userId,
      authorName,
      createdAt: Date.now(),
    };
    commitAndBroadcast([...tasks, task]);
    setDraftTitle("");
  };

  const moveTask = (taskId: string, column: KanbanColumn) => {
    commitAndBroadcast(tasks.map((t) => (t.id === taskId ? { ...t, column } : t)));
  };

  const stepColumn = (task: KanbanTask, dir: -1 | 1) => {
    const order: KanbanColumn[] = ["todo", "studying", "done"];
    const nextIdx = Math.max(0, Math.min(2, order.indexOf(task.column) + dir));
    moveTask(task.id, order[nextIdx]);
  };

  const deleteTask = (taskId: string) => {
    commitAndBroadcast(tasks.filter((t) => t.id !== taskId));
  };

  const clearDone = () => {
    const remaining = tasks.filter((t) => t.column !== "done");
    if (remaining.length === tasks.length) return;
    commitAndBroadcast(remaining);
    toast.success("Cleared completed tasks.");
  };

  const doneCount = tasks.filter((t) => t.column === "done").length;

  return (
    <div className="flex h-full w-full flex-col bg-[#0a0d16] text-slate-100">
      {/* Header & Quick Add */}
      <div className="flex shrink-0 flex-col gap-2.5 border-b border-white/10 bg-[#121620] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <KanbanSquare className="h-4 w-4 text-indigo-400" />
          <h2 className="text-sm font-semibold text-white">Study Task Board</h2>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[10px] font-medium",
              synced ? "bg-emerald-500/20 text-emerald-300" : "bg-white/10 text-slate-300"
            )}
          >
            {synced ? "Live sync" : "Local"}
          </span>
        </div>

        <form onSubmit={handleAddTask} className="flex flex-wrap items-center gap-2">
          <input
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            placeholder="Add study goal or problem..."
            maxLength={140}
            className="h-8 w-52 rounded-lg border border-white/10 bg-[#0b0d13] px-3 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none sm:w-64"
          />
          <select
            value={draftPriority}
            onChange={(e) => setDraftPriority(e.target.value as Priority)}
            aria-label="Task priority"
            className="h-8 rounded-lg border border-white/10 bg-[#0b0d13] px-2 text-xs text-slate-200 focus:outline-none"
          >
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
          <Button type="submit" size="sm" disabled={!draftTitle.trim()} className="h-8">
            <Plus className="h-3.5 w-3.5" />
            Add
          </Button>
          {doneCount > 0 && (
            <button
              type="button"
              onClick={clearDone}
              className="text-[11px] font-medium text-slate-400 hover:text-rose-300 cursor-pointer"
            >
              Clear done ({doneCount})
            </button>
          )}
        </form>
      </div>

      {/* Columns */}
      <div className="grid min-h-0 flex-1 gap-3 overflow-y-auto p-4 md:grid-cols-3">
        {COLUMNS.map((col) => {
          const colTasks = tasks.filter((t) => t.column === col.id);
          return (
            <div
              key={col.id}
              onDragOver={(e) => {
                e.preventDefault();
                setDropTarget(col.id);
              }}
              onDragLeave={() => setDropTarget(null)}
              onDrop={(e) => {
                e.preventDefault();
                setDropTarget(null);
                const id = e.dataTransfer.getData("text/plain") || draggingId;
                if (id) moveTask(id, col.id);
                setDraggingId(null);
              }}
              className={cn(
                "flex min-h-[220px] flex-col rounded-xl border bg-[#111521] p-3 transition-colors",
                dropTarget === col.id ? "border-indigo-400 bg-indigo-950/25" : "border-white/10"
              )}
            >
              <div className={cn("mb-3 flex items-center justify-between border-b-2 pb-2", col.accent)}>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  {col.label}
                </span>
                <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                  {colTasks.length}
                </span>
              </div>

              <div className="flex-1 space-y-2.5 overflow-y-auto">
                {colTasks.length === 0 ? (
                  <p className="py-8 text-center text-[11px] text-slate-500">
                    Drag tasks here or add one above
                  </p>
                ) : (
                  colTasks.map((task) => (
                    <div
                      key={task.id}
                      draggable
                      onDragStart={(e) => {
                        setDraggingId(task.id);
                        e.dataTransfer.setData("text/plain", task.id);
                      }}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setDropTarget(null);
                      }}
                      className={cn(
                        "group rounded-lg border border-white/10 bg-[#0b0e17] p-3 transition-all cursor-grab active:cursor-grabbing",
                        draggingId === task.id && "opacity-50"
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-medium leading-relaxed text-slate-100">
                          {task.title}
                        </p>
                        <button
                          type="button"
                          onClick={() => deleteTask(task.id)}
                          aria-label={`Delete ${task.title}`}
                          className="rounded p-0.5 text-slate-500 opacity-60 hover:bg-rose-500/15 hover:text-rose-300 hover:opacity-100 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={cn(
                              "rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase",
                              PRIORITY_STYLES[task.priority]
                            )}
                          >
                            {task.priority}
                          </span>
                          <span
                            title={task.authorName}
                            className="flex h-5 w-5 items-center justify-center rounded-full bg-indigo-500/25 text-[9px] font-bold text-indigo-200"
                          >
                            {getInitials(task.authorName)}
                          </span>
                        </div>

                        <div className="flex items-center gap-0.5">
                          {col.id !== "todo" && (
                            <button
                              type="button"
                              onClick={() => stepColumn(task, -1)}
                              title="Move left"
                              aria-label="Move task left"
                              className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
                            >
                              <ChevronLeft className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {col.id !== "done" && (
                            <button
                              type="button"
                              onClick={() => stepColumn(task, 1)}
                              title="Move right"
                              aria-label="Move task right"
                              className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
                            >
                              <ChevronRight className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
