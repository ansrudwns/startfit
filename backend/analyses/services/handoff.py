from django.utils import timezone

from .ai_client import DEFAULT_EMBEDDING_DIMENSIONS, DEFAULT_EMBEDDING_MODEL, is_valid_embedding
from .recommender import RecommendationResult, sanitize_http_url


def _non_empty(value):
    if not isinstance(value, str):
        return None
    stripped = value.strip()
    return stripped or None


def _normalize_structured_keywords(raw_kw):
    if not isinstance(raw_kw, dict):
        return None
    core_keywords = [str(x).strip() for x in raw_kw.get("core_keywords", []) if str(x).strip()]
    industry_tags = [str(x).strip() for x in raw_kw.get("industry_tags", []) if str(x).strip()]
    if not core_keywords and not industry_tags:
        return None

    allowed_customer = {"B2B", "B2C", "B2B2C", "B2G", "UNKNOWN", None}
    allowed_revenue = {"SUBSCRIPTION", "TRANSACTION", "LICENSE", "AD", "ETC", None}
    customer_type = raw_kw.get("target_customer_type")
    revenue_model = raw_kw.get("revenue_model")
    return {
        "core_keywords": core_keywords,
        "industry_tags": industry_tags,
        "target_customer_type": customer_type if customer_type in allowed_customer else None,
        "revenue_model": revenue_model if revenue_model in allowed_revenue else None,
    }


def _normalize_search_queries(raw_queries):
    if not isinstance(raw_queries, dict):
        return {"patent_queries": [], "trend_queries": []}
    return {
        "patent_queries": [str(x).strip() for x in raw_queries.get("patent_queries", []) if str(x).strip()],
        "trend_queries": [str(x).strip() for x in raw_queries.get("trend_queries", []) if str(x).strip()],
    }


def _normalize_missing_fields(raw_missing):
    if not isinstance(raw_missing, list):
        return []
    items = []
    for entry in raw_missing:
        if isinstance(entry, dict):
            field = _non_empty(entry.get("field"))
            question = _non_empty(entry.get("question"))
            if field and question:
                items.append({"field": field, "question": question})
    return items


def build_track_a_handoff(
    idea_version,
    recommendation_result: RecommendationResult,
    *,
    idea_embedding=None,
) -> dict:
    """Build a Track A -> Track B handoff payload conforming to docs/source/track-a-handoff.schema.json."""
    now_iso = timezone.localtime(timezone.now()).isoformat(timespec="seconds")
    idea = idea_version.idea
    user = idea.user

    structured_keywords = _normalize_structured_keywords(idea_version.structured_keywords)
    idea_structure_status = "ok" if structured_keywords is not None else "not_requested"

    if recommendation_result.scored_count > 0:
        company_search_status = "ok"
        scoring_mode = recommendation_result.scoring_mode
        search_summary = {
            "scored_count": recommendation_result.scored_count,
            "eligible_count": recommendation_result.eligible_count,
        }
    else:
        company_search_status = "not_requested"
        scoring_mode = None
        search_summary = None

    company_comparison_status = "partial" if recommendation_result.matches else "not_requested"

    raw_stage = getattr(user, "startup_stage", None)
    startup_stage = raw_stage if raw_stage in {"PRE_STARTUP", "EARLY", "GROWTH", "ETC"} else None

    embedding_payload = None
    if is_valid_embedding(idea_embedding):
        embedding_payload = {
            "model": DEFAULT_EMBEDDING_MODEL,
            "dimensions": DEFAULT_EMBEDDING_DIMENSIONS,
            "values": [float(v) for v in idea_embedding],
        }

    sources = {}
    similar_companies_payload = []
    verified_facts = []

    for cand in recommendation_result.matches:
        comp = cand.company
        comp_ref = f"company:{comp.pk}"
        collected_iso = timezone.localtime(comp.collected_at).isoformat(timespec="seconds")
        sources[comp_ref] = {
            "source_name": comp.source_name,
            "source_url": sanitize_http_url(comp.source_url),
            "collected_at": collected_iso,
        }

        for sig in comp.signals.all():
            sig_ref = f"signal:{sig.pk}"
            if _non_empty(sig.title) and _non_empty(sig.summary):
                sources[sig_ref] = {
                    "source_name": _non_empty(sig.source_name) or comp.source_name,
                    "source_url": sanitize_http_url(sig.source_url),
                    "collected_at": timezone.localtime(sig.collected_at).isoformat(timespec="seconds"),
                }

        comp_entry = {
            "company_id": comp.pk,
            "name": comp.company_name,
            "rank_order": cand.rank_order,
            "similarity_score": cand.similarity_score,
            "axis_scores": cand.axis_scores,
            "score_breakdown": cand.score_breakdown,
            "operating_status": comp.operating_status,
            "status_verified_at": (
                timezone.localtime(cand.company.signals.first().collected_at).isoformat(timespec="seconds")
                if cand.company.signals.exists()
                else None
            ),
            "case_category": cand.case_category,
            "recommendation_reason": cand.recommendation_reason,
            "source_ref": comp_ref,
            "fact_summary_json": cand.fact_summary_json,
            "comparison_json": cand.comparison_json,
            "hypothesis_json": cand.hypothesis_json,
        }
        if cand.discontinuation_reason is not None:
            comp_entry["discontinuation_reason"] = cand.discontinuation_reason
        similar_companies_payload.append(comp_entry)

        fact_desc = _non_empty(comp.one_liner) or _non_empty(comp.summary_ko) or comp.company_name
        verified_facts.append(
            {
                "text": f"{comp.company_name}: {fact_desc} (운영 상태: {comp.operating_status})",
                "source_ref": comp_ref,
            }
        )

    hypotheses = []
    if recommendation_result.matches:
        hypotheses.append(
            "유사 기업과의 비교는 공개 기업 소개 기반이며, 실제 경쟁 우위는 고객 인터뷰와 시제품 검증이 필요합니다."
        )
    limitations = [
        "현재 분석은 기업 데이터셋 기반 유사 기업 탐색 결과만 포함하며 네이버 트렌드·뉴스 및 KIPRIS 특허 조회는 미실행 상태입니다."
    ]
    if scoring_mode == "tfidf_fallback":
        limitations.append("임베딩 API를 사용하지 못해 TF-IDF·태그·4축 중심의 대체 유사도(tfidf_fallback)로 계산했습니다.")
    if recommendation_result.matches and recommendation_result.eligible_count < len(recommendation_result.matches):
        limitations.append("기본 후보 기준(0.35) 이상 기업이 부족해 차순위 유사 후보를 함께 포함했습니다.")

    diff_evidence = (
        {
            "criterion": "differentiation",
            "status": "available",
            "facts": [verified_facts[0]],
            "missing_evidence": [],
        }
        if verified_facts
        else {
            "criterion": "differentiation",
            "status": "insufficient",
            "facts": [],
            "missing_evidence": ["유사 기업 후보가 확인되지 않아 차별화 근거가 부족합니다."],
        }
    )

    tech_evidence = (
        {
            "criterion": "tech_readiness",
            "status": "insufficient",
            "facts": [],
            "missing_evidence": ["MVP 구현 여부 및 기술 검증 지표가 확인되지 않았습니다."],
        }
        if not idea_version.has_mvp
        else {
            "criterion": "tech_readiness",
            "status": "not_assessed",
            "facts": [],
            "missing_evidence": [],
        }
    )

    evaluation_evidence = [
        {
            "criterion": "market",
            "status": "insufficient",
            "facts": [],
            "missing_evidence": ["네이버 트렌드·뉴스 등 실시간 시장 근거가 아직 조회되지 않았습니다."],
        },
        diff_evidence,
        tech_evidence,
        {
            "criterion": "business_model",
            "status": "insufficient" if not _non_empty(idea_version.revenue_model) else "not_assessed",
            "facts": [],
            "missing_evidence": (
                ["수익 모델 및 가격 검증 자료가 필요합니다."]
                if not _non_empty(idea_version.revenue_model)
                else []
            ),
        },
        {
            "criterion": "execution_readiness",
            "status": "not_assessed",
            "facts": [],
            "missing_evidence": [],
        },
        {
            "criterion": "funding_fit",
            "status": "not_assessed",
            "facts": [],
            "missing_evidence": [],
        },
    ]

    return {
        "schema_version": "1.0",
        "idea_id": idea.pk,
        "idea_version_id": idea_version.pk,
        "version_no": idea_version.version_no,
        "generated_at": now_iso,
        "idea": {
            "title": idea.title,
            "problem_statement": idea_version.problem_statement,
            "solution_summary": idea_version.solution_summary,
            "target_customer": idea_version.target_customer,
            "core_technology": _non_empty(idea_version.core_technology),
            "revenue_model": _non_empty(idea_version.revenue_model),
            "preparation_stage": idea_version.preparation_stage,
            "has_funding_need": bool(idea_version.has_funding_need),
            "has_mvp": bool(idea_version.has_mvp),
            "structured_keywords": structured_keywords,
            "search_queries": _normalize_search_queries(idea_version.search_queries),
            "missing_fields": _normalize_missing_fields(idea_version.missing_fields),
        },
        "applicant_context": {
            "startup_stage": startup_stage,
            "business_region": None,
            "founded_on": None,
            "team_size": None,
        },
        "idea_embedding": embedding_payload,
        "processing_status": {
            "idea_structure": idea_structure_status,
            "company_search": company_search_status,
            "company_comparison": company_comparison_status,
        },
        "company_scoring_mode": scoring_mode,
        "company_search_summary": search_summary,
        "similar_companies": similar_companies_payload,
        "trend_snapshot": None,
        "market_news": [],
        "patent_search": {
            "queries": [],
            "total_unique_matches": None,
            "items": [],
        },
        "market_tech_analysis": {
            "verified_facts": verified_facts,
            "analytical_hypotheses": hypotheses,
            "limitations": limitations,
        },
        "evaluation_evidence": evaluation_evidence,
        "external_api_status": {
            "naver_trend": "not_requested",
            "naver_news": "not_requested",
            "kipris": "not_requested",
        },
        "sources": sources,
    }
