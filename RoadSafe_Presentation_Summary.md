# RoadSafe: presentation briefing

## Project in one sentence

RoadSafe is a road-accident analysis prototype that explores a selected dataset, displays historical patterns and approximate severity hotspots in a web dashboard, and separately trains a model to classify the severity of an accident record.

## Dataset and preparation

The dashboard, EDA, and severity-model workflow use `Data/indian_roads_project_selected.csv`.

- **20,000 records and 11 columns:** `date`, `city`, `latitude`, `longitude`, `hour`, `road_type`, `weather`, `traffic_density`, `cause`, `casualties`, and `accident_severity`.
- Dates run from **January 1, 2022 to April 15, 2025**. The 2025 annual count is partial.
- The selected-file quality audit found **no missing values, duplicate rows, invalid dates, invalid hours, invalid coordinates, invalid casualty values, or invalid severity labels**. The selected file has no accident ID, so duplicate IDs cannot be checked.
- Severity distribution: **11,025 minor (55.12%)**, **5,988 major (29.94%)**, and **2,987 fatal (14.94%)**.
- The file contains city and coordinate fields, so geographic and city-level analysis remains possible. It contains 8 cities and 34,529 total recorded casualties.

The original data source and the rules used to assign severity labels are not documented in the repository. Present these as patterns in the supplied dataset, not as verified national accident statistics.

## Project workflow

```text
Selected CSV
    -> quality audit and exploratory analysis
    -> charts and summary tables
    -> FastAPI filtered summaries and coordinate hotspots
    -> React dashboard with a Leaflet map

Selected CSV -> separate chronological severity-model training and evaluation
```

## Exploratory analysis

The EDA workflow creates 14 charts and summary tables. It examines severity, annual and monthly records, city, cause, road type, weather, traffic density, time of day, casualties, and approximate geographic groupings. These are descriptive comparisons; they do not prove that a factor caused an accident.

City record counts are not exposure-adjusted risk rates. The dataset does not include population, traffic volume, or road length, which would be needed for that comparison. The 2025 totals cover only part of the year.

## Dashboard and hotspot method

FastAPI reads the selected CSV and supplies the dashboard's filtered summaries, hotspot map, and nearest-hotspot lookup. The frontend filters by city, severity, weather, and time of day.

The main severity index starts at **0.000** as an unselected placeholder. Selecting any filter calculates the index for the matching records. Detect My Location clears the filters, zooms to the detected coordinates on every click, and shows the index of the nearest recorded cell. The city name appears directly below the score: the selected city for filters, All cities for filters spanning cities, or the nearest recorded cell's city for a location lookup. The most recent action determines the displayed summary; older responses cannot replace it. Resetting filters or clearing the last active filter returns the index to 0.000. Empty filtered results and lookup failures are labelled separately rather than presented as measured zero severity.

For the dashboard map, the backend groups coordinates into approximate **0.1-degree cells**. It weights severity as minor = 1, major = 2, and fatal = 3, then normalizes each cell's average severity weight to an index from 0 to 1:

| Severity index | Fixed summary label |
|---|---|
| Below 0.4 | Low |
| 0.4 to below 0.6 | Moderate |
| 0.6 to below 0.8 | High |
| 0.8 or above | Critical |

The map colors use a separate **relative severity scale** to show differences between historical cells. The 25th, 50th, and 75th percentiles of all unfiltered, mappable cell indices define the color bands: green (Low), yellow (Moderate), orange (High), and red (Critical). The current reference-cell count and exact thresholds are shown in the map legend. Boundary values enter the higher band. Ties can make the four groups different sizes.

The reference scale stays fixed when city, severity, weather, or time filters change. Marker popups show both the relative map band and the fixed index band. The map summary and Critical Map Cells count follow the map colors; the city severity summary and detected-location summary retain their fixed index labels. A red map cell means higher severity relative to this dataset, not a validated critical danger threshold. The numeric severity indices and accident records are unchanged. If a dataset cannot provide three distinct quartile boundaries, the map falls back to the fixed summary bands.

The index describes the severity mix of recorded accidents in each cell. The map also shows the number of records, severity counts, and casualties. It is **not exposure-adjusted risk**, a probability of a future accident, or live traffic information. The location lookup returns the nearest recorded coordinate cell and its distance; it does not predict danger at the user's precise location.

For Mumbai and Chennai, the map excludes coordinates outside the bundled OpenStreetMap city polygons. Each remaining cell marker uses an actual accepted record nearest its mean location, so rounding the cell center cannot place the marker offshore. Excluded coordinates remain in the CSV and in non-geographic city summaries; the dashboard reports how many matching records were excluded from the map. A point inside an administrative polygon is not proof of a road location, and the boundaries may include inland or administrative water areas. Source relations, license, and retrieval details are recorded in `Data/coastal_city_boundaries_provenance.txt`.

## Severity-model workflow

This is a supervised classification task: the model predicts a severity label for a record that already represents an accident. It does not predict whether an accident will occur.

- **Predictors:** `road_type`, `weather`, `traffic_density`, and `hour`.
- **Target:** `accident_severity` (`minor`, `major`, or `fatal`).
- `date` is used only to split records chronologically. `cause` and `casualties` are excluded because they describe the accident outcome.
- Categorical predictors are one-hot encoded; `hour` is scaled. The preprocessing is fit only on training records.
- Logistic Regression, Decision Tree, and Random Forest candidates were compared. Random Forest was selected by macro-F1 on the 2024 validation period.

| Split | Dates | Records |
|---|---|---:|
| Training | 2022-2023 | 12,205 |
| Validation and model selection | 2024 | 6,061 |
| Held-out evaluation | January-April 2025 | 1,734 |

The 2025 holdout was not used for training or model selection.

### Held-out results

| Model | Accuracy | Macro-F1 |
|---|---:|---:|
| Selected Random Forest | 35.76% | 32.99% |
| Majority-class baseline (always predicts minor) | 56.69% | 24.12% |

Fatal-class performance for the Random Forest was **16.39% precision, 33.59% recall, and 22.03% F1** across 262 actual fatal records. It correctly identified 88 of those 262 fatal cases. The model's macro-F1 is higher than the baseline's, but its accuracy is lower, and its fatal predictions are weak. Describe it as an experimental classifier, not a reliable safety decision system.

The trained pipeline is saved at `ML/model_artifacts/severity_pipeline.joblib`. The current website uses the backend for historical summaries and hotspot calculations; it does **not** call the trained classifier to predict new records.

## Implementation

- **Data analysis and model:** Python, pandas, scikit-learn.
- **Backend:** FastAPI reads `indian_roads_project_selected.csv` and provides filtered dashboard, hotspot, and nearest-cell endpoints.
- **Frontend:** React and Vite provide the dashboard; Leaflet displays the map with OpenStreetMap tiles.
- **Model artifact:** joblib stores the fitted preprocessing and classification pipeline.

## Short presentation script

"RoadSafe is a road-accident analysis dashboard built around a selected dataset of 20,000 records and 11 columns. We checked the data and used it to create charts about severity, cities, causes, road conditions, weather, and time. The React dashboard gets filtered summaries from a FastAPI backend and displays approximate coordinate hotspots on a Leaflet map. The hotspot index summarizes the severity mix of recorded accidents; it is not live or exposure-adjusted risk. Separately, we trained a Random Forest to classify an accident record as minor, major, or fatal, using road type, weather, traffic density, and hour. We trained on 2022-2023, selected the model using 2024, and evaluated it on January-April 2025. The model reached 35.76% accuracy and 32.99% macro-F1. It identified 33.59% of fatal cases, so it is an experimental result rather than a reliable safety tool. The dataset's source and label-generation rules also need verification." 

## Suggested speaking split for five people

1. **Problem and aim:** the project goal and what the dashboard summarizes.
2. **Dataset and preparation:** the 11 fields, quality audit, class distribution, and data-source caveat.
3. **EDA and map:** charts, approximate coordinate cells, severity index, and why it is not exposure-adjusted risk.
4. **Machine learning:** target, four predictors, chronological split, results, and fatal-class limitations.
5. **Implementation and demo:** FastAPI, React, filters, map, and the nearest-hotspot lookup.

## Quick answers

**Why use macro-F1 as well as accuracy?** Accuracy can favor the majority class. Macro-F1 gives each severity class equal weight. Here the selected model has lower accuracy than the majority baseline but higher macro-F1.

**How well did it identify fatal cases?** It recalled 33.59%: 88 of 262 actual fatal records. It missed the other 174, so this is not adequate for safety decisions.

**Does RoadSafe predict future accidents?** No. The dashboard summarizes historical records, and the separate model classifies severity for an accident record.

**Are the hotspot labels real-world risk levels?** No. They are categories derived from the selected data's severity mix in approximate coordinate cells. Traffic exposure and population are not included.

**What would improve the project?** Verify the dataset source and severity-label rules, obtain more representative data, and investigate why the allowed predictors have limited performance before claiming predictive value.
