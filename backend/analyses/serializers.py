from rest_framework import serializers

from analyses.models import AnalysisReport, SimilarCompanyMatch


class AnalyzeRequestSerializer(serializers.Serializer):
    version_no = serializers.IntegerField(min_value=1, required=False)
    force_refresh = serializers.BooleanField(required=False, default=False)


class SimilarCompanyMatchSerializer(serializers.ModelSerializer):
    company_id = serializers.IntegerField(source="company.pk", read_only=True)
    name = serializers.CharField(source="company.company_name", read_only=True)
    source_name = serializers.CharField(source="company.source_name", read_only=True)
    operating_status = serializers.CharField(source="company.operating_status", read_only=True)
    source_url = serializers.URLField(source="company.source_url", read_only=True)

    class Meta:
        model = SimilarCompanyMatch
        fields = (
            "id",
            "company_id",
            "name",
            "source_name",
            "operating_status",
            "source_url",
            "rank_order",
            "similarity_score",
            "axis_scores",
            "score_breakdown",
            "case_category",
            "recommendation_reason",
            "fact_summary_json",
            "comparison_json",
            "hypothesis_json",
        )


class AnalysisReportSummarySerializer(serializers.ModelSerializer):
    report_id = serializers.IntegerField(source="pk", read_only=True)
    idea_id = serializers.IntegerField(source="idea_version.idea_id", read_only=True)
    version_no = serializers.IntegerField(source="idea_version.version_no", read_only=True)
    company_scoring_mode = serializers.SerializerMethodField()
    similar_company_count = serializers.SerializerMethodField()

    def get_company_scoring_mode(self, obj):
        if isinstance(obj.track_a_handoff, dict):
            return obj.track_a_handoff.get("company_scoring_mode")
        return None

    def get_similar_company_count(self, obj):
        return obj.similar_companies.count()

    class Meta:
        model = AnalysisReport
        fields = (
            "report_id",
            "idea_id",
            "version_no",
            "status",
            "overall_score",
            "company_scoring_mode",
            "similar_company_count",
            "external_api_status",
            "is_fallback",
            "created_at",
        )


class AnalysisReportDetailSerializer(serializers.ModelSerializer):
    idea_id = serializers.IntegerField(source="idea_version.idea_id", read_only=True)
    idea_title = serializers.CharField(source="idea_version.idea.title", read_only=True)
    version_no = serializers.IntegerField(source="idea_version.version_no", read_only=True)
    similar_companies = SimilarCompanyMatchSerializer(many=True, read_only=True)

    class Meta:
        model = AnalysisReport
        fields = (
            "id",
            "idea_id",
            "idea_title",
            "version_no",
            "status",
            "overall_score",
            "score_breakdown",
            "executive_summary",
            "market_tech_analysis",
            "evaluation_rationale",
            "trend_snapshot",
            "external_api_status",
            "roadmap_summary",
            "data_sources_used",
            "analysis_limitations",
            "ai_model_used",
            "is_fallback",
            "similar_companies",
            "track_a_handoff",
            "created_at",
        )
