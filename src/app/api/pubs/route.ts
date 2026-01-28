import { NextResponse } from "next/server";

const OVERPASS_URL = "https://overpass-api.de/api/interpreter";
const RADIUS_M = parseInt(process.env.PUB_RADIUS_M || "400", 10);

export async function GET(req: Request) {
  const url = new URL(req.url);
  const lat = parseFloat(url.searchParams.get("lat") || "");
  const lon = parseFloat(url.searchParams.get("lon") || "");
  const radius = parseInt(url.searchParams.get("radius") || String(RADIUS_M), 10);

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return NextResponse.json({ pubs: [] });
  }

  const query = `
  [out:json][timeout:25];
  (
    node["amenity"="pub"](around:${radius},${lat},${lon});
    way["amenity"="pub"](around:${radius},${lat},${lon});
    relation["amenity"="pub"](around:${radius},${lat},${lon});
  );
  out center tags;
  `;

  const r = await fetch(OVERPASS_URL, {
    method: "POST",
    body: query,
    headers: { "Content-Type": "text/plain" },
    next: { revalidate: 0 },
  });

  if (!r.ok) return NextResponse.json({ error: "Overpass failed" }, { status: 502 });

  const data = await r.json();
function runQuery(radius: number) {
  return `
  [out:json][timeout:25];
  (
    node["amenity"="pub"](around:${radius},${lat},${lon});
    way["amenity"="pub"](around:${radius},${lat},${lon});
    relation["amenity"="pub"](around:${radius},${lat},${lon});
  );
  out center tags;
  `;
}

async function fetchPubs(rad: number) {
  const query = runQuery(rad);

  const r = await fetch(OVERPASS_URL, {
    method: "POST",
    body: query,
    headers: { "Content-Type": "text/plain" },
    next: { revalidate: 0 },
  });

  if (!r.ok) return [];

  const data = await r.json();

  const pubs = (data.elements || [])
    .map((el: any) => {
      const tags = el.tags || {};
      const name = tags.name;
      if (!name) return null;

      const pLat = el.lat ?? el.center?.lat;
      const pLon = el.lon ?? el.center?.lon;
      if (!Number.isFinite(pLat) || !Number.isFinite(pLon)) return null;

      const addr = [tags["addr:housenumber"], tags["addr:street"], tags["addr:postcode"]]
        .filter(Boolean)
        .join(" ");

      return { name, lat: pLat, lon: pLon, address: addr };
    })
    .filter(Boolean);

  // Deduplicate
  const seen = new Set<string>();
  const out = [];
  for (const p of pubs) {
    const key = `${p.name.toLowerCase()}_${p.lat.toFixed(4)}_${p.lon.toFixed(4)}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(p);
    }
  }

  return out.slice(0, 40);
}

let radiusUsed = radius;

let pubs = await fetchPubs(radiusUsed);

if (pubs.length === 0) {
  radiusUsed = 800;
  pubs = await fetchPubs(radiusUsed);
}

if (pubs.length === 0) {
  radiusUsed = 1200;
  pubs = await fetchPubs(radiusUsed);
}

return NextResponse.json({ pubs, radiusUsed });

}


