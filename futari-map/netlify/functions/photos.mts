import type { Context, Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";

const PHOTO_STORE = "futari-map-photos";
const DATA_STORE = "futari-map-data";
const PINS_KEY = "pins.json";

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

function getIdFromPath(pathname: string): string | null {
  const match = pathname.match(/\/api\/photos\/([^/]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

async function loadPins(): Promise<any[]> {
  const data = await getStore(DATA_STORE).get(PINS_KEY, { type: "json" });
  return Array.isArray(data) ? data : [];
}

async function savePins(pins: any[]) {
  await getStore(DATA_STORE).setJSON(PINS_KEY, pins);
}

export default async (req: Request) => {
  const url = new URL(req.url);
  const id = getIdFromPath(url.pathname);

  // Serve a stored photo
  if (req.method === "GET" && id) {
    const store = getStore(PHOTO_STORE);
    const result = await store.getWithMetadata(id, { type: "arrayBuffer" });
    if (!result || !result.data) return new Response("Not found", { status: 404 });
    const contentType = (result.metadata && (result.metadata as any).contentType) || "image/jpeg";
    return new Response(result.data as ArrayBuffer, {
      status: 200,
      headers: {
        "content-type": contentType,
        "cache-control": "public, max-age=31536000, immutable",
      },
    });
  }

  // Upload a new photo for a pin
  if (req.method === "POST") {
    const body = await req.json();
    const { pinId, dataUrl, addedBy } = body;
    if (!pinId || !dataUrl) return json({ error: "pinId and dataUrl required" }, 400);

    const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
    if (!match) return json({ error: "invalid dataUrl" }, 400);
    const contentType = match[1];
    const base64 = match[2];
    const buffer = Buffer.from(base64, "base64");

    if (buffer.byteLength > 6 * 1024 * 1024) {
      return json({ error: "photo too large" }, 413);
    }

    const photoId = crypto.randomUUID();
    const store = getStore(PHOTO_STORE);
    await store.set(photoId, buffer, { metadata: { contentType, pinId } });

    const pins = await loadPins();
    const idx = pins.findIndex((p) => p.id === pinId);
    if (idx === -1) {
      await store.delete(photoId);
      return json({ error: "pin not found" }, 404);
    }
    const photo = {
      id: photoId,
      addedBy: (addedBy || "").toString().slice(0, 100),
      createdAt: new Date().toISOString(),
    };
    pins[idx].photos = pins[idx].photos || [];
    pins[idx].photos.push(photo);
    await savePins(pins);

    return json(photo, 201);
  }

  // Delete a photo
  if (req.method === "DELETE" && id) {
    const url2 = new URLSearchParams(url.search);
    const pinId = url2.get("pinId");
    const store = getStore(PHOTO_STORE);
    await store.delete(id);

    if (pinId) {
      const pins = await loadPins();
      const idx = pins.findIndex((p) => p.id === pinId);
      if (idx !== -1) {
        pins[idx].photos = (pins[idx].photos || []).filter((p: any) => p.id !== id);
        await savePins(pins);
      }
    }
    return json({ ok: true });
  }

  return json({ error: "method not allowed" }, 405);
};

export const config: Config = {
  path: ["/api/photos", "/api/photos/*"],
};
