import { useCallback, useEffect, useState } from "react";
import { elapsedSec, formatHMS, inboxTasks, localDate, todayTasks } from "./model/db";
import { checkForUpdate, isTauri, setLaunchAtLogin, setTrayTitle, type AppUpdate } from "./platform";
import { useReminders } from "./reminders/useReminders";
import { applyTheme, loadSettings, saveSettings, type Settings } from "./settings";
import { SettingsDialog } from "./ui/Settings";
import { StatsView } from "./ui/StatsView";
import { INBOX_ID } from "./model/types";
import { useStore } from "./store";
import { CalendarView } from "./ui/CalendarView";
import { QuickAdd, type QuickAddDefaults } from "./ui/QuickAdd";
import { TaskDetail } from "./ui/TaskDetail";
import { Sidebar, type View } from "./ui/Sidebar";
import { useSidebarState } from "./ui/sidebarState";
import { AllProjectsView } from "./ui/AllProjectsView";
import { ProjectActionsProvider } from "./ui/projectActions";
import { TaskDragProvider } from "./ui/taskDrag";
import { InboxView, ProjectView, TodayView, type OpenMode } from "./ui/Views";
import { NewProjectPage } from "./ui/NewProjectPage";
import { InlineAddProvider } from "./ui/InlineAddTask";

export function App() {
  const { state } = useStore();
  const sidebar = useSidebarState();
  const [view, setView] = useState<View>({ kind: "inbox" });
  const [quick, setQuick] = useState(false);
  const [quickDefaults, setQuickDefaults] = useState<QuickAddDefaults | null>(null);
  const [open, setOpenState] = useState<{ id: string; mode?: OpenMode } | null>(null);
  const openTask = useCallback((id: string, mode?: OpenMode) => setOpenState({ id, mode }), []);
  const setOpen = useCallback((id: string | null) => setOpenState(id ? { id } : null), []);
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [showSettings, setShowSettings] = useState(false);
  const [, setGoogleVersion] = useState(0);
  const updateSettings = (next: Settings) => {
    setSettings(next);
    saveSettings(next);
  };
  useEffect(() => applyTheme(settings.theme), [settings.theme]);

  // Launch at login is on by default (it keeps reminders working); only set it once.
  useEffect(() => {
    if (!isTauri()) return;
    try {
      if (localStorage.getItem("todojam.autostart.init")) return;
      localStorage.setItem("todojam.autostart.init", "1");
    } catch {
      return;
    }
    void setLaunchAtLogin(true);
  }, []);
  useReminders(state, settings, setOpen);

  // Look for a newer Mac build on launch and every 6 hours.
  const [update, setUpdate] = useState<AppUpdate | null>(null);
  const [installing, setInstalling] = useState(false);
  useEffect(() => {
    if (!isTauri()) return;
    const look = () => void checkForUpdate().then((u) => u && setUpdate(u));
    look();
    const id = setInterval(look, 6 * 60 * 60 * 1000);
    return () => clearInterval(id);
  }, []);

  // Show the running timer in the Mac menu bar.
  useEffect(() => {
    const running = state.tasks.find((t) => t.timerStartedAt);
    if (!running) {
      void setTrayTitle("");
      return;
    }
    const tick = () => void setTrayTitle(`${formatHMS(elapsedSec(running))}`);
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [state.tasks]);

  // Q opens quick add anywhere (unless typing in a field).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, select, [contenteditable]") || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key.toLowerCase() === "q") {
        e.preventDefault();
        setQuickDefaults(null);
        setQuick(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const today = localDate(new Date());
  const counts = { inbox: inboxTasks(state).length, today: (() => { const t = todayTasks(state, today); return t.overdue.length + t.today.length; })() };

  const defaults: QuickAddDefaults =
    view.kind === "project"
      ? { projectId: view.id }
      : view.kind === "today"
        ? { dueDate: today }
        : view.kind === "calendar"
          ? { dueDate: today }
          : { projectId: INBOX_ID };
  const openQuick = (d: QuickAddDefaults | null = null) => {
    setQuickDefaults(d);
    setQuick(true);
  };

  // Leave a project that was just archived or deleted (or whose parent was).
  const onProjectsRemoved = useCallback((ids: string[]) => {
    const gone = (v: View): View => (v.kind === "project" && ids.includes(v.id) ? { kind: "inbox" } : v);
    setView((v) => (v.kind === "newProject" ? { ...v, back: gone(v.back) } : gone(v)));
  }, []);

  // The New project page; Cancel and Escape return to the view it was opened from.
  const onNewProject = useCallback((parentId: string | null) => {
    setView((v) => ({ kind: "newProject", parentId, back: v.kind === "newProject" ? v.back : v }));
  }, []);

  return (
    <ProjectActionsProvider onRemoved={onProjectsRemoved} onNewProject={onNewProject}>
    <TaskDragProvider>
    <div data-tauri-drag-region className="flex h-screen bg-surface-sidebar text-ink">
      <Sidebar
        collapsed={sidebar.collapsed}
        onToggle={sidebar.toggle}
        canToggle={sidebar.canToggle}
        macWindow={isTauri()}
        view={view}
        onView={setView}
        counts={counts}
        onAddTask={() => openQuick()}
        settingsOpen={showSettings}
        onSettings={() => setShowSettings(true)}
        update={update}
        installing={installing}
        onInstall={() => {
          if (!update) return;
          setInstalling(true);
          update.install().catch(() => setInstalling(false));
        }}
      />
      <main className={`my-2 mr-2 min-w-0 flex-1 rounded-2xl border border-line bg-surface shadow-raised ${view.kind === "calendar" ? "overflow-hidden px-5 pb-4 pt-6 sm:px-6" : "overflow-y-auto px-5 py-7 sm:px-8 sm:py-10"}`}>
        <div className={view.kind === "calendar" ? "h-full" : "mx-auto max-w-[720px]"}>
          {/* One inline Add task field open at a time; a new view starts with none open. */}
          <InlineAddProvider key={view.kind === "project" ? view.id : view.kind}>
            {view.kind === "inbox" && <InboxView onOpen={openTask} paused={!!open || quick || showSettings} />}
            {view.kind === "today" && <TodayView onOpen={openTask} />}
            {view.kind === "calendar" && <CalendarView onOpen={setOpen} onQuickAdd={(d) => openQuick(d)} />}
            {view.kind === "stats" && <StatsView settings={settings} />}
            {view.kind === "projects" && <AllProjectsView onOpen={(id) => setView({ kind: "project", id })} />}
            {view.kind === "project" && <ProjectView projectId={view.id} onOpen={openTask} />}
            {view.kind === "newProject" && (
              <NewProjectPage
                parentId={view.parentId}
                onCreated={(id) => setView({ kind: "project", id })}
                onCancel={() => setView(view.back)}
                paused={!!open || quick || showSettings}
              />
            )}
          </InlineAddProvider>
        </div>
      </main>
      {quick && <QuickAdd defaults={quickDefaults ?? defaults} onClose={() => { setQuick(false); setQuickDefaults(null); }} />}
      {showSettings && <SettingsDialog settings={settings} onChange={updateSettings} onClose={() => setShowSettings(false)} onGoogleChange={() => setGoogleVersion((v) => v + 1)} onUpdateFound={setUpdate} />}
      {open && <TaskDetail key={open.id} id={open.id} mode={open.mode} onClose={() => setOpen(null)} onOpen={(id) => setOpen(id)} />}
    </div>
    </TaskDragProvider>
    </ProjectActionsProvider>
  );
}
