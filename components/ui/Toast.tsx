"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { CircleAlert, CircleCheck, Info, Loader2, TriangleAlert, X } from "lucide-react";
import { usePrefersReducedMotion } from "@/lib/hooks/usePrefersReducedMotion";
import { cn } from "@/lib/utils/cn";

type ToastAction = {
  label: string;
  onClick: () => void;
};

type ToastItem = {
  id: string;
  message: string;
  tone?: "default" | "success" | "warning" | "danger" | "loading";
  action?: ToastAction;
  durationMs?: number;
};

type PromiseMessages<T> = {
  loading: string;
  success: string | ((value: T) => string);
  error: string | ((error: unknown) => string);
};

type ToastOptions = {
  tone?: ToastItem["tone"];
  action?: ToastAction;
  durationMs?: number;
};

type ToastContextValue = {
  toast: (message: string, toneOrOptions?: ToastItem["tone"] | ToastOptions) => void;
  /** One toast that moves loading → success / error. Returns the same promise. */
  promise: <T>(promise: Promise<T>, messages: PromiseMessages<T>) => Promise<T>;
};

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      toast: () => undefined,
      promise: (promise) => promise,
    };
  }
  return ctx;
}

function newId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const timers = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    const activeTimers = timers.current;
    return () => {
      activeTimers.forEach(timer => window.clearTimeout(timer));
      activeTimers.clear();
    };
  }, []);

  const dismiss = useCallback((id: string) => {
    const timer = timers.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      timers.current.delete(id);
    }
    setItems((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const schedule = useCallback(
    (id: string, durationMs: number) => {
      const existing = timers.current.get(id);
      if (existing) window.clearTimeout(existing);
      timers.current.set(id, window.setTimeout(() => dismiss(id), durationMs));
    },
    [dismiss]
  );

  const toast = useCallback(
    (message: string, toneOrOptions?: ToastItem["tone"] | ToastOptions) => {
      const options: ToastOptions =
        typeof toneOrOptions === "string" || toneOrOptions == null
          ? { tone: toneOrOptions ?? "success" }
          : toneOrOptions;

      const id = newId();
      const item: ToastItem = {
        id,
        message,
        tone: options.tone ?? "success",
        action: options.action,
        durationMs: options.durationMs ?? (options.action ? 10000 : 2200),
      };

      setItems((prev) => [...prev.slice(-2), item]);
      schedule(id, item.durationMs!);
    },
    [schedule]
  );

  const promise = useCallback(
    <T,>(task: Promise<T>, messages: PromiseMessages<T>): Promise<T> => {
      const id = newId();
      setItems((prev) => [...prev.slice(-2), { id, message: messages.loading, tone: "loading" }]);
      const settle = (patch: Pick<ToastItem, "message" | "tone">, durationMs: number) => {
        setItems((prev) => {
          const exists = prev.some((t) => t.id === id);
          const next = { id, ...patch, durationMs };
          return exists ? prev.map((t) => (t.id === id ? next : t)) : [...prev.slice(-2), next];
        });
        schedule(id, durationMs);
      };
      task.then(
        (value) => settle({ message: typeof messages.success === "function" ? messages.success(value) : messages.success, tone: "success" }, 2200),
        (error: unknown) => settle({ message: typeof messages.error === "function" ? messages.error(error) : messages.error, tone: "danger" }, 5000)
      );
      return task;
    },
    [schedule]
  );

  const value = useMemo(() => ({ toast, promise }), [toast, promise]);
  const current = items[items.length - 1];

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="sr-only">
        <div role="status" aria-atomic="true">
          {current && current.tone !== "danger" ? <span key={current.id}>{current.message}</span> : null}
        </div>
        <div role="alert" aria-atomic="true">
          {current?.tone === "danger" ? <span key={current.id}>{current.message}</span> : null}
        </div>
      </div>
      {items.length ? (
        <div className="app-toast-stack">
          {items.map((item) => (
            <ToastView key={item.id} item={item} dismiss={dismiss} />
          ))}
        </div>
      ) : null}
    </ToastContext.Provider>
  );
}

function ToastView({ item, dismiss }: { item: ToastItem; dismiss: (id: string) => void }) {
  const reduced = usePrefersReducedMotion();
  return (
    <div data-tone={item.tone} className="app-toast" data-motion-surface>
      {item.tone === "loading" ? (
        <Loader2 className={cn("mt-px size-5 shrink-0 text-accent", !reduced && "animate-spin")} aria-hidden="true" />
      ) : item.tone === "warning" ? (
        <TriangleAlert className="mt-px size-5 shrink-0 text-warning" aria-hidden="true" />
      ) : item.tone === "danger" ? (
        <CircleAlert className="mt-px size-5 shrink-0 text-danger-text" aria-hidden="true" />
      ) : item.tone === "default" ? (
        <Info className="mt-px size-5 shrink-0" aria-hidden="true" />
      ) : (
        <CircleCheck className="mt-px size-5 shrink-0 text-success" aria-hidden="true" />
      )}
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <p className="mt-0.5" aria-hidden="true">{item.message}</p>
        {item.action ? (
          <button
            type="button"
            className="focus-ring -mx-2 rounded-lg px-2 py-1 text-ui-sm font-semibold text-accent hover:bg-[var(--accent-soft)]"
            onClick={() => {
              item.action?.onClick();
              dismiss(item.id);
            }}
          >
            {item.action.label}
          </button>
        ) : null}
      </div>
      <button
        type="button"
        aria-label="Zatvori obaveštenje"
        className="focus-ring -m-1 shrink-0 rounded-md p-1 text-[var(--text-3)] transition-colors hover:text-[var(--text)]"
        onClick={() => dismiss(item.id)}
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
