import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";

const RECONNECT_DELAY_MS = 3000;

export function useSSE() {
  const qc = useQueryClient();
  const esRef = useRef<EventSource | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let destroyed = false;

    function connect() {
      if (destroyed) return;

      const es = new EventSource("/api/events", { withCredentials: true });
      esRef.current = es;

      // Tasks changed — refresh task list for everyone
      es.addEventListener("tasks", () => {
        qc.invalidateQueries({ queryKey: ["team-tasks"] });
      });

      // Stock changed — refresh all inventory-related queries
      es.addEventListener("stock", () => {
        // Generated API client keys
        qc.invalidateQueries({ queryKey: ["/api/variations"] });
        qc.invalidateQueries({ queryKey: ["/api/dashboard/summary"] });
        qc.invalidateQueries({ queryKey: ["/api/history"] });
        // Manual keys used in specific pages
        qc.invalidateQueries({ queryKey: ["dashboard-summary"] });
        qc.invalidateQueries({ queryKey: ["low-stock"] });
        qc.invalidateQueries({ queryKey: ["kits"] });
        qc.invalidateQueries({ queryKey: ["all-variations"] });
        qc.invalidateQueries({ queryKey: ["all-variations-kits"] });
        qc.invalidateQueries({ queryKey: ["chart-movements"] });
        qc.invalidateQueries({ queryKey: ["chart-top-products"] });
        qc.invalidateQueries({ queryKey: ["all-products-movements"] });
      });

      es.onerror = () => {
        es.close();
        esRef.current = null;
        if (!destroyed) {
          timerRef.current = setTimeout(connect, RECONNECT_DELAY_MS);
        }
      };
    }

    connect();

    return () => {
      destroyed = true;
      if (timerRef.current) clearTimeout(timerRef.current);
      esRef.current?.close();
      esRef.current = null;
    };
  }, [qc]);
}
