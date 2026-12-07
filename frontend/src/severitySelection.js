export const DEFAULT_FILTERS = {
  city: "All",
  severity: "All",
  weather: "All",
  time_period: "All",
};

export const hasActiveFilters = (filters) =>
  Object.values(filters).some((value) => value && value !== "All");

export function selectionCity(selection, filters) {
  if (selection.source === "idle") return "No city selected";
  if (selection.source === "filters") return filters.city === "All" ? "All cities" : filters.city;
  return selection.data?.city || (selection.status === "loading" ? "Detecting city..." : "City unavailable");
}

export const initialSelection = {
  requestId: 0,
  source: "idle",
  status: "idle",
  data: null,
  location: null,
  error: "",
};

export function selectionReducer(state, action) {
  if (action.type === "start") {
    return {
      ...initialSelection,
      requestId: action.requestId,
      source: action.source,
      status: action.source === "idle" ? "idle" : "loading",
    };
  }

  // Only the latest user action may change the displayed index or map focus.
  if (action.requestId !== state.requestId || action.source !== state.source) {
    return state;
  }

  switch (action.type) {
    case "location-found":
      return { ...state, location: { ...action.location, requestId: action.requestId } };
    case "resolved":
      return { ...state, status: "ready", data: action.data, error: "" };
    case "failed":
      return { ...state, status: "error", data: null, error: action.error };
    default:
      return state;
  }
}
