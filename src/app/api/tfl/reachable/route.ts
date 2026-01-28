import { NextResponse } from "next/server";

const TFL_BASE = "https://api.tfl.gov.uk";
const MAX_MINUTES = parseInt(process.env.MAX_TUBE_MINUTES || "10", 10);

function tflParams() {
  const p = new URLSearchParams();
  if (process.env.TFL_APP_ID) p.set("app_id", process.env.TFL_APP_ID);
  if (process.env.TFL_APP_KEY) p.set("app_key", process.env.TFL_APP_KEY);
  return p;
}

async function getStopPoint(stopId: string) {
  const params = tflParams();
  const r = await fetch(`${TFL_BASE}/StopPoint/${encodeURIComponent(stopId)}?${params.toString()}`, {
    next: { revalidate: 0 },
  });
  if (!r.ok) throw new Error("StopPoint lookup failed");
  const sp = await r.json();
  return { id: stopId, name: sp.commonName, lat: sp.lat, lon: sp.lon };
}

async function nearbyStops(lat: number, lon: number) {
  const params = tflParams();
  params.set("lat", String(lat));
  params.set("lon", String(lon));
  params.set("radius", "3000");
  params.set("stopTypes", "NaptanMetroStation");
  params.set("modes", "tube");

  const r = await fetch(`${TFL_BASE}/StopPoint?${params.toString()}`, { next: { revalidate: 0 } });
  if (!r.ok) throw new Error("Nearby StopPoint lookup failed");
  const data = await r.json();

  const stops = (data.stopPoints || []).map((p: any) => ({
    id: p.id,
    name: p.commonName ?? p.name,
    lat: p.lat,
    lon: p.lon,
    distance: p.distance ?? 999999,
  }));

  stops.sort((a: any, b: any) => a.distance - b.distance);
  return stops.slice(0, 25);
}
async function journeyMinutes(fromId: string, toId: string) {
  const params = tflParams();
  params.set("mode", "tube");
  params.set("journeyPreference", "LeastTime");
  params.set("timeIs", "Departing");
  params.set("walkingSpeed", "Average");
  params.set("nationalSearch", "false");

  const url = `${TFL_BASE}/Journey/JourneyResults/${encodeURIComponent(fromId)}/to/${encodeURIComponent(toId)}?${params.toString()}`;
  const r = await fetch(url, { next: { revalidate: 0 } });

  if (!r.ok) {
    return { minutes: null as number | null, status: r.status, url };
  }

  const data = await r.json();
  const journeys = data.journeys || [];
  if (!journeys.length) return { minutes: null as number | null, status: 204, url };

  const dur = journeys[0]?.duration;
  const minutes = typeof dur === "number" ? dur : null;
  return { minutes, status: 200, url };
}


export async function GET(req: Request) {
  const url = new URL(req.url);
  const fromId = (url.searchParams.get("fromId") || "").trim();
  if (!fromId) return NextResponse.json({ options: [] });

  try {
    const from = await getStopPoint(fromId);
    const nearby = await nearbyStops(from.lat, from.lon);

const options: any[] = [];
		let checked = 0;
	let ok = 0;
	let failed = 0;
const statusCounts: Record<number, number> = {};
let firstFail: { status: number; url: string } | null = null;
    for (const s of nearby) {
      if (s.id === from.id) continue;
checked++;
const jr = await journeyMinutes(from.id, s.id);

if (jr.minutes === null) {
  failed++;
  statusCounts[jr.status] = (statusCounts[jr.status] || 0) + 1;
  if (!firstFail) firstFail = { status: jr.status, url: jr.url };
  continue;
}

ok++;
if (jr.minutes >= 0 && jr.minutes <= MAX_MINUTES) options.push({ ...s, minutes: jr.minutes });

      await new Promise((res) => setTimeout(res, 150));
    }

    options.sort((a, b) => (a.minutes - b.minutes) || a.name.localeCompare(b.name));
    return NextResponse.json({
  from,
  options,
  maxMinutes: MAX_MINUTES,
  debug: { checked, ok, failed, statusCounts, firstFail  }
});

  } catch {
    return NextResponse.json({ error: "Reachable lookup failed" }, { status: 502 });
  }
}

