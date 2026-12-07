export function syncMapView(map, zones, location) {
  if (Number.isFinite(location?.latitude) && Number.isFinite(location?.longitude)) {
    map.setView([location.latitude, location.longitude], 12);
  } else if (zones.length) {
    map.fitBounds(zones.map((zone) => [zone.latitude, zone.longitude]), {
      padding: [24, 24],
      maxZoom: 12,
    });
  }
}
