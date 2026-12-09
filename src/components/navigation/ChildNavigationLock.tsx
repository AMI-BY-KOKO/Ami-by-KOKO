"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";

const LOCK_KEY = "ami:child-navigation-lock";
const LAST_PATH_KEY = "ami:child-navigation-lock:last-path";
const COMPLETED_PATH_KEY = "ami:child-navigation-lock:completed-path";
const LEARNING_PATHS = [
  "/assignment",
  "/colours-shapes",
  "/dj-booth",
  "/games",
  "/health",
  "/letter-name",
  "/literacy",
  "/live-class",
  "/music-arts",
  "/numeracy",
  "/phonics",
  "/practical-life",
  "/science",
  "/seasonal",
  "/social",
  "/stories",
  "/story",
  "/vocabulary",
  "/word-builder",
  "/world",
  "/zoology",
];

interface NavigationLockContextValue {
  locked: boolean;
  markCompleted: () => void;
}

const NavigationLockContext = createContext<NavigationLockContextValue | null>(null);

export function isLearningPath(pathname: string): boolean {
  return LEARNING_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

function getLearningPlatform(pathname: string): string | null {
  const platform = LEARNING_PATHS
    .filter((path) => pathname === path || pathname.startsWith(`${path}/`))
    .sort((a, b) => b.length - a.length)[0] ?? null;

  // /literacy is a legacy alias that redirects to the phonics platform.
  return platform === "/literacy" ? "/phonics" : platform;
}

function createParentCheckQuestion(): { prompt: string; answer: number } {
  const randomInt = (min: number, max: number) =>
    Math.floor(Math.random() * (max - min + 1)) + min;

  switch (randomInt(0, 4)) {
    case 0: {
      const first = randomInt(6, 15);
      const second = randomInt(4, 12);
      return { prompt: `${first} × ${second} = ?`, answer: first * second };
    }
    case 1: {
      const divisor = randomInt(2, 12);
      const quotient = randomInt(3, 15);
      return { prompt: `${divisor * quotient} ÷ ${divisor} = ?`, answer: quotient };
    }
    case 2: {
      const first = randomInt(40, 100);
      const second = randomInt(10, first - 10);
      return { prompt: `${first} − ${second} = ?`, answer: first - second };
    }
    case 3: {
      const percent = [10, 20, 25, 50][randomInt(0, 3)];
      const multiplier = randomInt(2, 20);
      const base = multiplier * (100 / percent);
      return { prompt: `${percent}% of ${base} = ?`, answer: (percent / 100) * base };
    }
    default: {
      const first = randomInt(22, 41);
      const second = randomInt(23, 42);
      return { prompt: `${first} + ${second} = ?`, answer: first + second };
    }
  }
}

export function useChildNavigationLock(): NavigationLockContextValue {
  const context = useContext(NavigationLockContext);
  if (!context) {
    throw new Error("useChildNavigationLock must be used within ChildNavigationLock");
  }
  return context;
}

export default function ChildNavigationLock({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [locked, setLocked] = useState(() => isLearningPath(pathname));
  const [gateOpen, setGateOpen] = useState(false);
  const [completedPath, setCompletedPath] = useState<string | null>(null);
  const [pendingDestination, setPendingDestination] = useState<string | null>(null);
  const [parentCheck, setParentCheck] = useState(() => createParentCheckQuestion());
  const [answer, setAnswer] = useState("");
  const [gateError, setGateError] = useState("");
  const answerRef = useRef<HTMLInputElement>(null);
  const initializedRef = useRef(false);
  const exitingToHomeRef = useRef(false);
  const authorizedDestinationRef = useRef<string | null>(null);
  const lastAllowedPathRef = useRef("/home");
  const currentLearningPathRef = useRef(pathname);
  const navigationLocked = locked || isLearningPath(pathname);
  const activityCompleted = completedPath === pathname;
  const markCompleted = useCallback(() => {
    sessionStorage.setItem(COMPLETED_PATH_KEY, pathname);
    setCompletedPath(pathname);
  }, [pathname]);

  useEffect(() => {
    if (!initializedRef.current) {
      initializedRef.current = true;
      if (pathname === "/home") {
        sessionStorage.removeItem(LOCK_KEY);
        sessionStorage.removeItem(LAST_PATH_KEY);
        sessionStorage.removeItem(COMPLETED_PATH_KEY);
        lastAllowedPathRef.current = "/home";
        currentLearningPathRef.current = "/home";
        setLocked(false);
        setCompletedPath(null);
        return;
      }

      const savedCompletedPath = sessionStorage.getItem(COMPLETED_PATH_KEY);
      if (savedCompletedPath && isLearningPath(savedCompletedPath)) {
        setCompletedPath(savedCompletedPath);
      }

      const savedPath = sessionStorage.getItem(LAST_PATH_KEY);
      if (savedPath && isLearningPath(new URL(savedPath, window.location.origin).pathname)) {
        lastAllowedPathRef.current = savedPath;
      }

      const persistedLock = sessionStorage.getItem(LOCK_KEY) === "locked";
      if (persistedLock) setLocked(true);

      if (isLearningPath(pathname)) {
        if (persistedLock && savedPath) {
          const savedPathname = new URL(savedPath, window.location.origin).pathname;
          if (
            isLearningPath(savedPathname) &&
            getLearningPlatform(savedPathname) !== getLearningPlatform(pathname) &&
            savedCompletedPath !== savedPathname
          ) {
            currentLearningPathRef.current = savedPath;
            setPendingDestination(`${pathname}${window.location.search}`);
            setGateOpen(true);
            router.replace(savedPath);
            return;
          }
        }

        sessionStorage.setItem(LOCK_KEY, "locked");
        const currentPath = `${window.location.pathname}${window.location.search}`;
        currentLearningPathRef.current = currentPath;
        lastAllowedPathRef.current = currentPath;
        sessionStorage.setItem(LAST_PATH_KEY, lastAllowedPathRef.current);
        setLocked(true);
      } else if (persistedLock) {
        const lastAllowedPath = new URL(lastAllowedPathRef.current, window.location.origin).pathname;
        if (savedCompletedPath === lastAllowedPath) {
          sessionStorage.removeItem(LOCK_KEY);
          sessionStorage.removeItem(LAST_PATH_KEY);
          sessionStorage.removeItem(COMPLETED_PATH_KEY);
          setLocked(false);
          setCompletedPath(null);
          return;
        }

        setGateOpen(true);
        router.replace(lastAllowedPathRef.current);
        return;
      }
    }

    if (exitingToHomeRef.current) {
      if (pathname === "/home") {
        exitingToHomeRef.current = false;
        lastAllowedPathRef.current = "/home";
        currentLearningPathRef.current = "/home";
      }
      return;
    }

    if (pathname === "/home" && !locked) {
      lastAllowedPathRef.current = "/home";
      currentLearningPathRef.current = "/home";
      return;
    }

    if (isLearningPath(pathname)) {
      const currentPath = `${window.location.pathname}${window.location.search}`;
      const previousPath = currentLearningPathRef.current;
      const previousPathname = new URL(previousPath, window.location.origin).pathname;
      const authorizedDestination = authorizedDestinationRef.current;
      if (
        authorizedDestination &&
        (pathname === authorizedDestination ||
          getLearningPlatform(pathname) === getLearningPlatform(authorizedDestination))
      ) {
        authorizedDestinationRef.current = null;
        currentLearningPathRef.current = currentPath;
        lastAllowedPathRef.current = currentPath;
        sessionStorage.setItem(LOCK_KEY, "locked");
        sessionStorage.setItem(LAST_PATH_KEY, currentPath);
        setLocked(true);
        return;
      }

      const isLeavingPlatform =
        isLearningPath(previousPathname) &&
        getLearningPlatform(previousPathname) !== getLearningPlatform(pathname);

      if (isLeavingPlatform && completedPath !== previousPathname) {
        setPendingDestination(currentPath);
        setGateOpen(true);
        router.replace(previousPath);
        return;
      }

      currentLearningPathRef.current = currentPath;
      lastAllowedPathRef.current = currentPath;
      sessionStorage.setItem(LOCK_KEY, "locked");
      sessionStorage.setItem(LAST_PATH_KEY, lastAllowedPathRef.current);
      if (!locked) setLocked(true);
      return;
    }

    if (locked) {
      const lastAllowedPath = new URL(lastAllowedPathRef.current, window.location.origin).pathname;
      if (completedPath === lastAllowedPath) {
        sessionStorage.removeItem(LOCK_KEY);
        sessionStorage.removeItem(LAST_PATH_KEY);
        sessionStorage.removeItem(COMPLETED_PATH_KEY);
        setLocked(false);
        setCompletedPath(null);
        lastAllowedPathRef.current = "/home";
        currentLearningPathRef.current = "/home";
        return;
      }

      setGateOpen(true);
      router.replace(lastAllowedPathRef.current);
    }
  }, [completedPath, locked, pathname, router]);

  useEffect(() => {
    if (!navigationLocked || activityCompleted) return;

    function handlePopState() {
      const destinationPath = window.location.pathname;
      const currentPathname = new URL(currentLearningPathRef.current, window.location.origin).pathname;
      const isLeavingPlatform =
        isLearningPath(currentPathname) &&
        (!isLearningPath(destinationPath) ||
          getLearningPlatform(currentPathname) !== getLearningPlatform(destinationPath));

      if (isLeavingPlatform && completedPath !== currentPathname) {
        setPendingDestination(`${window.location.pathname}${window.location.search}${window.location.hash}`);
        setGateOpen(true);
        router.replace(currentLearningPathRef.current);
      }
    }

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [activityCompleted, completedPath, navigationLocked, router]);

  const openParentGate = useCallback((destination: string) => {
    setParentCheck(createParentCheckQuestion());
    setAnswer("");
    setGateError("");
    setPendingDestination(destination);
    setGateOpen(true);
  }, []);

  useEffect(() => {
    if (gateOpen) answerRef.current?.focus();
  }, [gateOpen]);

  function handleGateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (Number(answer) !== parentCheck.answer) {
      setGateError("That answer didn't match. Please try again or choose Keep learning.");
      return;
    }

    setGateOpen(false);

    const destination = pendingDestination ?? "/home";
    setPendingDestination(null);
    const target = new URL(destination, window.location.origin);
    if (target.origin !== window.location.origin) {
      sessionStorage.removeItem(LOCK_KEY);
      sessionStorage.removeItem(LAST_PATH_KEY);
      sessionStorage.removeItem(COMPLETED_PATH_KEY);
      setLocked(false);
      setCompletedPath(null);
      window.location.assign(target.href);
      return;
    }

    const targetPath = `${target.pathname}${target.search}${target.hash}`;
    if (isLearningPath(target.pathname)) {
      sessionStorage.setItem(LOCK_KEY, "locked");
      sessionStorage.setItem(LAST_PATH_KEY, targetPath);
      sessionStorage.removeItem(COMPLETED_PATH_KEY);
      authorizedDestinationRef.current = target.pathname;
      currentLearningPathRef.current = targetPath;
      lastAllowedPathRef.current = targetPath;
      setLocked(true);
      setCompletedPath(null);
    } else {
      sessionStorage.removeItem(LOCK_KEY);
      sessionStorage.removeItem(LAST_PATH_KEY);
      sessionStorage.removeItem(COMPLETED_PATH_KEY);
      exitingToHomeRef.current = target.pathname === "/home";
      setLocked(false);
      setCompletedPath(null);
      if (target.pathname === "/home") {
        currentLearningPathRef.current = "/home";
        lastAllowedPathRef.current = "/home";
      }
    }
    router.push(targetPath);
  }

  function closeParentGate() {
    setGateOpen(false);
    setPendingDestination(null);
  }

  function handleClickCapture(event: MouseEvent<HTMLDivElement>) {
    if (!navigationLocked || activityCompleted || !(event.target instanceof Element)) return;
    const anchor = event.target.closest("a[href]");
    if (!anchor) return;

    const rawHref = anchor.getAttribute("href") ?? "";
    if (rawHref.startsWith("#")) return;

    const destination = new URL(rawHref, window.location.href);
    const currentPathname = window.location.pathname;
    const isLeavingPlatform =
      !isLearningPath(destination.pathname) ||
      getLearningPlatform(destination.pathname) !== getLearningPlatform(currentPathname);
    if (destination.origin !== window.location.origin || isLeavingPlatform) {
      event.preventDefault();
      event.stopPropagation();
      openParentGate(destination.href);
    }
  }

  function handleGateKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeParentGate();
      return;
    }

    if (event.key !== "Tab") return;
    const focusable = event.currentTarget.querySelectorAll<HTMLElement>(
      'input:not([disabled]), button:not([disabled])',
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) return;

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <NavigationLockContext.Provider value={{ locked: navigationLocked && !activityCompleted, markCompleted }}>
      <div onClickCapture={handleClickCapture}>
        {children}
        {gateOpen && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-stone-900/60 p-4">
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="parent-gate-title"
              aria-describedby="parent-gate-description"
              onKeyDown={handleGateKeyDown}
              className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl"
            >
              <h2 id="parent-gate-title" className="text-xl font-extrabold text-stone-800">
                Parent check
              </h2>
              <p id="parent-gate-description" className="mt-2 text-sm text-stone-600">
                To leave learning, ask a grown-up to solve this:
              </p>
              <form onSubmit={handleGateSubmit} className="mt-4">
                <label htmlFor="parent-gate-answer" className="block text-center text-2xl font-bold text-amber-800">
                  {parentCheck.prompt}
                </label>
                <input
                  ref={answerRef}
                  id="parent-gate-answer"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={answer}
                  onChange={(event) => {
                    setAnswer(event.target.value);
                    setGateError("");
                  }}
                  className="mt-4 w-full rounded-xl border-2 border-stone-200 px-4 py-3 text-center text-lg focus:border-amber-500 focus:outline-none"
                  autoComplete="off"
                  aria-invalid={Boolean(gateError)}
                  aria-describedby={gateError ? "parent-gate-error" : undefined}
                />
                {gateError && (
                  <p id="parent-gate-error" role="alert" className="mt-2 text-sm text-red-700">
                    {gateError}
                  </p>
                )}
                <div className="mt-5 flex gap-3">
                  <button
                    type="button"
                    onClick={closeParentGate}
                    className="flex-1 rounded-xl bg-stone-100 px-4 py-3 font-bold text-stone-700 hover:bg-stone-200"
                  >
                    Keep learning
                  </button>
                  <button
                    type="submit"
                    className="flex-1 rounded-xl bg-amber-500 px-4 py-3 font-bold text-white hover:bg-amber-600"
                  >
                    Exit activity
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
      </div>
    </NavigationLockContext.Provider>
  );
}
