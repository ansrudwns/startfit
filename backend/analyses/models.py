from django.db import models

from datasets.models import StartupCompany
from ideas.models import IdeaVersion


class AnalysisReport(models.Model):
    class Status(models.TextChoices):
        PENDING = "PENDING", "진행 중"
        COMPLETED = "COMPLETED", "완료"
        FAILED = "FAILED", "실패"

    idea_version = models.ForeignKey(
        IdeaVersion, on_delete=models.CASCADE, related_name="reports"
    )
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.COMPLETED)
    overall_score = models.IntegerField(blank=True, null=True)
    score_breakdown = models.JSONField(default=dict, blank=True)
    executive_summary = models.TextField(blank=True)
    market_tech_analysis = models.JSONField(default=dict, blank=True)
    evaluation_rationale = models.JSONField(default=list, blank=True)
    trend_snapshot = models.JSONField(blank=True, null=True)
    external_api_status = models.JSONField(default=dict, blank=True)
    roadmap_summary = models.JSONField(default=list, blank=True)
    data_sources_used = models.JSONField(default=list, blank=True)
    analysis_limitations = models.TextField(blank=True)
    track_a_handoff = models.JSONField(default=dict, blank=True)
    ai_model_used = models.CharField(max_length=50, blank=True, default="")
    is_fallback = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-pk"]

    def __str__(self):
        return f"Report #{self.pk} ({self.idea_version})"


class SimilarCompanyMatch(models.Model):
    class CaseCategory(models.TextChoices):
        GROWTH = "GROWTH", "성장/운영"
        DISCONTINUED = "DISCONTINUED", "중단/폐업"
        ACQUIRED = "ACQUIRED", "인수/엑싯"

    report = models.ForeignKey(
        AnalysisReport, on_delete=models.CASCADE, related_name="similar_companies"
    )
    company = models.ForeignKey(
        StartupCompany, on_delete=models.CASCADE, related_name="analysis_matches"
    )
    similarity_score = models.FloatField()
    axis_scores = models.JSONField(default=dict, blank=True)
    score_breakdown = models.JSONField(default=dict, blank=True)
    case_category = models.CharField(
        max_length=20, choices=CaseCategory.choices, blank=True, null=True
    )
    recommendation_reason = models.TextField(blank=True)
    fact_summary_json = models.JSONField(default=dict, blank=True)
    comparison_json = models.JSONField(default=dict, blank=True)
    hypothesis_json = models.JSONField(default=dict, blank=True)
    rank_order = models.PositiveSmallIntegerField()

    class Meta:
        ordering = ["rank_order", "pk"]
        constraints = [
            models.UniqueConstraint(
                fields=["report", "company"], name="unique_report_company"
            ),
        ]

    def __str__(self):
        return f"#{self.rank_order} {self.company.company_name} ({self.similarity_score:.3f})"
