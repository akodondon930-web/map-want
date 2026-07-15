import type { Context, Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";

const STORE_NAME = "futari-map-data";
const PINS_KEY = "pins.json";

function store() {
  return getStore(STORE_NAME);
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

async function loadPins(): Promise<any[]> {
  const data = await store().get(PINS_KEY, { type: "json" });
  return Array.isArray(data) ? data : [];
}

async function savePins(pins: any[]) {
  await store().setJSON(PINS_KEY, pins);
}

function getIdFromPath(pathname: string): string | null {
  const match = pathname.match(/\/api\/pins\/([^/]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export default async (req: Request) => {
  const url = new URL(req.url);
  const id = getIdFromPath(url.pathname);

  if (req.method === "GET") {
    const pins = await loadPins();
    return json(pins);
  }

  if (req.method === "POST") {
    const body = await req.json();
    const pins = await loadPins();
    const now = new Date().toISOString();
    const pin = {
      id: crypto.randomUUID(),
      lat: body.lat,
      lng: body.lng,
      title: (body.title || "").toString().slice(0, 200),
      note: (body.note || "").toString().slice(0, 2000),
      addedBy: (body.addedBy || "").toString().slice(0, 100),
      createdAt: now,
      visited: false,
      visitedAt: null,
      photos: [],
    };
    pins.push(pin);
    await savePins(pins);
    return json(pin, 201);
  }

  if (req.method === "PATCH" && id) {
    const body = await req.json();
    const pins = await loadPins();
    const idx = pins.findIndex((p) => p.id === id);
    if (idx === -1) return json({ error: "not found" }, 404);

    const pin = pins[idx];
    if (typeof body.title === "string") pin.title = body.title.slice(0, 200);
    if (typeof body.note === "string") pin.note = body.note.slice(0, 2000);
    if (typeof body.visited === "boolean") {
      pin.visited = body.visited;
      pin.visitedAt = body.visited ? new Date().toISOString() : null;
    }
    pins[idx] = pin;
    await savePins(pins);
    return json(pin);
  }

  if (req.method === "DELETE" && id) {
    const pins = await loadPins();
    const idx = pins.findIndex((p) => p.id === id);
    if (idx === -1) return json({ error: "not found" }, 404);
    const [removed] = pins.splice(idx, 1);
    await savePins(pins);

    const photoStore = getStore("futari-map-photos");
    await Promise.all(
      (removed.photos || []).map((p: any) => photoStore.delete(p.id).catch(() => {}))
    );

    return json({ ok: true });
  }

  return json({ error: "method not allowed" }, 405);
};

export const config: Config = {
  path: ["/api/pins", "/api/pins/*"],
};
