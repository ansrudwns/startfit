from django.db import transaction
from django.utils import timezone
from ideas.revisions import check_revision
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.generics import ListAPIView, RetrieveAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from analyses.models import AnalysisReport, SimilarCompanyMatch
from analyses.serializers import (
    AnalysisReportDetailSerializer,
    AnalysisReportSummarySerializer,
    AnalyzeRequestSerializer,
    SimilarCompanyMatchSerializer,
    StructureRequestSerializer,
)
from analyses.services.orchestrator import get_reusable_report, run_idea_analysis
from analyses.services.structurer import structure_idea_version
from ideas.models import IdeaVersion, StartupIdea
from ideas.validators import validate_stored_choices
from startfit.permissions import IsIdeaOwner


class IdeaStructureView(APIView):
    permission_classes = [IsAuthenticated, IsIdeaOwner]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "ai_analysis"

    def check_throttles(self, request):
        return

    def post(self, request, idea_id):
        idea = get_object_or_404(StartupIdea, pk=idea_id)
        self.check_object_permissions(request, idea)

        serializer = StructureRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        version_no = serializer.validated_data.get("version_no", idea.latest_version_no)

        idea_version = get_object_or_404(
            IdeaVersion.objects.select_related("idea", "idea__user"),
            idea=idea,
            version_no=version_no,
        )
        check_revision(idea_version, serializer.validated_data.get("revision", idea_version.revision))
        validate_stored_choices(idea_version)
        super().check_throttles(request)
        result = structure_idea_version(idea_version)
        return Response(result, status=status.HTTP_200_OK)


class IdeaAnalyzeView(APIView):
    permission_classes = [IsAuthenticated, IsIdeaOwner]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "ai_analysis"

    def check_throttles(self, request):
        return

    def post(self, request, idea_id):
        idea = get_object_or_404(StartupIdea, pk=idea_id)
        self.check_object_permissions(request, idea)

        serializer = AnalyzeRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        version_no = serializer.validated_data.get("version_no", idea.latest_version_no)
        force_refresh = serializer.validated_data.get("force_refresh", False)

        # Keep network calls outside the transaction. A rejected request must not freeze editing.
        with transaction.atomic():
            idea_version = get_object_or_404(
                IdeaVersion.objects.select_for_update().select_related("idea", "idea__user"),
                idea=idea, version_no=version_no,
            )
            check_revision(idea_version, serializer.validated_data.get("revision", idea_version.revision))
            validate_stored_choices(idea_version)
            if force_refresh or get_reusable_report(idea_version) is None:
                super().check_throttles(request)
                if not idea_version.analysis_started_at:
                    idea_version.analysis_started_at = timezone.now()
                    idea_version.save(update_fields=["analysis_started_at"])

        report, cached = run_idea_analysis(idea_version, force_refresh=force_refresh)
        summary = AnalysisReportSummarySerializer(report).data
        payload = {
            "report_id": summary["report_id"],
            "idea_id": summary["idea_id"],
            "version_no": summary["version_no"],
            "status": summary["status"],
            "track_b_status": summary["track_b_status"],
            "cached": cached,
            "overall_score": summary["overall_score"],
            "company_scoring_mode": summary["company_scoring_mode"],
            "similar_company_count": summary["similar_company_count"],
            "external_api_status": summary["external_api_status"],
            "is_fallback": summary["is_fallback"],
            "created_at": summary["created_at"],
        }
        return Response(
            payload,
            status=status.HTTP_200_OK if cached else status.HTTP_201_CREATED,
        )


class IdeaReportListView(ListAPIView):
    serializer_class = AnalysisReportSummarySerializer
    permission_classes = [IsAuthenticated, IsIdeaOwner]

    def get_queryset(self):
        idea = get_object_or_404(StartupIdea, pk=self.kwargs["idea_id"])
        self.check_object_permissions(self.request, idea)
        return (
            AnalysisReport.objects.filter(idea_version__idea=idea)
            .select_related("idea_version")
            .prefetch_related("similar_companies")
            .order_by("-created_at", "-pk")
        )


class AnalysisReportDetailView(RetrieveAPIView):
    queryset = AnalysisReport.objects.select_related(
        "idea_version", "idea_version__idea"
    ).prefetch_related("similar_companies__company")
    serializer_class = AnalysisReportDetailSerializer
    permission_classes = [IsAuthenticated, IsIdeaOwner]
    lookup_url_kwarg = "report_id"


class AnalysisReportCompanyListView(ListAPIView):
    serializer_class = SimilarCompanyMatchSerializer
    permission_classes = [IsAuthenticated, IsIdeaOwner]

    def get_queryset(self):
        report = get_object_or_404(
            AnalysisReport.objects.select_related("idea_version__idea"),
            pk=self.kwargs["report_id"],
        )
        self.check_object_permissions(self.request, report)
        return SimilarCompanyMatch.objects.filter(report=report).select_related("company").order_by(
            "rank_order", "pk"
        )
