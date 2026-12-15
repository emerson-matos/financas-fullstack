import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const SOURCE = readFileSync(join(__dirname, "sw.js"), "utf8");
const ORIGIN = "https://financas.test";

type Listener = (event: FakeEvent) => void;
type FakeEvent = {
  request?: Request;
  respondWith: (p: Promise<Response>) => void;
  waitUntil: (p: Promise<unknown>) => void;
};

// Minimal CacheStorage: cacheName -> (url -> Response).
function makeCaches(initial: Record<string, Record<string, Response>> = {}) {
  const store = new Map<string, Map<string, Response>>(
    Object.entries(initial).map(([k, v]) => [k, new Map(Object.entries(v))]),
  );
  const keyOf = (req: Request | string) =>
    new URL(typeof req === "string" ? req : req.url, ORIGIN).href;
  const open = async (name: string) => {
    if (!store.has(name)) store.set(name, new Map());
    const c = store.get(name)!;
    return {
      add: async (req: Request | string) => {
        c.set(keyOf(req), await fetchMock(req));
      },
      put: async (req: Request | string, res: Response) => {
        c.set(keyOf(req), res);
      },
    };
  };
  return {
    store,
    open,
    keys: async () => [...store.keys()],
    delete: async (name: string) => store.delete(name),
    match: async (req: Request | string, opts?: { cacheName?: string }) => {
      const names = opts?.cacheName ? [opts.cacheName] : [...store.keys()];
      for (const n of names) {
        const hit = store.get(n)?.get(keyOf(req));
        if (hit) return hit.clone();
      }
      return undefined;
    },
  };
}

type FetchFn = (input: Request | string) => Promise<Response>;
let fetchMock: ReturnType<typeof vi.fn<FetchFn>>;

function loadSw(caches: ReturnType<typeof makeCaches>) {
  const listeners: Record<string, Listener> = {};
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, fn: Listener) => (listeners[type] = fn),
    skipWaiting: vi.fn(async () => {}),
    clients: { claim: vi.fn(async () => {}) },
  };
  // In a real worker, relative URLs resolve against the SW's location.
  const SwRequest = class extends Request {
    constructor(input: RequestInfo | URL, init?: RequestInit) {
      super(typeof input === "string" ? new URL(input, ORIGIN) : input, init);
    }
  };
  new Function("self", "caches", "fetch", "Request", SOURCE)(
    self,
    caches,
    fetchMock,
    SwRequest,
  );
  return listeners;
}

async function dispatch(listener: Listener, request?: Request) {
  let responded: Promise<Response> | undefined;
  const waits: Promise<unknown>[] = [];
  listener({
    request,
    respondWith: (p) => (responded = p),
    waitUntil: (p) => waits.push(p),
  });
  const response = responded ? await responded : undefined;
  await Promise.all(waits);
  return { responded: responded !== undefined, response };
}

// Request.mode can't be set to "navigate" in the constructor.
const navigate = (path: string) => {
  const req = new Request(new URL(path, ORIGIN));
  Object.defineProperty(req, "mode", { value: "navigate" });
  return req;
};

const page = (body: string, init: ResponseInit = {}) => {
  const res = new Response(body, { status: 200, ...init });
  Object.defineProperty(res, "type", { value: "basic" });
  return res;
};

describe("service worker", () => {
  beforeEach(() => {
    fetchMock = vi.fn<FetchFn>(async () => page("fresh"));
  });

  it("uses a versioned cache and deletes old caches on activate", async () => {
    const caches = makeCaches({ "financas-cache-v1": { [`${ORIGIN}/`]: page("old") } });
    const sw = loadSw(caches);

    await dispatch(sw.install);
    await dispatch(sw.activate);

    const names = [...caches.store.keys()];
    expect(names).not.toContain("financas-cache-v1");
    expect(names).toHaveLength(1);
    expect(names[0]).toMatch(/v\d+$/);
  });

  it("serves navigations from the network even when a cached copy exists", async () => {
    const caches = makeCaches();
    const sw = loadSw(caches);
    await dispatch(sw.install);
    fetchMock.mockResolvedValueOnce(page("new deploy"));

    const { response } = await dispatch(sw.fetch, navigate("/"));

    expect(await response!.text()).toBe("new deploy");
  });

  it("falls back to the cached landing page only when offline", async () => {
    const caches = makeCaches();
    const sw = loadSw(caches);
    fetchMock.mockResolvedValueOnce(page("landing"));
    await dispatch(sw.install);
    fetchMock.mockRejectedValueOnce(new TypeError("offline"));

    const { response } = await dispatch(sw.fetch, navigate("/dashboard"));

    expect(await response!.text()).toBe("landing");
  });

  it("does not cache authenticated pages", async () => {
    const caches = makeCaches();
    const sw = loadSw(caches);
    await dispatch(sw.install);
    fetchMock.mockResolvedValueOnce(page("my dashboard"));

    await dispatch(sw.fetch, navigate("/dashboard"));

    const cached = [...caches.store.values()].flatMap((c) => [...c.keys()]);
    expect(cached).toEqual([`${ORIGIN}/`]);
  });

  it("does not replace the offline copy with a redirect away from /", async () => {
    const caches = makeCaches();
    const sw = loadSw(caches);
    fetchMock.mockResolvedValueOnce(page("landing"));
    await dispatch(sw.install);
    const redirected = page("dashboard");
    Object.defineProperty(redirected, "redirected", { value: true });
    fetchMock.mockResolvedValueOnce(redirected);

    await dispatch(sw.fetch, navigate("/"));

    const cached = await caches.match("/");
    expect(await cached!.text()).toBe("landing");
  });

  it("does not intercept API calls or other non-navigation requests", async () => {
    const sw = loadSw(makeCaches());

    expect((await dispatch(sw.fetch, new Request(`${ORIGIN}/api/budgets`))).responded).toBe(false);
    expect((await dispatch(sw.fetch, navigate("/api/budgets"))).responded).toBe(false);
    expect((await dispatch(sw.fetch, new Request(`${ORIGIN}/_next/static/a.js`))).responded).toBe(false);
  });
});
