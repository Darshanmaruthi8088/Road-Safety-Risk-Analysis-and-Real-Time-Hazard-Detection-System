"""Filtered dashboard and geographic hotspot endpoints for the selected CSV."""

from functools import lru_cache
from pathlib import Path

import pandas as pd
from fastapi import APIRouter, Query

try:
    from .geography import city_coordinate_mask
except ImportError:
    from geography import city_coordinate_mask

router = APIRouter(tags=["Dashboard Filters"])

DATASET_PATH = (
    Path(__file__).resolve().parents[1]
    / "Data"
    / "indian_roads_project_selected.csv"
)
REQUIRED_COLUMNS = {
    "date",
    "city",
    "latitude",
    "longitude",
    "hour",
    "road_type",
    "weather",
    "traffic_density",
    "cause",
    "casualties",
    "accident_severity",
}
SEVERITY_WEIGHT = {"minor": 1, "major": 2, "fatal": 3}
GRID_DECIMALS = 1


@lru_cache(maxsize=1)
def _load_data() -> pd.DataFrame:
    """Load the project's selected dataset once per backend process."""
    if not DATASET_PATH.is_file():
        raise FileNotFoundError(f"Selected dataset not found: {DATASET_PATH}")

    df = pd.read_csv(DATASET_PATH)
    missing = REQUIRED_COLUMNS.difference(df.columns)
    if missing:
        raise ValueError(
            "Selected dataset is missing required columns: "
            + ", ".join(sorted(missing))
        )

    for column in [
        "city",
        "accident_severity",
        "weather",
        "cause",
        "road_type",
        "traffic_density",
    ]:
        df[column] = (
            df[column]
            .fillna("Unknown")
            .astype(str)
            .str.strip()
            .replace("", "Unknown")
        )

    for column in ["accident_severity", "weather", "cause", "road_type", "traffic_density"]:
        df[column] = df[column].str.lower()

    for column in ["hour", "latitude", "longitude", "casualties"]:
        df[column] = pd.to_numeric(df[column], errors="coerce")

    df["casualties"] = df["casualties"].fillna(0).clip(lower=0)
    return df


def _period(hour):
    """Map an hour value to the dashboard's time-of-day category."""
    if pd.isna(hour):
        return "Unknown"

    hour = int(hour)
    if 5 <= hour < 12:
        return "Morning"
    if 12 <= hour < 17:
        return "Afternoon"
    if 17 <= hour < 21:
        return "Evening"
    return "Night"


def _counts(series: pd.Series) -> dict[str, int]:
    clean = series.fillna("Unknown").astype(str)
    return {str(key): int(value) for key, value in clean.value_counts().sort_index().items()}


def _risk_level(score: float) -> str:
    if score < 0.4:
        return "Low"
    if score < 0.6:
        return "Moderate"
    if score < 0.8:
        return "High"
    return "Critical"


def _aggregate_hotspots(df: pd.DataFrame) -> list[dict]:
    """Aggregate approximate 0.1-degree cells using location and severity.

    The severity index is the mean class weight (minor=1, major=2, fatal=3),
    normalized to 0..1. It describes recorded severity mix, not exposure-adjusted
    real-world crash risk.
    """
    zones = df.dropna(subset=["latitude", "longitude"]).copy()
    zones = zones[
        zones["latitude"].between(-90, 90)
        & zones["longitude"].between(-180, 180)
        & zones["accident_severity"].isin(SEVERITY_WEIGHT)
    ]
    zones = zones[city_coordinate_mask(zones)]
    if zones.empty:
        return []

    zones["lat_grid"] = zones["latitude"].round(GRID_DECIMALS)
    zones["lon_grid"] = zones["longitude"].round(GRID_DECIMALS)
    zones["severity_weight"] = zones["accident_severity"].map(SEVERITY_WEIGHT)
    output = []

    for (latitude, longitude), group in zones.groupby(
        ["lat_grid", "lon_grid"], sort=True
    ):
        counts = group["accident_severity"].value_counts()
        weighted_total = int(group["severity_weight"].sum())
        average_weight = weighted_total / len(group)
        score = average_weight / max(SEVERITY_WEIGHT.values())
        # A recorded point is a safe representative even for concave coastal cells.
        # A rounded grid center or arithmetic centroid can lie offshore.
        center_lat = group["latitude"].mean()
        center_lon = group["longitude"].mean()
        anchor = group.loc[
            ((group["latitude"] - center_lat) ** 2 + (group["longitude"] - center_lon) ** 2).idxmin()
        ]
        output.append(
            {
                "city": ", ".join(sorted(group["city"].unique().tolist())),
                "latitude": float(anchor["latitude"]),
                "longitude": float(anchor["longitude"]),
                "cell_latitude": float(latitude),
                "cell_longitude": float(longitude),
                "accident_count": int(len(group)),
                "minor_count": int(counts.get("minor", 0)),
                "major_count": int(counts.get("major", 0)),
                "fatal_count": int(counts.get("fatal", 0)),
                "total_casualties": int(group["casualties"].sum()),
                "severity_weighted_score": weighted_total,
                "average_severity_weight": round(float(average_weight), 3),
                "risk_score": round(float(score), 3),
                "risk_level": _risk_level(score),
            }
        )

    return output


@lru_cache(maxsize=1)
def _map_scale() -> dict:
    """Use one dataset-wide reference so filters never redefine map colors."""
    baseline = _aggregate_hotspots(_load_data())
    scores = pd.Series([zone["risk_score"] for zone in baseline], dtype="float64")
    thresholds = scores.quantile([0.25, 0.5, 0.75]).tolist() if len(scores) else []
    # A constant or sparse reference cannot support four distinct quartile bands.
    relative = len(scores) >= 4 and len(set(thresholds)) == 3
    return {
        "method": "relative_quartiles" if relative else "fixed_index_bands",
        "thresholds": thresholds if relative else [0.4, 0.6, 0.8],
        "reference_zone_count": len(baseline),
    }


def _map_level(score: float, thresholds: list[float]) -> str:
    for level, upper_bound in zip(["Low", "Moderate", "High"], thresholds):
        if score < upper_bound:
            return level
    return "Critical"


def _hotspots(df: pd.DataFrame) -> list[dict]:
    zones = _aggregate_hotspots(df)
    thresholds = _map_scale()["thresholds"]
    for zone in zones:
        zone["map_level"] = _map_level(zone["risk_score"], thresholds)
    return zones


def _summarize(df: pd.DataFrame) -> tuple[dict, dict]:
    total = int(len(df))
    severity_counts = df["accident_severity"].value_counts()
    minor = int(severity_counts.get("minor", 0))
    major = int(severity_counts.get("major", 0))
    fatal = int(severity_counts.get("fatal", 0))
    labeled_total = minor + major + fatal
    weighted_total = sum(
        int(severity_counts.get(label, 0)) * weight
        for label, weight in SEVERITY_WEIGHT.items()
    )
    # Weight each accident equally, rather than averaging hotspot-cell scores.
    severity_index = (
        weighted_total / (labeled_total * max(SEVERITY_WEIGHT.values()))
        if labeled_total
        else None
    )
    hotspots = _hotspots(df)
    mapped_accidents = sum(zone["accident_count"] for zone in hotspots)
    risk_counts = pd.Series(
        [zone["risk_level"].lower() for zone in hotspots], dtype="string"
    ).value_counts()
    map_counts = pd.Series(
        [zone["map_level"].lower() for zone in hotspots], dtype="string"
    ).value_counts()

    hourly_series = pd.to_numeric(df["hour"], errors="coerce")
    hourly_series = hourly_series[hourly_series.between(0, 23)].astype(int)
    hourly = {str(hour): int((hourly_series == hour).sum()) for hour in range(24)}
    periods = df["hour"].map(_period).value_counts()
    time_period = {
        name: int(periods.get(name, 0))
        for name in ["Morning", "Afternoon", "Evening", "Night"]
    }

    stats = {
        "total_accidents": total,
        "minor_accidents": minor,
        "major_accidents": major,
        "fatal_accidents": fatal,
        "severity_index": round(severity_index, 3) if severity_index is not None else None,
        "severity_level": _risk_level(severity_index) if severity_index is not None else None,
        "total_casualties": int(df["casualties"].sum()),
        "total_risk_zones": len(hotspots),
        "mapped_accidents": mapped_accidents,
        "unmapped_accidents": total - mapped_accidents,
        "risk_levels": {
            level: int(risk_counts.get(level, 0))
            for level in ["low", "moderate", "high", "critical"]
        },
        "map_levels": {
            level: int(map_counts.get(level, 0))
            for level in ["low", "moderate", "high", "critical"]
        },
    }
    analysis = {
        "causes": _counts(df["cause"]),
        "weather": _counts(df["weather"]),
        "road_types": _counts(df["road_type"]),
        "traffic_density": _counts(df["traffic_density"]),
        "hourly": hourly,
        "time_period": time_period,
        "severity": {"minor": minor, "major": major, "fatal": fatal},
    }
    return stats, analysis


def _apply_filters(df: pd.DataFrame, city: str, severity: str, weather: str, time_period: str):
    filtered = df
    if city.strip().lower() != "all":
        filtered = filtered[filtered["city"].str.lower() == city.strip().lower()]
    if severity.strip().lower() != "all":
        filtered = filtered[
            filtered["accident_severity"] == severity.strip().lower()
        ]
    if weather.strip().lower() != "all":
        filtered = filtered[filtered["weather"] == weather.strip().lower()]
    if time_period.strip().lower() != "all":
        filtered = filtered[
            filtered["hour"].map(_period).str.lower() == time_period.strip().lower()
        ]
    return filtered


@router.get("/filtered-dashboard")
def filtered_dashboard(
    city: str = Query("All"),
    severity: str = Query("All"),
    weather: str = Query("All"),
    time_period: str = Query("All"),
):
    df = _load_data()
    filtered = _apply_filters(df, city, severity, weather, time_period)
    stats, analysis = _summarize(filtered)
    return {
        "statistics": stats,
        "analysis": analysis,
        "filter_options": {
            "cities": sorted(df["city"].unique().tolist()),
            "severities": sorted(df["accident_severity"].unique().tolist()),
            "weather": sorted(df["weather"].unique().tolist()),
            "time_periods": ["Morning", "Afternoon", "Evening", "Night"],
        },
        "applied_filters": {
            "city": city,
            "severity": severity,
            "weather": weather,
            "time_period": time_period,
        },
        "dataset": DATASET_PATH.name,
        "hotspot_method": "0.1-degree coordinate cells; severity-weighted index",
        "map_scale": _map_scale(),
    }


@router.get("/filtered-risk-zones")
def filtered_risk_zones(
    city: str = Query("All"),
    severity: str = Query("All"),
    weather: str = Query("All"),
    time_period: str = Query("All"),
):
    filtered = _apply_filters(_load_data(), city, severity, weather, time_period)
    zones = _hotspots(filtered)
    return {
        "status": "success",
        "count": len(zones),
        "zones": zones,
        "map_scale": _map_scale(),
    }
