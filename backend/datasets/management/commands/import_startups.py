from collections import defaultdict
from pathlib import Path
from zipfile import BadZipFile

from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from datasets.embeddings import COMPANY_AXIS_FIELDS, read_startup_bundle, store_embedding_artifact
from datasets.models import StartupCompany


class Command(BaseCommand):
    help = "Import a StartFit startup fixture and its matching NumPy embeddings from a ZIP file."

    def add_arguments(self, parser):
        parser.add_argument("bundle", type=Path, help="Path to the startup and embedding bundle")

    def handle(self, *args, **options):
        try:
            companies, artifact, data = read_startup_bundle(options["bundle"])
            store_embedding_artifact(artifact, data)
        except (BadZipFile, KeyError, OSError, TypeError, ValidationError, ValueError) as exc:
            raise CommandError(str(exc)) from exc

        groups = defaultdict(list)
        for company in companies:
            provided_axes = tuple(field for field in COMPANY_AXIS_FIELDS if getattr(company, field))
            groups[provided_axes].append(company)

        with transaction.atomic():
            for provided_axes, group in groups.items():
                StartupCompany.objects.bulk_create(
                    group,
                    batch_size=200,
                    update_conflicts=True,
                    unique_fields=["source_name", "external_id"],
                    update_fields=[
                        "company_name",
                        "one_liner",
                        "description",
                        "homepage_url",
                        "source_url",
                        "embedding_index",
                        "embedding_artifact",
                        *provided_axes,
                    ],
                )

        self.stdout.write(self.style.SUCCESS(f"Imported {len(companies)} startups ({artifact[:12]})."))
