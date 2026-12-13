import json
from io import BytesIO, StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

import numpy as np
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase, override_settings

from .embeddings import load_company_embedding
from .models import CompanySignal, StartupCompany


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
