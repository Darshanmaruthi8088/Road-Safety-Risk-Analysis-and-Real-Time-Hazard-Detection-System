import { useEffect, useReducer, useRef, useState } from "react";
import "./App.css";
import RiskMap from "./RiskMap";
import SeveritySummary from "./SeveritySummary";
import { API_BASE_URL } from "./api";
import { DEFAULT_FILTERS, hasActiveFilters, initialSelection, selectionReducer } from "./severitySelection";

const safePercentage = (value, total) => {
  const numerator = Number(value);
  const denominator = Number(total);
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return 0;
  return (numerator / denominator) * 100;
};

function App() {
  const [selection, dispatchSelection] = useReducer(selectionReducer, initialSelection);
  const actionId = useRef(0);
  const locationController = useRef(null);
  const [statistics, setStatistics] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [mapScale, setMapScale] = useState(null);

  const [statsLoading, setStatsLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState("");
  const loading = selection.source === "location" && selection.status === "loading";
  const error = selection.error || dashboardError;

  const [filters, setFilters] = useState({ ...DEFAULT_FILTERS });
  const [filterOptions, setFilterOptions] = useState({
    cities: [],
    severities: [],
    weather: [],
    time_periods: [],
  });

  useEffect(() => {
    const controller = new AbortController();
    const requestId = actionId.current;
    const params = new URLSearchParams();

    Object.entries(filters).forEach(([key, value]) => {
      if (value && value !== "All") params.set(key, value);
    });

    fetch(`${API_BASE_URL}/filtered-dashboard?${params.toString()}`, {
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error("Failed to load filtered dashboard data.");
        return response.json();
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setStatistics(data.statistics);
        setAnalysis(data.analysis);
        setMapScale(data.map_scale);
        setFilterOptions(data.filter_options);
        setDashboardError("");
        dispatchSelection({ type: "resolved", requestId, source: "filters", data: data.statistics });
      })
      .catch((err) => {
        if (err.name !== "AbortError" && !controller.signal.aborted) {
          setStatistics(null);
          setAnalysis(null);
          setMapScale(null);
          const message = "Could not load filtered dashboard data. Check that the backend is running.";
          setDashboardError(message);
          dispatchSelection({ type: "failed", requestId, source: "filters", error: message });
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setStatsLoading(false);
      });

    return () => controller.abort();
  }, [filters]);

  useEffect(() => () => locationController.current?.abort(), []);

  const beginSelection = (source) => {
    const requestId = ++actionId.current;
    locationController.current?.abort();
    dispatchSelection({ type: "start", requestId, source });
    setDashboardError("");
    return requestId;
  };

  const updateFilter = (name, value) => {
    const nextFilters = { ...filters, [name]: value };
    beginSelection(hasActiveFilters(nextFilters) ? "filters" : "idle");
    setStatsLoading(true);
    setFilters(nextFilters);
  };

  const resetFilters = () => {
    beginSelection("idle");
    setStatsLoading(true);
    setFilters({ ...DEFAULT_FILTERS });
  };

  const detectLocation = () => {
    const requestId = beginSelection("location");
    const controller = new AbortController();
    locationController.current = controller;
    const isCurrentAction = () => actionId.current === requestId && !controller.signal.aborted;
    const fail = (message) => {
      if (isCurrentAction()) {
        dispatchSelection({ type: "failed", requestId, source: "location", error: message });
      }
    };

    // A location lookup replaces the filtered selection, including map bounds.
    setStatsLoading(true);
    setFilters({ ...DEFAULT_FILTERS });

    if (!navigator.geolocation) {
      fail("Geolocation is not supported by this browser.");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        if (!isCurrentAction()) return;
        const lat = position.coords.latitude;
        const lon = position.coords.longitude;

        dispatchSelection({
          type: "location-found", requestId, source: "location",
          location: { latitude: lat, longitude: lon },
        });

        try {
          const response = await fetch(
            `${API_BASE_URL}/risk?latitude=${lat}&longitude=${lon}`,
            { signal: controller.signal }
          );

          if (!response.ok) {
            throw new Error("Failed to fetch risk data.");
          }

          const data = await response.json();
          if (!isCurrentAction()) return;
          if (data.status !== "success" || !Number.isFinite(data.risk_score)) {
            throw new Error("No geographic hotspot data found.");
          }
          dispatchSelection({ type: "resolved", requestId, source: "location", data });
        } catch (err) {
          if (err.name !== "AbortError") {
            fail("Could not load the location severity index. Check the backend and try Detect My Location again.");
          }
        }
      },
      (err) => fail(err.code === 1
        ? "Location permission was denied. Please allow location access."
        : err.code === 3
          ? "Location detection timed out. Try Detect My Location again."
          : "Your location is unavailable. Check location services and try again."),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
    );
  };

  const userLocation = selection.source === "location" ? selection.location : null;
  const mapThresholds = mapScale?.thresholds;

  return (
    <div className="app">

      <header className="navbar">

        <div>
          <h1>RoadSafe</h1>

          <p>
            Road Accident Risk Analysis System
          </p>
        </div>

        <div className="status">

          <span className="status-dot"></span>

          System Online

        </div>

      </header>


      <main className="dashboard">

        <section className="hero">

          <div>

            <h2>
              Road Safety Dashboard
            </h2>

            <p>
              Data-driven analysis of accident patterns,
              geographical hotspots and road safety risk.
            </p>

          </div>


          <button
            className="location-btn"
            onClick={detectLocation}
            disabled={loading}
          >

            {loading
              ? "Detecting..."
              : "📍 Detect My Location"}

          </button>

        </section>


        {error && (

          <div className="error-message">
            {error}
          </div>

        )}


        <section className="filter-panel panel">
          <div className="filter-heading">
            <div>
              <h3>Filter Accident Records</h3>
              <p>Choose one or more conditions to update the statistics, severity index, map and charts.</p>
            </div>
            <button className="reset-filters-btn" type="button" onClick={resetFilters}>
              Reset filters
            </button>
          </div>

          <div className="filter-grid">
            <label className="filter-control">
              <span>City</span>
              <select value={filters.city} onChange={(event) => updateFilter("city", event.target.value)}>
                <option value="All">All cities</option>
                {filterOptions.cities.map((city) => <option key={city} value={city}>{city}</option>)}
              </select>
            </label>

            <label className="filter-control">
              <span>Accident severity</span>
              <select value={filters.severity} onChange={(event) => updateFilter("severity", event.target.value)}>
                <option value="All">All severities</option>
                {filterOptions.severities.map((severity) => <option key={severity} value={severity}>{severity}</option>)}
              </select>
            </label>

            <label className="filter-control">
              <span>Weather</span>
              <select value={filters.weather} onChange={(event) => updateFilter("weather", event.target.value)}>
                <option value="All">All weather conditions</option>
                {filterOptions.weather.map((weather) => <option key={weather} value={weather}>{weather}</option>)}
              </select>
            </label>

            <label className="filter-control">
              <span>Time of day</span>
              <select value={filters.time_period} onChange={(event) => updateFilter("time_period", event.target.value)}>
                <option value="All">All time periods</option>
                {filterOptions.time_periods.map((period) => <option key={period} value={period}>{period}</option>)}
              </select>
            </label>
          </div>

          <div className="filter-status" aria-live="polite">
            {statsLoading ? "Updating dashboard…" : `${Number(statistics?.total_accidents ?? 0).toLocaleString()} matching accident records`}
            {Object.values(filters).some((value) => value !== "All") && !statsLoading ? " • Filters applied" : ""}
          </div>
        </section>

        {/* ================= STATISTICS ================= */}

        <section className="stats-grid">

          <div className="stat-card">

            <span>
              Total Accidents
            </span>

            <strong>

              {statsLoading
                ? "..."
                : statistics?.total_accidents?.toLocaleString()}

            </strong>

            <small>
              Historical records
            </small>

          </div>


          <div className="stat-card">

            <span>
              Fatal Accidents
            </span>

            <strong>

              {statsLoading
                ? "..."
                : statistics?.fatal_accidents?.toLocaleString()}

            </strong>

            <small>

              {statistics && statistics.total_accidents > 0
                ? safePercentage(statistics.fatal_accidents, statistics.total_accidents).toFixed(2)
                : "0.00"}
              % of records

            </small>

          </div>


          <div className="stat-card">

            <span>
              Severity Hotspots
            </span>

            <strong>

              {statsLoading
                ? "..."
                : statistics?.total_risk_zones}

            </strong>

            <small>
              Approximate coordinate cells
            </small>

          </div>


          <div className="stat-card">

            <span>
              Critical Map Cells
            </span>

            <strong>

              {statsLoading
                ? "..."
                : statistics?.map_levels?.critical}

            </strong>

            <small>
              Highest map color band
            </small>

          </div>

        </section>


        {/* ================= MAP + FILTERED SEVERITY ================= */}

        <section className="content-grid">


          <div className="panel map-panel">

            <div className="panel-header">

              <div>

                <h3>
                  Risk Zone Map
                </h3>

                <p>
                  Historical cells colored by relative severity across the dataset
                </p>

              </div>


              <span className="live-badge">
                HISTORICAL
              </span>

            </div>


            <div className="real-map-container">

              <RiskMap
                userLocation={userLocation}
                city={filters.city}
                severity={filters.severity}
                weather={filters.weather}
                timePeriod={filters.time_period}
              />

            </div>


            <div className="map-scale-note">
              {mapScale?.method === "relative_quartiles"
                ? `Relative severity bands compare all ${mapScale.reference_zone_count} historical cells. The reference stays fixed when filters change.`
                : mapScale ? "Map colors use fixed severity-index bands." : "Loading map color scale..."}
            </div>

            {!statsLoading && statistics?.unmapped_accidents > 0 && (
              <p className="map-scale-note">
                {statistics.unmapped_accidents.toLocaleString()} matching records have invalid or out-of-boundary locations and are excluded from the map. Charts include all matching records.
              </p>
            )}

            <div className="legend">

              <span>
                <i className="low"></i>
                Low
                {mapThresholds && <small>&lt; {mapThresholds[0].toFixed(4)}</small>}
              </span>

              <span>
                <i className="moderate"></i>
                Moderate
                {mapThresholds && <small>{mapThresholds[0].toFixed(4)}–&lt;{mapThresholds[1].toFixed(4)}</small>}
              </span>

              <span>
                <i className="high"></i>
                High
                {mapThresholds && <small>{mapThresholds[1].toFixed(4)}–&lt;{mapThresholds[2].toFixed(4)}</small>}
              </span>

              <span>
                <i className="critical-color"></i>
                Critical
                {mapThresholds && <small>≥ {mapThresholds[2].toFixed(4)}</small>}
              </span>

            </div>

          </div>


          <SeveritySummary
            selection={selection}
            filters={filters}
            onDetectLocation={detectLocation}
          />

        </section>


        {/* ================= SEVERITY + RISK SUMMARY ================= */}

        <section className="content-grid">


          <div className="panel">

            <div className="panel-header">

              <div>

                <h3>
                  Accident Severity
                </h3>

                <p>
                  Distribution of historical accidents
                </p>

              </div>

            </div>


            {statistics && (

              <div className="bar-chart">


                <div className="bar-row">

                  <span>
                    Minor
                  </span>

                  <div className="bar-container">

                    <div
                      className="bar minor-bar"
                      style={{
                        width: `${
                          safePercentage(statistics.minor_accidents, statistics.total_accidents)
                        }%`,
                      }}
                    ></div>

                  </div>

                  <strong>

                    {(
                      safePercentage(statistics.minor_accidents, statistics.total_accidents)
                    ).toFixed(1)}
                    %

                  </strong>

                </div>


                <div className="bar-row">

                  <span>
                    Major
                  </span>

                  <div className="bar-container">

                    <div
                      className="bar major-bar"
                      style={{
                        width: `${
                          safePercentage(statistics.major_accidents, statistics.total_accidents)
                        }%`,
                      }}
                    ></div>

                  </div>

                  <strong>

                    {(
                      safePercentage(statistics.major_accidents, statistics.total_accidents)
                    ).toFixed(1)}
                    %

                  </strong>

                </div>


                <div className="bar-row">

                  <span>
                    Fatal
                  </span>

                  <div className="bar-container">

                    <div
                      className="bar fatal-bar"
                      style={{
                        width: `${
                          safePercentage(statistics.fatal_accidents, statistics.total_accidents)
                        }%`,
                      }}
                    ></div>

                  </div>

                  <strong>

                    {(
                      safePercentage(statistics.fatal_accidents, statistics.total_accidents)
                    ).toFixed(1)}
                    %

                  </strong>

                </div>

              </div>

            )}

          </div>


          <div className="panel">

            <div className="panel-header">

              <div>

                <h3>
                  Map Severity Summary
                </h3>

                <p>
                  Cell counts use the same color bands as the map legend
                </p>

              </div>

            </div>


            {statistics && (

              <div className="risk-summary">


                <div>

                  <span className="summary-dot low"></span>

                  <span>
                    Low
                  </span>

                  <strong>
                    {statsLoading ? "..." : statistics.map_levels?.low}
                  </strong>

                </div>


                <div>

                  <span className="summary-dot moderate"></span>

                  <span>
                    Moderate
                  </span>

                  <strong>
                    {statsLoading ? "..." : statistics.map_levels?.moderate}
                  </strong>

                </div>


                <div>

                  <span className="summary-dot high"></span>

                  <span>
                    High
                  </span>

                  <strong>
                    {statsLoading ? "..." : statistics.map_levels?.high}
                  </strong>

                </div>


                <div>

                  <span className="summary-dot critical-color"></span>

                  <span>
                    Critical
                  </span>

                  <strong>
                    {statsLoading ? "..." : statistics.map_levels?.critical}
                  </strong>

                </div>

              </div>

            )}

          </div>

        </section>


        {/* ================= ACCIDENT CAUSES + WEATHER ================= */}

        <section className="content-grid">


          <div className="panel">

            <div className="panel-header">

              <div>

                <h3>
                  Accident Causes
                </h3>

                <p>
                  Distribution of recorded accident causes
                </p>

              </div>

            </div>


            {analysis && statistics && (

              <div className="bar-chart">

                {Object.entries(analysis.causes).map(
                  ([cause, count]) => {

                    const percentage = statistics.total_accidents
                      ? (count / statistics.total_accidents) * 100
                      : 0;

                    return (

                      <div
                        className="bar-row"
                        key={cause}
                      >

                        <span>
                          {cause}
                        </span>

                        <div className="bar-container">

                          <div
                            className="bar cause-bar"
                            style={{
                              width: `${Number.isFinite(percentage) ? Math.max(0, Math.min(100, percentage)) : 0}%`,
                            }}
                          ></div>

                        </div>

                        <strong>
                          {percentage.toFixed(1)}%
                        </strong>

                      </div>

                    );
                  }
                )}

              </div>

            )}

          </div>


          <div className="panel">

            <div className="panel-header">

              <div>

                <h3>
                  Weather Conditions
                </h3>

                <p>
                  Accident records by weather
                </p>

              </div>

            </div>


            {analysis && statistics && (

              <div className="bar-chart">

                {Object.entries(analysis.weather).map(
                  ([weather, count]) => {

                    const percentage = statistics.total_accidents
                      ? (count / statistics.total_accidents) * 100
                      : 0;

                    return (

                      <div
                        className="bar-row"
                        key={weather}
                      >

                        <span>
                          {weather}
                        </span>

                        <div className="bar-container">

                          <div
                            className="bar weather-bar"
                            style={{
                              width: `${Number.isFinite(percentage) ? Math.max(0, Math.min(100, percentage)) : 0}%`,
                            }}
                          ></div>

                        </div>

                        <strong>
                          {percentage.toFixed(1)}%
                        </strong>

                      </div>

                    );
                  }
                )}

              </div>

            )}

          </div>

        </section>


        {/* ================= ROAD TYPE + TRAFFIC DENSITY ================= */}

        <section className="content-grid">
          <div className="panel">
            <div className="panel-header">
              <div>
                <h3>Road Type Analysis</h3>
                <p>Accident records by road type</p>
              </div>
            </div>

            {analysis && statistics && (
              <div className="bar-chart">
                {Object.entries(analysis.road_types || {}).map(
                  ([roadType, count]) => {
                    const percentage = statistics.total_accidents
                      ? (count / statistics.total_accidents) * 100
                      : 0;

                    return (
                      <div className="bar-row" key={roadType}>
                        <span>{roadType}</span>
                        <div className="bar-container">
                          <div
                            className="bar road-type-bar"
                            style={{ width: `${percentage}%` }}
                          ></div>
                        </div>
                        <strong>{percentage.toFixed(1)}%</strong>
                      </div>
                    );
                  }
                )}
              </div>
            )}
          </div>

          <div className="panel">
            <div className="panel-header">
              <div>
                <h3>Traffic Density Analysis</h3>
                <p>Accident records by traffic density</p>
              </div>
            </div>

            {analysis && statistics && (
              <div className="bar-chart">
                {Object.entries(analysis.traffic_density || {}).map(
                  ([density, count]) => {
                    const percentage = statistics.total_accidents
                      ? (count / statistics.total_accidents) * 100
                      : 0;

                    return (
                      <div className="bar-row" key={density}>
                        <span>{density}</span>
                        <div className="bar-container">
                          <div
                            className="bar traffic-density-bar"
                            style={{ width: `${percentage}%` }}
                          ></div>
                        </div>
                        <strong>{percentage.toFixed(1)}%</strong>
                      </div>
                    );
                  }
                )}
              </div>
            )}
          </div>
        </section>


        {/* ================= HOURLY + TIME-OF-DAY ANALYSIS ================= */}
        <section className="content-grid">
          <div className="panel">
            <div className="panel-header">
              <div>
                <h3>Hourly Accident Distribution</h3>
                <p>Historical accident records across the 24-hour day</p>
              </div>
            </div>

            {analysis?.hourly && (
              <div className="bar-chart">
                {Object.entries(analysis.hourly)
                  .sort(([hourA], [hourB]) => Number(hourA) - Number(hourB))
                  .map(([hour, count]) => {
                    const hourlyValues = Object.values(analysis.hourly).map(Number);
                    const maxCount = Math.max(...hourlyValues, 1);
                    const percentage = (Number(count) / maxCount) * 100;

                    return (
                      <div className="bar-row" key={hour}>
                        <span>{String(hour).padStart(2, "0")}:00</span>
                        <div className="bar-container">
                          <div
                            className="bar hourly-bar"
                            style={{
                              width: `${Number.isFinite(percentage) ? Math.max(0, Math.min(100, percentage)) : 0}%`,
                              background: "#8b5cf6"
                            }}
                          />
                        </div>
                        <strong>{Number(count).toLocaleString()}</strong>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>

          <div className="panel">
            <div className="panel-header">
              <div>
                <h3>Time-of-Day Analysis</h3>
                <p>Historical accident records by time period</p>
              </div>
            </div>

            {analysis?.time_period && (
              <div className="bar-chart">
                {["Morning", "Afternoon", "Evening", "Night"].map((period) => {
                  const count = Number(analysis.time_period[period] ?? 0);
                  const values = Object.values(analysis.time_period).map(Number);
                  const maxCount = Math.max(...values, 1);
                  const percentage = statistics?.total_accidents
                    ? (count / statistics.total_accidents) * 100
                    : 0;
                  const barWidth = (count / maxCount) * 100;

                  return (
                    <div className="bar-row" key={period}>
                      <span>{period}</span>
                      <div className="bar-container">
                        <div
                          className="bar time-period-bar"
                          style={{
                            width: `${Number.isFinite(barWidth) ? Math.max(0, Math.min(100, barWidth)) : 0}%`,
                            background: "#14b8a6"
                          }}
                        />
                      </div>
                      <strong>{percentage.toFixed(1)}%</strong>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <footer>

          <p>
            RoadSafe • Data Exploration & Visualization Project
          </p>

        </footer>

      </main>

    </div>
  );
}

export default App;
