"use client";

import { useState } from "react";

type RouteEntry = {
  stationId: string;
  stationName: string;
  minutes?: number;
  pubName: string;
  pubAddress?: string;
  pubMapsUrl?: string | null;
};
type StationHit = { id: string; name: string };
type ReachableStation = { id: string; name: string; lat: number; lon: number; minutes: number };
type Pub = { name: string; lat: number; lon: number; address: string };

function pickRandom<T>(arr: T[]) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export default function Home() {
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<StationHit[]>([]);
  const [currentStation, setCurrentStation] = useState<StationHit | null>(null);

  const [reachable, setReachable] = useState<ReachableStation[]>([]);
  const [chosenStation, setChosenStation] = useState<ReachableStation | null>(null);

  const [pubs, setPubs] = useState<Pub[]>([]);
  const [chosenPub, setChosenPub] = useState<Pub | null>(null);

const [loadingStations, setLoadingStations] = useState(false);
const [loadingPubs, setLoadingPubs] = useState(false);
const [routeStart, setRouteStart] = useState<StationHit | null>(null);
const [route, setRoute] = useState<RouteEntry[]>([]);
const [pubRadiusUsed, setPubRadiusUsed] = useState<number | null>(null);

function resetAll() {
  setQuery("");
  setSearchResults([]);
  setCurrentStation(null);
	setPubRadiusUsed(null);

  setReachable([]);
  setChosenStation(null);

  setPubs([]);
  setChosenPub(null);

  setLoadingStations(false);
  setLoadingPubs(false);

  setRouteStart(null);
  setRoute([]);
}

  async function doSearch() {
    setCurrentStation(null);
    setReachable([]);
    setChosenStation(null);
    setPubs([]);
    setChosenPub(null);

    const r = await fetch(`/api/tfl/search?query=${encodeURIComponent(query.trim())}`);
    const data = await r.json();
    setSearchResults(data.stations || []);
  }

async function setStartStation(st: StationHit) {

 // If this is a fresh crawl (no start yet), set Start and clear history
if (!routeStart) {
  setRouteStart(st);
  setRoute([]);
}

 setCurrentStation(st);
  setReachable([]);
  setChosenStation(null);
  setPubs([]);
  setChosenPub(null);

  setLoadingStations(true);

  try {
    const r = await fetch(`/api/tfl/reachable?fromId=${encodeURIComponent(st.id)}`);
    const data = await r.json();
    setReachable(data.options || []);
  } finally {
    setLoadingStations(false);
  }
}

async function spinStation() {
  if (reachable.length === 0) return;

  const next = pickRandom(reachable);
  setChosenStation(next);

  setPubs([]);
  setChosenPub(null);
setPubRadiusUsed(null);

  setLoadingPubs(true);

  try {
const r = await fetch(`/api/pubs?lat=${next.lat}&lon=${next.lon}`);
const data = await r.json();
setPubs(data.pubs || []);
setPubRadiusUsed(typeof data.radiusUsed === "number" ? data.radiusUsed : null);
  } finally {
    setLoadingPubs(false);
  }
}
async function nextTurn() {
  if (!chosenStation) return;
setPubRadiusUsed(null);

// Add to route history (station + pub) when moving to next stop
if (chosenPub) {
  setRoute((prev) => [
    ...prev,
    {
      stationId: chosenStation.id,
      stationName: chosenStation.name,
      minutes: chosenStation.minutes,
      pubName: chosenPub.name,
      pubAddress: chosenPub.address,
      pubMapsUrl: googleMapsLink ?? null,
    },
  ]);
}

  const st: StationHit = { id: chosenStation.id, name: chosenStation.name };

  // make it the new current station
  setCurrentStation(st);

  // CLEAR SEARCH UI
  setQuery("");
  setSearchResults([]);

  // reset downstream state
  setReachable([]);
  setChosenStation(null);
  setPubs([]);
  setChosenPub(null);

  // load new reachable options
  setLoadingStations(true);
  try {
    const r = await fetch(`/api/tfl/reachable?fromId=${encodeURIComponent(st.id)}`);
    const data = await r.json();
    setReachable(data.options || []);
  } finally {
    setLoadingStations(false);
  }
}

  function spinPub() {
    if (pubs.length === 0) return;
    setChosenPub(pickRandom(pubs));
  }

  const googleMapsLink = chosenPub
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        `${chosenPub.name} ${chosenPub.address || ""}`.trim()
      )}`
    : null;

  return (
<main className="min-h-screen p-4 flex justify-center">
  <div className="w-full max-w-5xl flex gap-6">
<div className="flex-1 max-w-md space-y-4">

        <h1 className="text-2xl font-semibold text-center">Tube Crawl Generator</h1>

        {/* START STATION SEARCH */}
        <div className="rounded-xl border p-4 space-y-3">
          <label className="text-sm font-medium">Start station</label>

          <div className="flex gap-2">
            <input
              className="flex-1 rounded-lg border px-3 py-2"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. Victoria"
            />

            <button
              className="rounded-lg bg-black text-white px-4 py-2 disabled:opacity-50"
              onClick={doSearch}
              disabled={!query.trim()}
            >
              Search
            </button>
          </div>

          {searchResults.length > 0 && (
            <div className="space-y-2">
              <div className="text-sm text-gray-600">Pick a station:</div>

              <div className="max-h-48 overflow-auto rounded-lg border">
                {searchResults.map((s) => (
                  <button
                    key={s.id}
                    className="w-full text-left px-3 py-2 hover:bg-gray-50"
                    onClick={() => setStartStation(s)}
                  >
                    {s.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {currentStation && (
            <div className="text-sm">
              Current: <span className="font-medium">{currentStation.name}</span>
            </div>
          )}
        </div>

        {/* SPIN NEXT STATION */}
        <div className="rounded-xl border p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium">Next station (≤ 10 mins)</div>
              <div className="text-xs text-gray-600">{reachable.length} options loaded</div>
            </div>

            <button
              className="rounded-lg bg-black text-white px-4 py-2 disabled:opacity-50"
              disabled={reachable.length === 0}
              onClick={spinStation}
            >
              Spin station
            </button>
          </div>
{loadingStations && (
  <div className="text-sm text-gray-800">Loading station options…</div>
)}

{chosenStation && (
  <div className="rounded-lg bg-black text-white p-3">
    <div className="text-sm text-white">Chosen station</div>
    <div className="text-lg font-semibold">
      {chosenStation.name}{" "}
      <span className="text-sm font-normal text-white">({chosenStation.minutes}m)</span>
    </div>

    
  </div>
)}

        </div>

        {/* SPIN PUB */}
        <div className="rounded-xl border p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium">Pub (≈ 5 min walk)</div>
              <div className="text-xs text-gray-600">{pubs.length} options loaded</div>
            </div>

            <button
              className="rounded-lg bg-black text-white px-4 py-2 disabled:opacity-50"
              disabled={pubs.length === 0}
              onClick={spinPub}
            >
              Spin pub
            </button>
          </div>
{loadingPubs && (
  <div className="text-sm text-gray-800">Loading pub options…</div>
)}

          {chosenPub && (
            <div className="rounded-lg bg-black text-white p-3">

              <div className="text-sm text-gray-600">Chosen pub</div>
{pubRadiusUsed !== null && pubRadiusUsed > 400 && (
  <div className="text-sm text-gray-800">
    No pubs within ~5 min walk — expanded search radius.
  </div>
)}

              <div className="text-lg font-semibold">{chosenPub.name}</div>

              {chosenPub.address && (
                <div className="text-sm text-white">{chosenPub.address}</div>

              )}

              {googleMapsLink && (
                <a
                  className="text-sm underline"
                  href={googleMapsLink}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open in Google Maps
                </a>
              )}
            </div>
          )}
        </div>

<div className="rounded-xl border p-4">
  <button
    onClick={nextTurn}
    className="w-full rounded-lg bg-black text-white px-4 py-3 disabled:opacity-50"
    disabled={!chosenPub || loadingStations || loadingPubs}
  >
    Next stop
  </button>
</div>

</div>

<div className="w-80 shrink-0 space-y-3">
  <div className="rounded-xl border bg-black text-white p-4 space-y-3">
    <div className="text-sm font-semibold">Route history</div>

    <div className="text-sm">
      <div className="font-semibold">Start</div>
      <div className="text-white">
        {routeStart ? routeStart.name : "—"}
      </div>
    </div>

    {route.length === 0 ? (
      <div className="text-sm text-white">No stops yet.</div>
    ) : (
      <div className="space-y-3">
        {route.map((r, idx) => (
          <div key={`${r.stationId}-${idx}`} className="rounded-lg border p-3">
            <div className="font-semibold">Stop {idx + 1}</div>

            <div className="mt-2 text-sm">
              <div className="text-white">Tube stop</div>
              <div className="text-white">
                {r.stationName}
                {typeof r.minutes === "number" ? ` (${r.minutes}m)` : ""}
              </div>
            </div>

            <div className="mt-2 text-sm">
              <div className="text-white">Pub</div>
              <div className="text-white">{r.pubName}</div>
              {r.pubAddress && <div className="text-gray-600">{r.pubAddress}</div>}
              {r.pubMapsUrl && (
                <a className="underline text-gray-600" href={r.pubMapsUrl} target="_blank" rel="noreferrer">
                  Maps
                </a>
              )}
            </div>
          </div>
        ))}
      </div>
    )}

    <button
      onClick={resetAll}
      className="w-full rounded-lg bg-black text-white px-4 py-3 disabled:opacity-50"
      disabled={!routeStart && route.length === 0 && !currentStation}
    >
      Reset
    </button>
  </div>
</div>


      </div>
    </main>
  );
}

