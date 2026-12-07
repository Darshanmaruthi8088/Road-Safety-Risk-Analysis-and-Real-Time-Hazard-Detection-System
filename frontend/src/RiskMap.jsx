import { useEffect, useState } from "react";
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Popup,
  useMap,
} from "react-leaflet";

import "leaflet/dist/leaflet.css";
import { API_BASE_URL } from "./api";
import { syncMapView } from "./mapView";

function MapController({ zones, latitude, longitude, requestId }) {
  const map = useMap();

  useEffect(() => {
    // The request ID also changes when a repeat click returns identical coordinates.
    syncMapView(map, zones, { latitude, longitude });
  }, [zones, latitude, longitude, requestId, map]);

  return null;
}

function getRiskColor(level) {
  switch (String(level).toLowerCase()) {
    case "critical":
      return "#ef4444";
    case "high":
      return "#f97316";
    case "moderate":
      return "#facc15";
    case "low":
      return "#22c55e";
    default:
      return "#94a3b8";
  }
}

function RiskMap({
  userLocation,
  city = "All",
  severity = "All",
  weather = "All",
  timePeriod = "All",
}) {
  const [zones, setZones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadZones() {
      setLoading(true);
      setError("");

      try {
        const params = new URLSearchParams({
          city,
          severity,
          weather,
          time_period: timePeriod,
        });

        const response = await fetch(
          `${API_BASE_URL}/filtered-risk-zones?${params.toString()}`,
          { signal: controller.signal }
        );

        if (!response.ok) {
          throw new Error("Failed to load filtered risk zones.");
        }

        const data = await response.json();
        if (controller.signal.aborted) return;
        setZones(Array.isArray(data.zones) ? data.zones : []);
      } catch (err) {
        if (err.name !== "AbortError" && !controller.signal.aborted) {
          setZones([]);
          setError("Unable to load map zones. Check the backend.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadZones();

    return () => controller.abort();
  }, [city, severity, weather, timePeriod]);

  return (
    <div className="real-map">
      {loading && <div className="map-error">Updating map...</div>}

      {error && <div className="map-error">{error}</div>}

      {!loading && !error && zones.length === 0 && (
        <div className="map-error">
          No risk zones match the selected filters.
        </div>
      )}

      <MapContainer
        center={[22.5, 80]}
        zoom={5}
        style={{ height: "100%", width: "100%" }}
      >
        <TileLayer
          attribution='&copy; OpenStreetMap contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapController
          zones={zones}
          latitude={userLocation?.latitude}
          longitude={userLocation?.longitude}
          requestId={userLocation?.requestId}
        />

        {zones.map((zone, index) => {
          const color = getRiskColor(zone.map_level);

          return (
            <CircleMarker
              key={`${zone.latitude}-${zone.longitude}-${index}`}
              center={[zone.latitude, zone.longitude]}
              radius={Math.max(
                6,
                Math.min(18, Number(zone.accident_count || 0) / 50)
              )}
              pathOptions={{
                color,
                fillColor: color,
                fillOpacity: 0.65,
              }}
            >
              <Popup>
                <strong>{zone.map_level} Map Severity</strong>
                <br />
                Color band relative to all historical cells
                <br />
                Severity index: {zone.risk_score}
                <br />
                Fixed index band: {zone.risk_level}
                <br />
                Accidents: {zone.accident_count}
                <br />
                Fatal: {zone.fatal_count} · Major: {zone.major_count} · Minor: {zone.minor_count}
                <br />
                Casualties: {zone.total_casualties}
                <br />
                Coordinates: {zone.latitude}, {zone.longitude}
                <br />
                Representative recorded point within this cell
              </Popup>
            </CircleMarker>
          );
        })}

        {userLocation && (
          <>
            <CircleMarker
              center={[
                userLocation.latitude,
                userLocation.longitude,
              ]}
              radius={9}
              pathOptions={{
                color: "#2563eb",
                fillColor: "#2563eb",
                fillOpacity: 1,
              }}
            >
              <Popup>
                <strong>Your Location</strong>
                <br />
                Latitude: {userLocation.latitude}
                <br />
                Longitude: {userLocation.longitude}
              </Popup>
            </CircleMarker>

          </>
        )}
      </MapContainer>
    </div>
  );
}

export default RiskMap;
