import { useCallback, useRef, useState } from 'react';

export interface SingleFlightResult<T> {
  skipped: boolean;
  value?: T;
}

export interface SingleFlightLock {
  isInFlight: (key: string) => boolean;
  run: <T>(
    key: string,
    fn: () => Promise<T>,
    cooldownMs?: number
  ) => Promise<SingleFlightResult<T>>;
}

/**
 * Creates a synchronous keyed single-flight lock with optional post-success
 * cooldown so rapid spam clicks never fire duplicate POST/write requests.
 */
export function createSingleFlightLock(
  defaultCooldownMs: number = 450,
  nowFn: () => number = () => Date.now()
): SingleFlightLock {
  const inFlight = new Set<string>();
  const lastCompletedAt = new Map<string, number>();

  return {
    isInFlight: (key: string) => inFlight.has(key),
    run: async <T>(
      key: string,
      fn: () => Promise<T>,
      cooldownMs: number = defaultCooldownMs
    ): Promise<SingleFlightResult<T>> => {
      if (inFlight.has(key)) {
        return { skipped: true };
      }
      const lastDone = lastCompletedAt.get(key);
      if (
        cooldownMs > 0 &&
        lastDone !== undefined &&
        nowFn() - lastDone < cooldownMs
      ) {
        return { skipped: true };
      }

      inFlight.add(key);
      try {
        const value = await fn();
        if (cooldownMs > 0) {
          lastCompletedAt.set(key, nowFn());
        }
        return { skipped: false, value };
      } finally {
        inFlight.delete(key);
      }
    },
  };
}

/**
 * React hook pairing a synchronous ref-based single-flight lock with reactive
 * pending state so buttons can disable visually while preventing same-frame double taps.
 */
export function useSingleFlight(defaultCooldownMs: number = 450) {
  const lockRef = useRef<SingleFlightLock | null>(null);
  if (!lockRef.current) {
    lockRef.current = createSingleFlightLock(defaultCooldownMs);
  }

  const [pendingKeys, setPendingKeys] = useState<string[]>([]);

  const isPending = useCallback(
    (key: string) => pendingKeys.includes(key),
    [pendingKeys]
  );

  const run = useCallback(
    async <T>(
      key: string,
      fn: () => Promise<T>,
      cooldownMs?: number
    ): Promise<SingleFlightResult<T>> => {
      if (lockRef.current!.isInFlight(key)) {
        return { skipped: true };
      }
      setPendingKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
      try {
        return await lockRef.current!.run(key, fn, cooldownMs);
      } finally {
        setPendingKeys((prev) => prev.filter((item) => item !== key));
      }
    },
    []
  );

  return {
    run,
    isPending,
    isAnyPending: pendingKeys.length > 0,
  };
}
