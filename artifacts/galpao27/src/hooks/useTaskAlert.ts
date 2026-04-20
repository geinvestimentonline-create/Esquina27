import { useRef, useEffect, useCallback, useState } from "react";

// Plays a two-tone beep using Web Audio API — no file needed
function playBeep(urgent = false) {
  try {
    const ctx = new AudioContext();
    const gain = ctx.createGain();
    gain.connect(ctx.destination);

    const tones = urgent
      ? [880, 1100, 880, 1100]
      : [880, 1100];

    tones.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.connect(gain);
      osc.type = "sine";
      const start = ctx.currentTime + i * 0.18;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.35, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.15);
      osc.start(start);
      osc.stop(start + 0.16);
    });

    // close context after all tones finish
    setTimeout(() => ctx.close(), (tones.length * 0.18 + 0.2) * 1000);
  } catch {
    // AudioContext not available (e.g. SSR)
  }
}

function vibrate(urgent = false) {
  if (!("vibrate" in navigator)) return;
  if (urgent) {
    navigator.vibrate([200, 100, 200, 100, 400]);
  } else {
    navigator.vibrate([150, 80, 150]);
  }
}

async function requestNotificationPermission() {
  if (!("Notification" in window)) return false;
  if (Notification.permission === "granted") return true;
  if (Notification.permission === "denied") return false;
  const result = await Notification.requestPermission();
  return result === "granted";
}

function showSystemNotification(title: string, body: string) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  if (document.visibilityState === "visible") return; // only when tab is hidden
  const n = new Notification(title, {
    body,
    icon: "/favicon.ico",
    tag: "galpao27-task",
    renotify: true,
  });
  setTimeout(() => n.close(), 6000);
}

interface TaskLike {
  id: number;
  completed: boolean;
  priority: string;
  message: string;
  toUserId: number | null;
}

interface UseTaskAlertOptions {
  tasks: TaskLike[];
  currentUserId: number;
  enabled: boolean; // muted toggle
}

export function useTaskAlert({ tasks, currentUserId, enabled }: UseTaskAlertOptions) {
  // IDs known at first load — no alert for these
  const initializedRef = useRef(false);
  const knownIds = useRef<Set<number>>(new Set());
  // IDs that are alerting (new + not yet completed)
  const alertingIds = useRef<Set<number>>(new Set());

  useEffect(() => {
    if (tasks.length === 0) return;

    // First load: mark everything as known, no alert
    if (!initializedRef.current) {
      tasks.forEach(t => knownIds.current.add(t.id));
      initializedRef.current = true;
      return;
    }

    if (!enabled) return;

    const myTasks = tasks.filter(t =>
      t.toUserId === null || t.toUserId === currentUserId
    );

    // Detect brand-new tasks
    let hasNew = false;
    let anyUrgent = false;
    const newMessages: string[] = [];

    myTasks.forEach(t => {
      if (!knownIds.current.has(t.id)) {
        knownIds.current.add(t.id);
        if (!t.completed) {
          alertingIds.current.add(t.id);
          hasNew = true;
          if (t.priority === "urgent") anyUrgent = true;
          newMessages.push(t.message.slice(0, 80));
        }
      }
    });

    // Remove completed tasks from alerting set
    tasks.forEach(t => {
      if (t.completed) alertingIds.current.delete(t.id);
    });

    // Play alert for new tasks
    if (hasNew) {
      playBeep(anyUrgent);
      vibrate(anyUrgent);
      requestNotificationPermission().then(() => {
        newMessages.forEach(msg => {
          showSystemNotification(
            anyUrgent ? "⚠️ Tarefa URGENTE" : "📋 Nova tarefa",
            msg
          );
        });
      });
    } else if (alertingIds.current.size > 0) {
      // Still pending tasks from previous alerts — re-alert
      const pendingUrgent = tasks.some(
        t => alertingIds.current.has(t.id) && t.priority === "urgent"
      );
      playBeep(pendingUrgent);
      vibrate(pendingUrgent);
    }
  }, [tasks, currentUserId, enabled]);
}

// Hook that also manages the mute state
export function useTaskNotificationControls() {
  const [muted, setMuted] = useState(() => {
    return localStorage.getItem("tasks-muted") === "true";
  });

  const toggle = useCallback(() => {
    setMuted(prev => {
      const next = !prev;
      localStorage.setItem("tasks-muted", String(next));
      return next;
    });
  }, []);

  return { muted, toggle };
}
