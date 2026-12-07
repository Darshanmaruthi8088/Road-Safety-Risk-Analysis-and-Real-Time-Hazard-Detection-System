import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_FILTERS, hasActiveFilters, initialSelection, selectionCity, selectionReducer as reduce } from "./severitySelection.js";
import { syncMapView } from "./mapView.js";

const start = (state, requestId, source) => reduce(state, { type: "start", requestId, source });
const resolve = (state, requestId, source, data) => reduce(state, { type: "resolved", requestId, source, data });
const found = (state, requestId) => reduce(state, {
  type: "location-found", requestId, source: "location",
  location: { latitude: 12.936, longitude: 77.561 },
});
const zones = [{ latitude: 28.6, longitude: 77.2 }];
const fakeMap = () => ({
  calls: [],
  setView(...args) { this.calls.push(["setView", ...args]); },
  fitBounds(...args) { this.calls.push(["fitBounds", ...args]); },
});

test("initial all-records response leaves the index unselected", () => {
  const state = resolve(initialSelection, 0, "filters", { severity_index: 0.533 });
  assert.strictEqual(state, initialSelection);
  assert.equal(state.source, "idle");
  assert.equal(state.data, null);
});

test("a slower previous city response cannot replace a newer filter selection", () => {
  let state = start(initialSelection, 1, "filters");
  state = start(state, 2, "filters");
  const pending = state;
  state = resolve(state, 1, "filters", { severity_index: 0.535 });
  assert.strictEqual(state, pending);
  assert.equal(state.status, "loading");
  state = resolve(state, 2, "filters", { severity_index: 0.533 });
  assert.equal(state.data.severity_index, 0.533);
  assert.equal(state.status, "ready");
});

test("location becomes the active index even when all-records data arrives later", () => {
  let state = start(initialSelection, 1, "location");
  state = found(state, 1);
  state = resolve(state, 1, "location", { risk_score: 0.564 });
  const located = state;
  state = resolve(state, 1, "filters", { severity_index: 0.533 });
  assert.strictEqual(state, located);
  assert.equal(state.data.risk_score, 0.564);
});

test("selecting a filter discards late geolocation, location results, and errors", () => {
  let state = start(initialSelection, 1, "location");
  state = start(state, 2, "filters");
  state = resolve(state, 2, "filters", { severity_index: 1 });
  const filtered = state;
  state = found(state, 1);
  state = resolve(state, 1, "location", { risk_score: 0.564 });
  state = reduce(state, { type: "failed", requestId: 1, source: "location", error: "Old timeout" });
  assert.strictEqual(state, filtered);
  assert.equal(state.location, null);
});

test("reset clears the index and focus and ignores requests still in flight", () => {
  let state = found(start(initialSelection, 1, "location"), 1);
  state = resolve(state, 1, "location", { risk_score: 0.564 });
  state = start(state, 2, "idle");
  state = resolve(state, 1, "location", { risk_score: 0.564 });
  state = resolve(state, 2, "filters", { severity_index: 0.533 });
  assert.equal(state.source, "idle");
  assert.equal(state.data, null);
  assert.equal(state.location, null);
});

test("only real filters activate the index, including when the last one is cleared", () => {
  assert.equal(hasActiveFilters(DEFAULT_FILTERS), false);
  for (const [field, value] of Object.entries({ city: "Delhi", severity: "fatal", weather: "rain", time_period: "Morning" })) {
    const selected = { ...DEFAULT_FILTERS, [field]: value };
    assert.equal(hasActiveFilters(selected), true);
    assert.equal(hasActiveFilters({ ...selected, [field]: "All" }), false);
  }
});

test("identical coordinates on repeat detection create a fresh focus and zoom again", () => {
  const map = fakeMap();
  const first = found(start(initialSelection, 1, "location"), 1);
  syncMapView(map, zones, first.location);
  const second = found(start(first, 2, "location"), 2);
  assert.notEqual(first.location.requestId, second.location.requestId);
  syncMapView(map, zones, second.location);
  assert.deepEqual(map.calls, [
    ["setView", [12.936, 77.561], 12],
    ["setView", [12.936, 77.561], 12],
  ]);
});

test("late map zones cannot pull the map away from an active detected location", () => {
  const map = fakeMap();
  const state = found(start(initialSelection, 1, "location"), 1);
  syncMapView(map, [], state.location);
  syncMapView(map, zones, state.location);
  assert.equal(map.calls.length, 2);
  assert.ok(map.calls.every(([method]) => method === "setView"));
});

test("switching to filters fits their cells rather than the old location", () => {
  const map = fakeMap();
  let state = found(start(initialSelection, 1, "location"), 1);
  state = start(state, 2, "filters");
  syncMapView(map, zones, state.location);
  assert.deepEqual(map.calls, [["fitBounds", [[28.6, 77.2]], { padding: [24, 24], maxZoom: 12 }]]);
  syncMapView(map, [], null);
  assert.equal(map.calls.length, 1);
});

test("a failed or empty lookup cannot retain a previous measured index", () => {
  let state = resolve(start(initialSelection, 1, "filters"), 1, "filters", { severity_index: 0.533 });
  state = start(state, 2, "location");
  state = reduce(state, { type: "failed", requestId: 2, source: "location", error: "Location unavailable" });
  assert.equal(state.data, null);
  assert.equal(state.status, "error");
  state = start(state, 3, "filters");
  state = resolve(state, 3, "filters", { severity_index: null, total_accidents: 0 });
  assert.equal(state.data.severity_index, null);
  assert.equal(state.error, "");
});

test("the city label follows the active index rather than a previous selection", () => {
  const filters = { ...DEFAULT_FILTERS, city: "Delhi" };
  assert.equal(selectionCity(initialSelection, filters), "No city selected");
  const filtered = start(initialSelection, 1, "filters");
  assert.equal(selectionCity(filtered, filters), "Delhi");
  assert.equal(selectionCity(filtered, DEFAULT_FILTERS), "All cities");
  let located = start(filtered, 2, "location");
  assert.equal(selectionCity(located, filters), "Detecting city...");
  located = resolve(located, 2, "location", { risk_score: 0.564, city: "Bangalore" });
  assert.equal(selectionCity(located, filters), "Bangalore");
  assert.equal(selectionCity(start(located, 3, "idle"), filters), "No city selected");
});
