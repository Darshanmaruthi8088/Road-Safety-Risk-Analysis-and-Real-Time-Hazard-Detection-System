import { selectionCity } from "./severitySelection";

export default function SeveritySummary({ selection, filters, onDetectLocation }) {
  const { source, status, data, location } = selection;
  const idle = source === "idle";
  const locating = source === "location";
  const pending = status === "loading";
  const score = locating ? data?.risk_score : data?.severity_index;
  const level = locating ? data?.risk_level : data?.severity_level;
  const hasScore = Number.isFinite(score);

  const title = locating
    ? "Your Location Severity Summary"
    : idle ? "Severity Summary"
      : filters.city === "All" ? "Filtered Severity Summary" : `${filters.city} Severity Summary`;
  const heading = idle ? "No selection yet"
    : pending ? "Updating summary..."
      : status === "error" ? "Summary unavailable"
        : hasScore ? `${level} Severity Index` : "No matching accidents";
  const description = idle
    ? "Select a filter or detect your location to calculate a severity index."
    : pending
      ? locating ? "Detecting your location and loading the nearest recorded cell." : "Calculating severity for the selected filters."
      : status === "error" ? selection.error
        : hasScore
          ? locating
            ? `Based on ${data.accident_count.toLocaleString()} accidents in the nearest recorded cell.`
            : `Based on ${data.total_accidents.toLocaleString()} matching accident records. All selected filters apply.`
          : "Try changing or resetting the filters to see a severity index.";

  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h3>{title}</h3>
          <p>{locating ? "Closest recorded cell to your detected location" : "Historical severity across the selected accident records"}</p>
        </div>
      </div>

      <div className="risk-display filtered-severity" aria-live="polite" aria-busy={pending}>
        <div className="risk-circle">
          <strong>{idle ? "0.000" : pending ? "..." : hasScore ? score.toFixed(3) : "--"}</strong>
          <span>Severity Index</span>
        </div>
        <p className="severity-city">{selectionCity(selection, filters)}</p>
        <h2>{heading}</h2>
        <p>{description}</p>

        {locating && location && (
          <div className="location-details">
            <p>Latitude: {location.latitude.toFixed(6)}</p>
            <p>Longitude: {location.longitude.toFixed(6)}</p>
            {hasScore && <p>Distance to zone: {data.distance_to_zone_km} km</p>}
          </div>
        )}

        <p className="severity-method">
          Weights: Minor = 1, Major = 2, Fatal = 3. Average weight divided by 3.
          Summary labels use fixed index bands. This score describes recorded severity, not accident probability.
        </p>
      </div>

      {!locating && (
        <section className="nearest-hotspot-summary" aria-label="Location lookup">
          <h4>Use Your Current Location</h4>
          <p>Detect Location switches the index and map to your location and clears the filters.</p>
          <button className="primary-btn" onClick={onDetectLocation}>Detect Location</button>
        </section>
      )}
    </div>
  );
}
