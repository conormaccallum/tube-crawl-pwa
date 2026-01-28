import { NextResponse } from "next/server";

const TFL_BASE = "https://api.tfl.gov.uk";

function tflParams() {
  const p = new URLSearchParams();
  if (process.env.TFL_APP_ID) p.set("app_id", process.env.TFL_APP_ID);
  if (process.env.TFL_APP_KEY) p.set("app_key", process.env.TFL_APP_KEY);
  return p;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const query = (url.searchParams.get("query") || "").trim();
  if (!query) return NextResponse.json({ stations: [] });

  const params = tflParams();
  // IMPORTANT: no hubs
  params.set("includeHubs", "false");
  params.set("modes", "tube");

  const r = await fetch(
    `${TFL_BASE}/StopPoint/Search/${encodeURIComponent(query)}?${params.toString()}`,
    { next: { revalidate: 0 } }
  );

  if (!r.ok) return NextResponse.json({ error: "TfL search failed" }, { status: 502 });

  const data = await r.json();

  // Only accept "real" station StopPoint ids (940GZZ...)
  const stations = (data.matches || [])
    .filter((m: any) => typeof m.id === "string" && m.id.startsWith("940GZZ"))
    .slice(0, 10)
    .map((m: any) => ({ id: m.id, name: m.name }));

  return NextResponse.json({ stations });
}


