import json
from io import BytesIO, StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from zipfile import ZipFile

import numpy as np
import requests
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from .embeddings import load_company_embedding
from .models import CompanySignal, PatentRecord, PatentSearchCache, StartupCompany
from .services.kipris_client import search_patents
from .services.naver_hub_client import fetch_naver_trend


class CompanyImportTests(TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.embeddings = self.root / "embeddings"
        settings = override_settings(EMBEDDINGS_DIR=self.embeddings)
        settings.enable()
        self.addCleanup(settings.disable)

    def _build_fixture_payload(self, description="회사 소개", embedding_source_id="KDB:example", **extra):
        vectors = np.ones((1, 512), dtype=np.float16)
        artifact = BytesIO()
        np.savez_compressed(artifact, embeddings=vectors, source_ids=np.array([embedding_source_id]))
        fixture = json.dumps(
            [
                {
                    "source_id": "KDB:example",
                    "source_name": "KDB_NEXTROUND",
                    "company_name": "예시기업",
                    "description": description,
                    "embedding_index": 0,
                    **extra,
                }
            ]
        )
        return fixture, artifact.getvalue()

    def make_bundle(self, name, description="회사 소개", embedding_source_id="KDB:example", **extra):
        bundle_path = self.root / name
        fixture, artifact_bytes = self._build_fixture_payload(
            description=description, embedding_source_id=embedding_source_id, **extra
        )
        with ZipFile(bundle_path, "w") as bundle:
            bundle.writestr("snapshot/startups.json", fixture)
            bundle.writestr("snapshot/company_embeddings.npz", artifact_bytes)
        return bundle_path

    def make_directory_bundle(self, name, description="회사 소개", embedding_source_id="KDB:example", **extra):
        bundle_dir = self.root / name
        bundle_dir.mkdir(parents=True, exist_ok=True)
        fixture, artifact_bytes = self._build_fixture_payload(
            description=description, embedding_source_id=embedding_source_id, **extra
        )
        (bundle_dir / "startups.json").write_text(fixture, encoding="utf-8")
        (bundle_dir / "company_embeddings.npz").write_bytes(artifact_bytes)
        return bundle_dir

    def test_reimport_preserves_record_id_and_embedding_mapping(self):
        bundle = self.make_bundle("first.zip")
        call_command("import_startups", str(bundle), stdout=StringIO())
        first = StartupCompany.objects.get()
        call_command("import_startups", str(bundle), stdout=StringIO())
        company = StartupCompany.objects.get()
        self.assertEqual(company.pk, first.pk)
        self.assertTrue(np.array_equal(load_company_embedding(company), np.ones(512, dtype=np.float16)))
        self.assertEqual(len(list(self.embeddings.glob("*.npz"))), 1)

    def test_reads_axes_and_preserves_them_when_an_older_bundle_is_reimported(self):
        legacy = self.make_bundle("legacy.zip")
        enriched = self.make_bundle(
            "enriched.zip",
            description="기업용 음성 인식 솔루션을 월 구독으로 제공",
            structured_customer="기업",
            structured_tech="음성 인식 솔루션",
            structured_bm="월 구독",
        )
        for bundle in (legacy, enriched, legacy):
            call_command("import_startups", str(bundle), stdout=StringIO())
        company = StartupCompany.objects.get()
        self.assertEqual(company.structured_customer, "기업")
        self.assertEqual(company.structured_tech, "음성 인식 솔루션")
        self.assertEqual(company.structured_bm, "월 구독")
        self.assertIsNone(company.structured_problem)

    def test_invalid_row_mapping_does_not_change_existing_import(self):
        call_command("import_startups", str(self.make_bundle("valid.zip")), stdout=StringIO())
        original = StartupCompany.objects.get()
        wrong = self.make_bundle("wrong.zip", description="잘못 연결된 소개", embedding_source_id="KDB:other")
        with self.assertRaisesMessage(CommandError, "Embedding index does not match source ID"):
            call_command("import_startups", str(wrong), stdout=StringIO())
        company = StartupCompany.objects.get()
        self.assertEqual((company.pk, company.description), (original.pk, original.description))

    def test_imports_from_default_directory_bundle_without_arguments(self):
        bundle_dir = self.make_directory_bundle("default_startups", description="폴더 기본 경로 적재")
        with override_settings(STARTUP_BUNDLE_PATH=bundle_dir):
            call_command("import_startups", stdout=StringIO())
        company = StartupCompany.objects.get()
        self.assertEqual(company.description, "폴더 기본 경로 적재")
        self.assertEqual(company.embedding_index, 0)
        self.assertTrue(np.array_equal(load_company_embedding(company), np.ones(512, dtype=np.float16)))

    def test_directory_bundle_requires_embeddings_next_to_startups_json(self):
        bundle_dir = self.make_directory_bundle("missing_npz")
        (bundle_dir / "company_embeddings.npz").unlink()
        with self.assertRaisesMessage(
            CommandError, "company_embeddings.npz must be next to startups.json in the directory."
        ):
            call_command("import_startups", str(bundle_dir), stdout=StringIO())


class StartupCompanyReadTests(TestCase):
    def test_industry_filter_matches_the_complete_tag(self):
        ai = StartupCompany.objects.create(
            company_name="AI 사례",
            description="원본 설명",
            source_name=StartupCompany.Source.KDB_NEXTROUND,
            external_id="1",
            industry_tags=["AI"],
            source_url="https://www.data.go.kr/data/15151738/fileData.do",
        )
        StartupCompany.objects.create(
            company_name="소매 사례",
            description="원본 설명",
            source_name=StartupCompany.Source.YC_OSS,
            external_id="2",
            industry_tags=["Retail"],
            source_url="https://yc-oss.github.io/api/companies/all.json",
        )
        response = self.client.get("/api/v1/datasets/startups/", {"industry": "ai"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["id"] for item in response.json()["results"]], [ai.pk])
        CompanySignal.objects.create(
            company=ai,
            signal_type=CompanySignal.Kind.NAVER_NEWS,
            title="공개 근거",
            summary="공개 자료 요약",
            source_name="네이버 뉴스",
            raw_payload={"private_field": "not serialized"},
        )
        detail = self.client.get(f"/api/v1/datasets/startups/{ai.pk}/")
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(detail.json()["signals"][0]["title"], "공개 근거")
        self.assertNotIn("raw_payload", detail.json()["signals"][0])


class _FakeHttpResponse:
    def __init__(self, text, status_code=200):
        self.text = text
        self.status_code = status_code

    def raise_for_status(self):
        if self.status_code >= 400:
            raise requests.HTTPError(f"HTTP {self.status_code}")


class PatentSearchTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.user = User.objects.create_user(username="patent_user", password="Password!123")
        self.client = APIClient()

    def test_patent_search_requires_auth_and_nonempty_query(self):
        self.assertEqual(self.client.get("/api/v1/datasets/patents/search/", {"q": "리뷰"}).status_code, 401)
        self.client.force_authenticate(user=self.user)
        self.assertEqual(self.client.get("/api/v1/datasets/patents/search/", {"q": "   "}).status_code, 400)

    def test_kipris_xml_parse_and_14day_cache_hit(self):
        xml_ok = """<?xml version="1.0" encoding="UTF-8"?>
        <response>
          <header><successYN>Y</successYN><resultCode>00</resultCode><resultMsg>NORMAL SERVICE</resultMsg></header>
          <body>
            <count><totalCount>1</totalCount></count>
            <items>
              <item>
                <applicationNumber>1020230041234</applicationNumber>
                <inventionTitle>자연어처리 기반 상품 리뷰 감성분석 시스템</inventionTitle>
                <astrtCont>쇼핑몰 리뷰를 감성 분석하여 응답을 생성하는 장치</astrtCont>
                <ipcNumber>G06Q 30/02</ipcNumber>
                <applicantName>(주)커머스랩</applicantName>
                <applicationDate>20230329</applicationDate>
                <registerStatus>공개</registerStatus>
              </item>
            </items>
          </body>
        </response>"""
        self.client.force_authenticate(user=self.user)
        with patch.dict("os.environ", {"KIPRIS_API_KEY": "test-kipris-key"}), patch(
            "datasets.services.kipris_client.requests.get",
            return_value=_FakeHttpResponse(xml_ok),
        ) as mock_get:
            res1 = self.client.get("/api/v1/datasets/patents/search/", {"q": "리뷰 감성분석", "limit": 5})
            self.assertEqual(res1.status_code, 200)
            body1 = res1.json()
            self.assertFalse(body1["cache_hit"])
            self.assertEqual(body1["status"], "ok")
            self.assertEqual(body1["match_count"], 1)
            self.assertEqual(body1["results"][0]["application_no"], "1020230041234")
            self.assertEqual(mock_get.call_count, 1)

            # Second call within 14 days uses cache without external HTTP call
            res2 = self.client.get("/api/v1/datasets/patents/search/", {"q": "리뷰 감성분석", "limit": 5})
            self.assertEqual(res2.status_code, 200)
            body2 = res2.json()
            self.assertTrue(body2["cache_hit"])
            self.assertEqual(body2["status"], "cache_hit")
            self.assertEqual(body2["results"][0]["application_no"], "1020230041234")
            self.assertEqual(mock_get.call_count, 1)
            self.assertEqual(PatentRecord.objects.count(), 1)
            self.assertEqual(PatentSearchCache.objects.count(), 1)

    def test_kipris_zero_results_vs_timeout(self):
        xml_empty = """<?xml version="1.0" encoding="UTF-8"?>
        <response>
          <header><successYN>Y</successYN><resultCode>00</resultCode><resultMsg>NORMAL SERVICE</resultMsg></header>
          <body><count><totalCount>0</totalCount></count><items/></body>
        </response>"""
        with patch.dict("os.environ", {"KIPRIS_API_KEY": "test-kipris-key"}):
            with patch(
                "datasets.services.kipris_client.requests.get",
                return_value=_FakeHttpResponse(xml_empty),
            ):
                zero_res = search_patents("희귀키워드없음")
                self.assertEqual(zero_res["status"], "ok")
                self.assertEqual(zero_res["match_count"], 0)
                self.assertEqual(zero_res["patents"], [])

            with patch(
                "datasets.services.kipris_client.requests.get",
                side_effect=requests.Timeout("timed out"),
            ):
                timeout_res = search_patents("타임아웃키워드")
                self.assertEqual(timeout_res["status"], "timeout")
                self.assertIsNone(timeout_res["match_count"])
                self.assertEqual(timeout_res["patents"], [])

    def test_naver_trend_relaxes_multiword_phrase_when_empty(self):
        class _JsonResp:
            def __init__(self, payload):
                self._payload = payload

            def raise_for_status(self):
                return None

            def json(self):
                return self._payload

        responses = [
            _JsonResp({"results": [{"data": []}]}),
            _JsonResp({"results": [{"data": [{"period": "2026-10-01", "ratio": 80.5}, {"period": "2026-11-01", "ratio": 100}]}]}),
        ]
        with patch.dict("os.environ", {"NAVER_CLIENT_ID": "id", "NAVER_CLIENT_SECRET": "sec"}), patch(
            "datasets.services.naver_hub_client.requests.post",
            side_effect=responses,
        ) as mock_post:
            res = fetch_naver_trend(["이커머스 트렌드", "AI 고객 서비스"])
        self.assertEqual(res["status"], "ok")
        self.assertEqual(mock_post.call_count, 2)
        self.assertEqual(len(res["trend_snapshot"]["series"]), 2)
        self.assertEqual(res["trend_snapshot"]["keywords"], ["이커머스", "AI", "고객", "서비스"])
