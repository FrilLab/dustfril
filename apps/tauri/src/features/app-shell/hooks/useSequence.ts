import { useEffect, useRef, useState } from 'react';

export type SequenceStep = { run: () => Promise<unknown>; stop: () => void };

export type Sequence = {
  running: boolean;
  /** The step that runs now. */
  current: number | null;
  stopping: boolean;
  /** The step at which the last run was stopped. It and those after it are not up to date. */
  stoppedAt: number | null;
  /** Runs from the first step, or from a later one to go on after a stop. */
  start: (from?: number) => void;
  stop: () => void;
};

/** Runs checks one after another on request. */
export function useSequence(steps: SequenceStep[]): Sequence {
  const [current, setCurrent] = useState<number | null>(null);
  const [stopping, setStopping] = useState(false);
  const [stoppedAt, setStoppedAt] = useState<number | null>(null);
  const stopRef = useRef(false);
  // The functions of the latest render know what is running now.
  const stepsRef = useRef(steps);
  stepsRef.current = steps;

  // A step starts after the render that shows the end of the one before it.
  // Until then the app still counts as busy, and the step would do nothing.
  useEffect(() => {
    if (current === null) {
      return;
    }
    // A failed check says so itself. The others still run.
    void stepsRef.current[current]
      .run()
      .catch(() => undefined)
      .then(() => {
        const isLast = current + 1 >= stepsRef.current.length;
        setStoppedAt(stopRef.current ? current : null);
        setCurrent(isLast || stopRef.current ? null : current + 1);
      });
  }, [current]);

  return {
    running: current !== null,
    current,
    stopping,
    stoppedAt,
    start: (from = 0) => {
      stopRef.current = false;
      setStopping(false);
      setStoppedAt(null);
      setCurrent((step) => step ?? from);
    },
    stop: () => {
      stopRef.current = true;
      setStopping(true);
      stepsRef.current.forEach((step) => step.stop());
    },
  };
}
