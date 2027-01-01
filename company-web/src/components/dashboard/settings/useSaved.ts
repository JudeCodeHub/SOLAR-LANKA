"use client";

import { useEffect, useState } from "react";

import { ApiError } from "@/lib/api/client";

/** Reads a stored setting, keeping a message and a way to try again when it fails. */
export function useSaved<T>(read: () => Promise<T>) {
  const [value, setValue] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    read()
      .then((result) => {
        if (cancelled) return;
        setValue(result);
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Settings could not be loaded.");
      });
    return () => {
      cancelled = true;
    };
  }, [read, attempt]);

  return { value, setValue, error, retry: () => setAttempt((n) => n + 1) };
}
