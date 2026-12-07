# RoadSafe viva preparation

Prepared from the current repository on December 7, 2026. Learn the short answers first. Use the follow-ups when asked for detail. These answers describe the implemented project, rather than features that might be added later.

## Your opening answer: about 30 seconds

> Ma'am, RoadSafe is a road-accident analysis prototype using 20,000 records and 11 selected columns. We use Python for data preparation and analysis, FastAPI for the backend, and React with Leaflet for the dashboard. Users can filter historical accident records, compare severity patterns, and view approximate geographic hotspots. Separately, we trained and evaluated a Random Forest to classify an accident record as minor, major, or fatal. The dashboard's severity index is calculated from historical records; it is separate from the trained classifier.

## Facts to memorize

| Item | Current project fact |
|---|---|
| Original / cleaned source | 20,000 rows, 24 columns |
| Selected project dataset | 20,000 rows, 11 columns |
| Actual dates in the data | January 1, 2022 to April 15, 2025 |
| Cities | Bangalore, Chandigarh, Chennai, Delhi, Hyderabad, Kolkata, Mumbai, Pune |
| Severity counts | Minor: 11,025; major: 5,988; fatal: 2,987 |
| Total recorded casualties | 34,529; this is not a separate fatalities count |
| Model inputs | Road type, weather, traffic density, hour |
| Model target | Accident severity: minor / major / fatal |
| Train / validation / test rows | 12,205 / 6,061 / 1,734 |
| Train / validation / test periods | 2022–2023 / 2024 / January–April 2025 |
| Selected model | Random Forest, selected by 2024 validation macro-F1 |
| Test accuracy / macro-F1 | 35.76% / 32.99% |
| Always-minor baseline accuracy / macro-F1 | 56.69% / 24.12% |
| Fatal-class precision / recall / F1 | 16.39% / 33.59% / 22.03% |
| Actual fatal test records detected | 88 of 262; 174 missed |
| Current map | 149 cells, 16,690 mapped records, 3,310 records excluded from geographic mapping |
| Current map color boundaries | 0.5170 / 0.5330 / 0.5540; dataset-relative quartiles |

Map counts and thresholds are properties of the current files and can change when the dataset or geographic validation changes. Read the live legend during the demo.

![Accuracy and macro-F1 of the saved Random Forest and majority-class baseline on the 2025 holdout](viva_preparation/model_metrics.png)

The Random Forest has higher macro-F1 and lower accuracy than the baseline. Neither fact makes it a dependable safety model.

## Questions most likely to expose an overclaim

### 1. Does your website predict accidents?

> Ma'am, the website summarizes historical accident data. The separate ML model classifies the severity of a record that already represents an accident. We do not predict whether a future accident will occur.

**Follow-up: Where does the website call the ML model?** It currently does not. The backend calculates summaries and hotspot scores directly from the CSV. The saved model is evaluated separately by the ML scripts.

### 2. What is the dataset source? Is this government data?

> The current repository contains the supplied dataset, but does not document its original publisher, collection method, or severity-label definitions. We cannot claim that it is verified government data or representative national accident statistics.

Do not invent a Kaggle link, government publisher, or collection process. If you know the real source separately, bring the exact dataset page and license to the viva. The OpenStreetMap boundary source is separate from the accident-data source.

### 3. Your model accuracy is only 35.76%. Why is that acceptable?

> It is a weak experimental result, and we do not present it as deployment-ready. We compared it with a majority-class baseline. Our model improved macro-F1 across the three classes but performed worse on overall accuracy. Better data and stronger validation are needed.

Do not say that it has high accuracy or is reliable because it uses Random Forest. The inference that the four allowed predictors contain limited signal is plausible, but the exact reason for poor performance has not been established.

### 4. Why does the baseline have better accuracy?

> Minor accidents are the largest class. Predicting minor for every test record gets 56.69% accuracy, but detects no major or fatal cases. Our weighted model makes more minority-class predictions, which improves macro-F1, with more errors overall.

**Follow-up: Does higher macro-F1 prove your model is good?** No. It improves one chosen metric relative to that baseline; fatal recall and precision remain poor.

### 5. Why can a red marker have an index around 0.56 and a Moderate summary label?

> The map uses relative severity bands based on quartiles of all mappable cells. The summary uses fixed index bands. A red marker is in the highest relative band in this dataset; it is not a scientifically validated critical-danger threshold. Both labels and the numerical score are shown in the popup.

### 6. Does a zero initial index mean there is no danger?

> No. The initial 0.000 is a no-selection placeholder. A measured index is calculated only after selecting a filter or detecting a location. The screen says No selection yet. Empty results and lookup errors have separate messages.

## Dataset and preparation

### 7. How did you merge 24 columns into 11?

> We used column selection. We retained the 11 fields needed for the project, with all 20,000 records preserved. The date representation was standardized. We did not combine 24 values into 11 new values.

The selected fields are: `date`, `city`, `latitude`, `longitude`, `hour`, `road_type`, `weather`, `traffic_density`, `cause`, `casualties`, `accident_severity`.

**Why remove the other fields?** IDs were unnecessary for the displayed analysis; the dashboard uses hour rather than minute-level time; weekday/weekend can be derived from date; other fields were outside the selected scope. This was a scope-based choice, not a statistically proven optimal feature selection.

**If asked to show the export code:** the checked-in files match this column subset, including equivalent dates, but an explicit reproducible script that exports the selected CSV is currently missing. Do not point to `01_data_cleaning.py` and claim that it reduces the columns: that script saves the full cleaned schema.

### 8. Why are there 11 dataset columns but only four model inputs?

> The full project needs fields for maps, charts, chronological splitting, and the target. Only road type, weather, traffic density, and hour are used as predictors.

| Stage | Column count / meaning |
|---|---|
| Original and cleaned CSV | 24 columns |
| Selected project CSV | 11 columns, including the target and analysis fields |
| Logical ML input | 4 predictor columns |
| Encoded saved-model input | 10 numerical columns: 9 one-hot indicators plus hour |

The target is not counted as a predictor. Do not call all 11 fields model features.

### 9. What cleaning did you actually perform?

> The first cleaning script fills missing festival values with No Festival and parses date and time. It also checks duplicates, numeric ranges, categories, coordinates, IDs, and time consistency. The selected-file audit separately checks the final 11-column dataset.

The raw file has 19,885 missing festival values. The cleaned and selected files have no missing cells. Festival is not in the selected 11-column dataset. Checking for a problem does not mean that problematic rows were found or removed.

### 10. What does the second cleaning script do? Did you combine two datasets?

> The second script handles a different schema, `accident_prediction_india.csv`, including missing categories and a flag for fatalities exceeding casualties. The running dashboard and current severity model use the selected subset of the first dataset. The two cleaning files are not sequential stages of one merged dataset.

### 11. Does your quality report prove every coordinate is correct?

> No. The original audit checks numeric coordinates against broad latitude/longitude bounds. A coordinate can pass those bounds and still be offshore or outside its labelled city. The map now adds polygon checks for Mumbai and Chennai.

### 12. Can you say which city is most dangerous?

> We can compare counts and severity mix within this dataset. We cannot infer the most dangerous city because population, traffic exposure, road length, and reporting coverage are missing.

Chandigarh has the largest record count in this file: 2,577. That is not a national risk ranking. Likewise, distraction is the most frequent recorded cause, with 4,026 records; its count alone does not prove causation.

### 13. Why does 2025 have fewer accidents?

> The file ends on April 15, 2025. Its 2025 count covers a partial year, so comparing it directly with full-year totals would be misleading.

## Index, map, filters, and location

### 14. What exactly is the severity index?

> We assign weights of 1 to minor, 2 to major, and 3 to fatal records. We calculate the average weight and divide by 3.

`Index = (minor count + 2 × major count + 3 × fatal count) / (3 × labelled accident count)`

Example: six minor, three major, and one fatal accident give `(6 + 6 + 3) / 30 = 0.500`.

The weights are a transparent project convention, not an officially validated scale. Equal numerical gaps between severity labels are an assumption.

### 15. Why is the index a decimal instead of a percentage?

> It is a normalized severity score. We could multiply it by 100 to express a percentage of the maximum score, but that would still not be the probability of an accident.

**Follow-up: Is the actual observed range zero to one?** With the three nonzero weights, a nonempty valid group ranges from one-third for all-minor records to one for all-fatal records. Initial UI zero is a placeholder, not a computed accident-group index.

### 16. What are the fixed severity bands?

| Fixed index | Label |
|---|---|
| Below 0.4 | Low |
| 0.4 to below 0.6 | Moderate |
| 0.6 to below 0.8 | High |
| 0.8 or above | Critical |

These are chosen project thresholds. Do not describe them as medical, legal, or government standards.

### 17. Why did almost all markers originally look yellow?

> Their scores were concentrated in a narrow interval inside the fixed Moderate band. We added a separate, clearly labelled relative color scale so differences between cells are visible. The numeric index formula was not replaced by colors.

Current relative map bands are green below 0.5170, yellow from 0.5170 to below 0.5330, orange from 0.5330 to below 0.5540, and red from 0.5540 upward. These are quartile boundaries of the 149 mappable reference cells. Tied scores receive the same band, so group sizes need not be equal.

### 18. Do the color boundaries change when I select Delhi?

> No. The reference uses the full unfiltered mappable dataset. Filtering can change a cell's records and score, but it does not redefine the reference thresholds.

### 19. How do you create a hotspot?

> We round coordinates to one decimal place to form approximate 0.1-degree groups, aggregate accident counts and severity within each group, and calculate its index. We place the marker at a retained recorded coordinate near the group's mean location.

These are coarse geographic groups, not road segments or precision danger zones. Degree-based cells are not equal-area squares; their ground dimensions vary with latitude. No DBSCAN or K-means clustering is used by the current backend.

### 20. Why were some Mumbai and Chennai points in the ocean?

> Some supplied coordinates fell outside the labelled city's boundary, and using rounded grid centers could move markers further. We now exclude out-of-boundary coastal records from geographic calculations and use actual retained coordinates as marker positions.

The polygons are bundled OpenStreetMap administrative boundaries, with source relations and license recorded in the project. They can contain administrative or inland water areas and do not certify road positions.

### 21. Why do map counts and total accident counts differ?

> Charts and city-level summaries retain all matching records. The map uses records that pass its geographic checks. We report mapped and unmapped counts separately instead of silently changing the source dataset.

Current coastal exclusions: Mumbai 1,818 of 2,492 records; Chennai 1,492 of 2,575. Overall 16,690 records are mapped and 3,310 excluded from mapping. This is a substantial location-quality limitation, not a claim that all retained observations are verified road accidents.

### 22. How does Detect My Location work?

> The browser supplies coordinates after location access is allowed. The frontend requests the backend's nearest recorded cell. The backend compares locations using the haversine great-circle distance and returns the nearest cell's index and distance.

The displayed city is the nearest recorded cell's city. It is not independently reverse-geocoded proof of the user's municipality. The nearest cell may be far away because the dataset covers only eight cities; there is currently no maximum-distance rejection threshold.

### 23. What happens when I repeatedly detect or change filters quickly?

> Each action gets a new request identifier. The latest action controls the index and map focus. Obsolete responses are ignored or aborted. A repeat detection triggers a new zoom even if it returns identical coordinates.

Selecting filters uses the filtered-record index. Detect My Location clears filters and uses the nearest-cell index. Reset or clearing the last active filter returns the main index to its unselected zero placeholder.

### 24. What if I filter to only fatal accidents?

> Every included severity weight is 3, so every nonempty filtered cell has index 1.000. That is a consequence of filtering on the label, not evidence that the entire city has become more dangerous.

## Machine learning

### 25. Why supervised classification, and what are X and y?

> The dataset already contains severity labels, so we train a supervised multiclass classifier. X contains road type, weather, traffic density, and hour. y contains minor, major, or fatal.

Logistic Regression, Decision Tree, and Random Forest are classifiers here. The numerical severity index is a separate descriptive calculation.

### 26. Why exclude cause, casualties, city, and coordinates?

> Cause and casualties describe the recorded outcome and can introduce information unavailable for a prospective prediction. City and coordinates are excluded to reduce geographic memorization. Date establishes the chronological split.

This choice does not prove that the remaining variables are measured before an accident or that the model generalizes to unseen cities; dataset measurement timing and provenance remain undocumented.

### 27. What preprocessing is used?

> Categorical inputs use most-frequent imputation and one-hot encoding, with unknown categories ignored. Hour uses median imputation. Logistic Regression additionally scales hour; the saved tree-based Random Forest does not require or apply that scaling.

The current dataset has no missing predictor cells, so the imputers are safeguards. Transformations are fitted on training data only. One-hot encoding avoids inventing a numeric order between categories such as clear, fog, and rain.

### 28. Why Random Forest? What are its parameters?

> We compared three model types on 2024 validation data. Random Forest had the highest validation macro-F1 among those candidates, about 0.3208, so it was selected under our declared criterion.

The saved classifier uses 100 trees, maximum depth 12, minimum leaf size 3, `class_weight="balanced_subsample"`, and random state 42. A forest combines trees trained with randomness in samples and candidate features. These settings were fixed choices; do not claim an exhaustive hyperparameter search was performed.

### 29. Why use chronological splitting instead of a random 80/20 split?

> Training on 2022–2023, selecting using 2024, and testing using 2025 approximates learning from older records and evaluating on later ones. It avoids mixing future-period records into training.

The older `02_model_training.py` does use a random stratified split and more predictors. It is an earlier experiment, not the source of the current four-feature chronological model results.

### 30. What is data leakage, and how did you address it?

> Leakage happens when information unavailable at prediction time influences model fitting or selection. We exclude outcome fields, fit preprocessing only on training rows, select using validation data, and reserve the 2025 holdout for evaluation.

These measures reduce specific leakage paths. They do not resolve unknown label-generation rules, undocumented data collection, or every possible dependency between records.

### 31. Explain accuracy, precision, recall, and F1.

- Accuracy: correct predictions divided by all predictions.
- Fatal precision: correctly predicted fatal records divided by all records predicted fatal.
- Fatal recall: correctly predicted fatal records divided by all actually fatal records.
- F1: `2 × precision × recall / (precision + recall)`.
- Macro-F1: calculate F1 for each class, then average the three equally.
- Weighted-F1: average class F1 values weighted by each class's number of true records.

In the test matrix, fatal precision is `88 / (305 + 144 + 88) = 16.39%`; fatal recall is `88 / 262 = 33.59%`. If the examiner asks about a dangerous failure, the model missed 174 of the 262 fatal cases.

### 32. Did you use cross-validation or tune thresholds?

> Main selection uses the 2024 chronological validation period. A separate temporal comparison also checks training on 2022 and validating on 2023, then training on 2022–2023 and validating on 2024. It does not use the 2025 holdout. No probability thresholds were tuned.

Do not claim random k-fold cross-validation, a grid search, or a retrained final model on 2022–2024. The saved selected pipeline remains fitted on 2022–2023.

### 33. Why not add more complex models to improve accuracy?

> More complexity does not create missing predictive information or fix unreliable data. We should first verify provenance and labels, improve representative data and features, and evaluate using a clear validation protocol. Trying models repeatedly against the test set would compromise the holdout.

## Architecture and demonstration

### 34. Explain the application flow.

> React sends filter or location requests to FastAPI. Pandas loads and caches the selected CSV. The backend filters records, calculates summaries and hotspot data, and returns JSON. React renders the charts and Leaflet renders the map using OpenStreetMap tiles.

The application reads local CSV files; there is no application database or live accident feed. API documentation is available at `http://127.0.0.1:8000/docs` while the backend runs.

### 35. What endpoints should you know?

| Endpoint | Purpose |
|---|---|
| `/filtered-dashboard` | Filtered statistics, charts, filter options, and map reference scale |
| `/filtered-risk-zones` | Filtered geographic cells and their indices / bands |
| `/risk?latitude=...&longitude=...` | Nearest recorded cell and its distance |
| `/statistics`, `/analysis`, `/risk-zones` | Unfiltered summary endpoints |

FastAPI validates required query argument types; the location endpoint also checks latitude/longitude ranges. The frontend handles denied/unavailable geolocation and failed backend requests.

### 36. How would you test it?

> We test initial zero state, selected filters, reset, delayed responses, repeated identical-coordinate detection, city labels, geographic boundary checks, and count consistency. There are 11 frontend state/map tests and four geographic tests. The frontend also passes lint and production-build checks.

Relevant commands: `npm test`, `npm run lint`, `npm run build` from `frontend`, and `python -m unittest Backend.test_geography -v` from the project root. These checks do not establish real-world predictive accuracy.

### 37. What are the main limitations and next steps?

> The accident dataset's source and label definitions need verification. Geographic validation currently adds city polygons only for Mumbai and Chennai. Cells are coarse, the index uses assumed ordinal weights, and no traffic-exposure denominator is available. The classifier's fatal precision and recall are weak, and it is not integrated into the website. Better representative data and consistent validation come before deployment claims.

## Inspection findings you should know before the viva

These are actual repository inconsistencies, rather than suggested answers that hide them. Application behavior was not changed during this preparation task.

1. **Time-of-day definitions differ.** The backend uses Morning 05–11, Afternoon 12–16, Evening 17–20, Night 21–04. The EDA script uses Night 00–05, Morning 06–11, Afternoon 12–17, Evening 18–23. Counts can differ at hours 05, 17, and 21–23. These definitions should be unified before presenting the EDA time-period chart as equivalent to the dashboard.
2. **`ML/DATASET_PROVENANCE.md` is outdated about active inputs.** It describes the earlier cleaned CSV and 11 predictors. The current training script, metadata, and reports use the selected CSV and four predictors. Use those current files when answering model questions.
3. **The presentation summary overgeneralizes scaling.** Its ML bullet says hour is scaled. The actual saved Random Forest's numeric pipeline contains the imputer without a scaler; scaling is enabled for Logistic Regression.
4. **The selected-CSV export is not documented as an executable pipeline step.** The contents were verified to match the 24-column cleaned file's selected columns and equivalent dates, but the explicit selection/export script is absent.
5. **Older experiments use different methods.** `ML/02_model_training.py` uses more predictors and a random split. `ML/03_risk_zone_generation.py` builds an older 0–100 score combining normalized frequency and severity totals. Neither defines the current backend's index. Do not mix their formulas or results into the demo explanation.
6. **Original coordinate checks were broad.** A passing range check did not guarantee that a record lay in the labelled city. The new coastal mask affects the map, while the original EDA geographic plots still describe the unmasked selected CSV.

## A safe five-minute demo

1. Refresh the dashboard. Point out that 0.000 means no selection yet.
2. Select Delhi. Show its 0.533 summary, city label, 2,433 matching records, map, and charts.
3. Add a weather filter. Explain that the subset changes, so its index may change, while the reference color scale remains fixed.
4. Reset filters. Confirm that the main score returns to 0.000.
5. Detect your location. Explain that filters clear and the summary refers to the nearest recorded cell; show its city and distance. Zoom the map out, detect again, and show that it recenters.
6. Select Mumbai or Chennai. Point out the separate excluded-from-map count and the retained on-boundary-validated marker coordinates.
7. Open the training and evaluation reports. State the actual model metrics and one limitation before being asked.

If a request fails, explain the observed error. Do not describe a pending result as a zero-risk location or invent a result to continue the presentation.

## Mock viva: answer without reading

1. What does RoadSafe do in 30 seconds?
2. Is the severity index an ML prediction? Explain the two workflows.
3. Calculate the index for four minor, four major, and two fatal accidents. **Check:** 18 / 30 = 0.600.
4. Why can a 0.56 marker be red while its fixed label is Moderate?
5. Why is your model less accurate than always predicting minor?
6. Explain the difference between fatal precision and fatal recall using your test counts.
7. Why is cause useful for EDA but excluded from the current model?
8. If no location or filter is selected, what does 0.000 mean?
9. Why are some city records missing from the map but present in the totals?
10. Show which code is current and identify one older experiment that should not be used to explain the website.

## Evidence to keep open

- [Current training pipeline](ML/04_train_severity_model.py)
- [Training and validation report](ML/reports/training_report.md)
- [Held-out evaluation and confusion matrix](ML/reports/evaluation_report.md)
- [Saved model metadata](ML/model_artifacts/severity_model_metadata.json)
- [Current backend aggregation and index code](Backend/filters_api.py)
- [Nearest-cell lookup and distance code](Backend/main.py)
- [Coastal validation code](Backend/geography.py)
- [Coastal boundary provenance](Data/coastal_city_boundaries_provenance.txt)
- [Selected-data audit](Data/indian_roads_project_selected_quality_report.txt)
- [Current EDA script](EDA/01_EDA.py)

When unsure, say: "That part is not established by our current implementation or evidence. Here is what we have verified." Then answer the narrower question you can support.
