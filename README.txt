Copy these folders over your project root (paths match your project).

NEW files
  frontend/src/dashboard/HistoricalRecords.jsx
  frontend/src/hooks/usePredictionRecords.js

UPDATED files
  backend/app/api/routes/ml_prediction.py
  backend/app/schemas/dashboard_usage.py
  backend/app/schemas/prediction.py
  backend/app/services/dashboard.py
  backend/app/services/dashboard_usage.py
  backend/app/services/prediction_history.py
  backend/tests/test_dashboard_usage.py
  backend/tests/test_latest_prediction_integration.py
  backend/tests/test_model_integration.py
  frontend/src/dashboard/LatestPrediction.jsx
  frontend/src/dashboard/UsageCharts.jsx
  frontend/src/hooks/useDashboardUsage.js
  frontend/src/ml-prediction/PredictionHistory.jsx
  frontend/src/pages/Dashboard.jsx
  frontend/src/services/dashboardService.js
  frontend/src/services/predictionService.js

DELETE from your project
  frontend/src/dashboard/HistoryRange.jsx
  frontend/src/dashboard/UsageHistory.jsx
