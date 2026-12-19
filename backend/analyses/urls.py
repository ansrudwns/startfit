from django.urls import include, path

from .views import (
    AnalysisReportCompanyListView,
    AnalysisReportDetailView,
    IdeaAnalyzeView,
    IdeaReportListView,
    IdeaStructureView,
)

urlpatterns = [
    path("", include("analyses.track_b.urls")),
    path("ideas/<int:idea_id>/structure/", IdeaStructureView.as_view(), name="idea-structure"),
    path("ideas/<int:idea_id>/analyze/", IdeaAnalyzeView.as_view(), name="idea-analyze"),
    path("ideas/<int:idea_id>/reports/", IdeaReportListView.as_view(), name="idea-report-list"),
    path("reports/<int:report_id>/", AnalysisReportDetailView.as_view(), name="report-detail"),
    path(
        "reports/<int:report_id>/companies/",
        AnalysisReportCompanyListView.as_view(),
        name="report-company-list",
    ),
]
