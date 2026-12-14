from django.urls import path

from .views import (
    AnalysisReportCompanyListView,
    AnalysisReportDetailView,
    IdeaAnalyzeView,
    IdeaReportListView,
)

urlpatterns = [
    path("ideas/<int:idea_id>/analyze/", IdeaAnalyzeView.as_view(), name="idea-analyze"),
    path("ideas/<int:idea_id>/reports/", IdeaReportListView.as_view(), name="idea-report-list"),
    path("reports/<int:report_id>/", AnalysisReportDetailView.as_view(), name="report-detail"),
    path(
        "reports/<int:report_id>/companies/",
        AnalysisReportCompanyListView.as_view(),
        name="report-company-list",
    ),
]
