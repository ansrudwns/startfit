import json
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import jsonschema
import numpy as np
from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from analyses.models import AnalysisReport, SimilarCompanyMatch
from analyses.services.handoff import build_track_a_handoff
from analyses.services.recommender import recommend_similar_companies
from datasets.embeddings import _EMBEDDING_MATRIX_CACHE, store_embedding_artifact
from datasets.models import CompanySignal, StartupCompany
from ideas.models import IdeaVersion, StartupIdea

User = get_user_model()
SCHEMA_PATH = Path(__file__).resolve().parents[2] / "docs" / "source" / "track-a-handoff.schema.json"


def _collect_source_refs(obj):
    refs = set()
    if isinstance(obj, dict):
        for key, value in obj.items():
            if key == "sources":
                continue
            if key == "source_ref" and isinstance(value, str):
                refs.add(value)
            elif key == "source_refs" and isinstance(value, list):
                refs.update(item for item in value if isinstance(item, str))
            else:
                refs.update(_collect_source_refs(value))
    elif isinstance(obj, list):
        for item in obj:
            refs.update(_collect_source_refs(item))
    return refs


def _unit_vector(dim_weights):
    vec = np.zeros(512, dtype=np.float32)
    for idx, val in dim_weights.items():
        vec[idx] = val
    norm = np.linalg.norm(vec)
    if norm > 0:
        vec = vec / norm
    return vec


class TrackARecommendationTests(TestCase):
    def setUp(self):
        _EMBEDDING_MATRIX_CACHE.clear()
        self.temp_dir = TemporaryDirectory()
        self.addCleanup(self.temp_dir.cleanup)
        self.embeddings_dir = Path(self.temp_dir.name) / "embeddings"
        override = override_settings(EMBEDDINGS_DIR=self.embeddings_dir)
        override.enable()
        self.addCleanup(override.disable)

        self.owner = User.objects.create_user(username="founder1", password="Password!123")
        self.other = User.objects.create_user(username="founder2", password="Password!123")

        self.idea = StartupIdea.objects.create(
            user=self.owner,
            title="중소 이커머스 셀러용 AI 리뷰·CS 자동 분석 SaaS",
            latest_version_no=1,
        )
        self.version = IdeaVersion.objects.create(
            idea=self.idea,
            version_no=1,
            problem_statement="쇼핑몰 운영자가 여러 채널의 리뷰와 반복 고객문의를 수작업으로 처리한다.",
            solution_summary="LLM 기반 리뷰 감성분석과 고객문의 자동응답 초안을 제공하는 B2B SaaS",
            target_customer="국내 중소 이커머스 셀러",
            core_technology="LLM 기반 고객문의 분류 및 리뷰 감성분석",
            revenue_model="월간 구독",
            preparation_stage=IdeaVersion.PreparationStage.IDEA,
            has_funding_need=True,
            has_mvp=False,
            structured_keywords={
                "core_keywords": ["리뷰 분석", "고객문의 자동화", "이커머스"],
                "industry_tags": ["AI/ML", "SaaS/Cloud", "Commerce/Platform"],
                "target_customer_type": "B2B",
                "revenue_model": "SUBSCRIPTION",
            },
            search_queries={
                "patent_queries": ["리뷰 감성분석", "고객문의 자동응답"],
                "trend_queries": ["AI CS 자동화", "이커머스 SaaS"],
            },
            missing_fields=[
                {"field": "core_technology", "question": "응답 정확도 검증 기준이 무엇인가요?"}
            ],
        )

        # Create 7 companies across YC/KDB & ACTIVE/INACTIVE/CLOSED/ACQUIRED
        specs = [
            ("YC_OSS", "101", "Yuma AI", "ACTIVE", ["AI", "E-commerce", "SaaS"], "Customer support automation for ecommerce merchants", "ecommerce merchants", "support tickets", "LLM support automation", "subscription", {0: 1.0, 1: 0.4}),
            ("YC_OSS", "102", "Zendesk Lite", "ACTIVE", ["SaaS", "B2B"], "AI customer service ticketing and review analytics platform", "online stores", None, "NLP ticket classifier", None, {0: 0.9, 1: 0.35}),
            ("KDB_NEXTROUND", "103", "리뷰메이트", "UNKNOWN", [], "이커머스 쇼핑몰 셀러를 위한 AI 리뷰 분석 및 고객문의 자동응답 솔루션", "중소 쇼핑몰 셀러", "리뷰 수작업 집계", "리뷰 감성분석 LLM", "월간 구독", {0: 0.85, 1: 0.3}),
            ("YC_OSS", "104", "OldCart CS", "INACTIVE", ["E-commerce", "SaaS"], "Automated customer support chatbot for online sellers", "ecommerce sellers", "repetitive support", "chatbot nlp", None, {0: 0.72, 1: 0.25}),
            ("YC_OSS", "105", "AcqShop AI", "ACQUIRED", ["AI", "Commerce/Platform"], "AI shopping review analytics for retail sellers", "retail sellers", None, "sentiment analysis", None, {0: 0.78, 1: 0.2}),
            ("YC_OSS", "106", "ReplyFlow", "ACTIVE", ["AI", "SaaS"], "AI email reply assistant for ecommerce support", "ecommerce teams", None, "LLM reply engine", None, {0: 0.82, 1: 0.28}),
            ("KDB_NEXTROUND", "107", "메디케어바이오", "UNKNOWN", [], "병원 환자용 원격 진료 예약 및 건강검진 관리 플랫폼", "병원 환자", "진료 대기", "예약 엔진", "수수료", {2: 1.0}),
        ]

        vectors = np.stack([_unit_vector(s[10]) for s in specs]).astype(np.float16)
        source_ids = np.array(
            [f"{'YC' if s[0] == 'YC_OSS' else 'KDB'}:{s[1]}" for s in specs]
        )
        buf = BytesIO()
        np.savez_compressed(buf, embeddings=vectors, source_ids=source_ids)
        artifact_bytes = buf.getvalue()
        from hashlib import sha256

        artifact_hash = sha256(artifact_bytes).hexdigest()
        store_embedding_artifact(artifact_hash, artifact_bytes)

        self.companies = []
        for idx, spec in enumerate(specs):
            src_name, ext_id, name, status_val, tags, desc, sc, sp, st, sb, _ = spec
            comp = StartupCompany.objects.create(
                source_name=src_name,
                external_id=ext_id,
                company_name=name,
                one_liner=desc[:120],
                description=desc,
                operating_status=status_val,
                industry_tags=tags,
                structured_customer=sc,
                structured_problem=sp,
                structured_tech=st,
                structured_bm=sb,
                embedding_index=idx,
                embedding_artifact=artifact_hash,
                source_url="https://example.com/startup/" + ext_id,
            )
            self.companies.append(comp)

        CompanySignal.objects.create(
            company=self.companies[3],  # OldCart CS (INACTIVE)
            signal_type=CompanySignal.Kind.NAVER_NEWS,
            title="OldCart CS 서비스 종료 안내",
            summary="유료 전환 부진으로 서비스 운영을 종료했다고 밝혔다.",
            source_name="NAVER_NEWS",
            source_url="https://example.com/news/oldcart-closed",
        )

        self.idea_vec = _unit_vector({0: 1.0, 1: 0.4}).tolist()
        self.schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
        self.validator = jsonschema.Draft202012Validator(
            self.schema, format_checker=jsonschema.FormatChecker()
        )

    def test_hybrid_scoring_balanced_top5_and_schema_validation(self):
        result = recommend_similar_companies(
            self.version,
            idea_embedding=self.idea_vec,
            candidate_threshold=0.35,
        )
        self.assertEqual(result.scoring_mode, "hybrid")
        self.assertEqual(result.scored_count, 7)
        self.assertEqual(len(result.matches), 5)
        self.assertEqual([m.rank_order for m in result.matches], [1, 2, 3, 4, 5])

        names = {m.company.company_name for m in result.matches}
        self.assertIn("리뷰메이트", names)  # domestic KDB included
        self.assertIn("OldCart CS", names)  # discontinued case included
        self.assertNotIn("메디케어바이오", names)

        # Verify axis_scores preserves null when company lacks BM/problem
        zendesk = next(m for m in result.matches if m.company.company_name == "Zendesk Lite")
        self.assertIsNone(zendesk.axis_scores["problem"])
        self.assertIsNone(zendesk.axis_scores["business_model"])
        self.assertIsNotNone(zendesk.axis_scores["technology"])
        self.assertIsNotNone(zendesk.score_breakdown["embedding"])

        # Verify discontinued company carries documented signal ref
        oldcart = next(m for m in result.matches if m.company.company_name == "OldCart CS")
        self.assertEqual(oldcart.discontinuation_reason["status"], "documented")

        handoff = build_track_a_handoff(self.version, result, idea_embedding=self.idea_vec)
        errors = sorted(self.validator.iter_errors(handoff), key=lambda e: list(e.path))
        self.assertEqual(errors, [], f"Schema errors: {[e.message for e in errors]}")
        refs = _collect_source_refs(handoff)
        self.assertTrue(refs.issubset(set(handoff["sources"].keys())))

    def test_tfidf_fallback_bilingual_matching_and_schema_validation(self):
        result = recommend_similar_companies(
            self.version,
            idea_embedding=None,
            candidate_threshold=0.35,
        )
        self.assertEqual(result.scoring_mode, "tfidf_fallback")
        self.assertTrue(len(result.matches) >= 3)
        self.assertIsNone(result.matches[0].score_breakdown["embedding"])
        top_names = [m.company.company_name for m in result.matches]
        self.assertIn("리뷰메이트", top_names)
        self.assertNotIn("메디케어바이오", top_names)

        handoff = build_track_a_handoff(self.version, result, idea_embedding=None)
        errors = sorted(self.validator.iter_errors(handoff), key=lambda e: list(e.path))
        self.assertEqual(errors, [], f"Fallback schema errors: {[e.message for e in errors]}")
        refs = _collect_source_refs(handoff)
        self.assertTrue(refs.issubset(set(handoff["sources"].keys())))

    def test_analyze_and_report_api_endpoints_caching_and_permissions(self):
        client = APIClient()

        # Unauthenticated -> 401
        res_unauth = client.post(f"/api/v1/ideas/{self.idea.pk}/analyze/", {}, format="json")
        self.assertEqual(res_unauth.status_code, 401)

        # Other user -> 403 on analyze & reports list
        client.force_authenticate(user=self.other)
        self.assertEqual(
            client.post(f"/api/v1/ideas/{self.idea.pk}/analyze/", {}, format="json").status_code,
            403,
        )
        self.assertEqual(client.get(f"/api/v1/ideas/{self.idea.pk}/reports/").status_code, 403)

        # Owner analyze (mock GMS embedding to deterministic vector)
        client.force_authenticate(user=self.owner)
        with patch(
            "analyses.services.orchestrator.get_text_embedding",
            return_value=self.idea_vec,
        ) as mock_embed:
            res_create = client.post(
                f"/api/v1/ideas/{self.idea.pk}/analyze/",
                {"version_no": 1, "force_refresh": False},
                format="json",
            )
            self.assertEqual(res_create.status_code, 201)
            body = res_create.json()
            self.assertFalse(body["cached"])
            self.assertFalse(body["is_fallback"])
            self.assertEqual(body["company_scoring_mode"], "hybrid")
            self.assertEqual(body["similar_company_count"], 5)
            report_id = body["report_id"]
            self.assertEqual(mock_embed.call_count, 1)

            # Second call with force_refresh=false -> 200 cached=true, no new embedding call
            res_cached = client.post(
                f"/api/v1/ideas/{self.idea.pk}/analyze/",
                {"version_no": 1, "force_refresh": False},
                format="json",
            )
            self.assertEqual(res_cached.status_code, 200)
            self.assertTrue(res_cached.json()["cached"])
            self.assertEqual(res_cached.json()["report_id"], report_id)
            self.assertEqual(mock_embed.call_count, 1)

            # force_refresh=true -> 201 new report
            res_refresh = client.post(
                f"/api/v1/ideas/{self.idea.pk}/analyze/",
                {"force_refresh": True},
                format="json",
            )
            self.assertEqual(res_refresh.status_code, 201)
            self.assertFalse(res_refresh.json()["cached"])
            self.assertNotEqual(res_refresh.json()["report_id"], report_id)

        # Owner retrieval endpoints
        res_list = client.get(f"/api/v1/ideas/{self.idea.pk}/reports/")
        self.assertEqual(res_list.status_code, 200)
        self.assertEqual(len(res_list.json()), 2)

        res_detail = client.get(f"/api/v1/reports/{report_id}/")
        self.assertEqual(res_detail.status_code, 200)
        detail_json = res_detail.json()
        self.assertEqual(len(detail_json["similar_companies"]), 5)
        self.assertEqual(
            sorted(self.validator.iter_errors(detail_json["track_a_handoff"])), []
        )

        res_companies = client.get(f"/api/v1/reports/{report_id}/companies/")
        self.assertEqual(res_companies.status_code, 200)
        ranks = [item["rank_order"] for item in res_companies.json()]
        self.assertEqual(ranks, [1, 2, 3, 4, 5])

        # Other user -> 403 on report detail & companies
        client.force_authenticate(user=self.other)
        self.assertEqual(client.get(f"/api/v1/reports/{report_id}/").status_code, 403)
        self.assertEqual(client.get(f"/api/v1/reports/{report_id}/companies/").status_code, 403)

        # Nonexistent idea / version / report -> 404
        client.force_authenticate(user=self.owner)
        self.assertEqual(client.post("/api/v1/ideas/999999/analyze/", {}, format="json").status_code, 404)
        self.assertEqual(
            client.post(f"/api/v1/ideas/{self.idea.pk}/analyze/", {"version_no": 99}, format="json").status_code,
            404,
        )
        self.assertEqual(client.get("/api/v1/reports/999999/").status_code, 404)
        self.assertEqual(AnalysisReport.objects.count(), 2)
        self.assertEqual(SimilarCompanyMatch.objects.filter(report_id=report_id).count(), 5)
