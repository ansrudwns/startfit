from django.db import transaction

from analyses.models import AnalysisReport, SimilarCompanyMatch

from .ai_client import DEFAULT_EMBEDDING_MODEL, get_text_embedding, is_valid_embedding
from .handoff import build_track_a_handoff
from .recommender import recommend_similar_companies


def _build_idea_embedding_input(idea_version) -> str:
    kw = idea_version.structured_keywords if isinstance(idea_version.structured_keywords, dict) else {}
    parts = [
        f"제목: {idea_version.idea.title}",
        f"문제: {idea_version.problem_statement}",
        f"솔루션: {idea_version.solution_summary}",
        f"목표 고객: {idea_version.target_customer}",
    ]
    if idea_version.core_technology:
        parts.append(f"핵심 기술: {idea_version.core_technology}")
    if idea_version.revenue_model:
        parts.append(f"수익 모델: {idea_version.revenue_model}")
    if kw.get("core_keywords"):
        parts.append("키워드: " + ", ".join(str(x) for x in kw["core_keywords"] if x))
    if kw.get("industry_tags"):
        parts.append("산업 태그: " + ", ".join(str(x) for x in kw["industry_tags"] if x))
    return "\n".join(parts)


def run_idea_analysis(
    idea_version,
    *,
    force_refresh: bool = False,
    use_live_embedding: bool = True,
) -> tuple[AnalysisReport, bool]:
    """Run Track A recommendation + handoff generation for an IdeaVersion, with report caching."""
    if not force_refresh:
        existing = (
            AnalysisReport.objects.filter(
                idea_version=idea_version,
                status=AnalysisReport.Status.COMPLETED,
            )
            .order_by("-created_at", "-pk")
            .first()
        )
        if existing is not None:
            return existing, True

    idea_embedding = idea_version.embedding_vector if is_valid_embedding(idea_version.embedding_vector) else None
    if idea_embedding is None and use_live_embedding:
        fetched = get_text_embedding(_build_idea_embedding_input(idea_version))
        if is_valid_embedding(fetched):
            idea_embedding = fetched
            idea_version.embedding_vector = fetched
            idea_version.save(update_fields=["embedding_vector"])

    recommendation_result = recommend_similar_companies(
        idea_version,
        idea_embedding=idea_embedding,
    )
    handoff = build_track_a_handoff(
        idea_version,
        recommendation_result,
        idea_embedding=idea_embedding,
    )

    is_fallback = recommendation_result.scoring_mode != "hybrid"
    if recommendation_result.scoring_mode == "hybrid":
        model_used = DEFAULT_EMBEDDING_MODEL
    elif recommendation_result.scoring_mode == "tfidf_fallback":
        model_used = "tfidf_fallback"
    else:
        model_used = ""

    match_count = len(recommendation_result.matches)
    executive_summary = (
        f"'{idea_version.idea.title}' v{idea_version.version_no}에 대해 "
        f"기업 데이터셋 {recommendation_result.scored_count}건을 비교해 유사 기업 {match_count}건을 선정했습니다."
    )

    with transaction.atomic():
        report = AnalysisReport.objects.create(
            idea_version=idea_version,
            status=AnalysisReport.Status.COMPLETED,
            overall_score=None,
            score_breakdown={},
            executive_summary=executive_summary,
            market_tech_analysis=handoff["market_tech_analysis"],
            evaluation_rationale=[],
            trend_snapshot=handoff["trend_snapshot"],
            external_api_status=handoff["external_api_status"],
            roadmap_summary=[],
            data_sources_used=["한국산업은행 KDB 넥스트라운드 CSV", "yc-oss/api"],
            analysis_limitations=" ".join(handoff["market_tech_analysis"]["limitations"]),
            track_a_handoff=handoff,
            ai_model_used=model_used,
            is_fallback=is_fallback,
        )

        SimilarCompanyMatch.objects.bulk_create(
            [
                SimilarCompanyMatch(
                    report=report,
                    company=cand.company,
                    similarity_score=cand.similarity_score,
                    axis_scores=cand.axis_scores,
                    score_breakdown=cand.score_breakdown,
                    case_category=cand.case_category,
                    recommendation_reason=cand.recommendation_reason,
                    fact_summary_json=cand.fact_summary_json,
                    comparison_json=cand.comparison_json,
                    hypothesis_json=cand.hypothesis_json,
                    rank_order=cand.rank_order,
                )
                for cand in recommendation_result.matches
            ]
        )

    return report, False
