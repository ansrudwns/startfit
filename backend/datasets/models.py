from django.core.validators import URLValidator
from django.db import models
from django.utils import timezone

public_url = URLValidator(schemes=["http", "https"])


class StartupCompany(models.Model):
    class Source(models.TextChoices):
        KDB_NEXTROUND = "KDB_NEXTROUND"
        YC_OSS = "YC_OSS"
        KSTARTUP_CERT = "KSTARTUP_CERT"
        VENTURE_API = "VENTURE_API"
        FSC_CORP = "FSC_CORP"

    class OperatingStatus(models.TextChoices):
        ACTIVE = "ACTIVE"
        INACTIVE = "INACTIVE"
        CLOSED = "CLOSED"
        ACQUIRED = "ACQUIRED"
        PUBLIC = "PUBLIC"
        PAUSED = "PAUSED"
        UNKNOWN = "UNKNOWN"

    source_name = models.CharField(max_length=30, choices=Source.choices, db_index=True)
    external_id = models.CharField(max_length=100)
    company_name = models.CharField(max_length=200, db_index=True)
    one_liner = models.CharField(max_length=300, blank=True, null=True)
    summary_ko = models.TextField(blank=True, null=True)
    description = models.TextField()
    homepage_url = models.URLField(max_length=500, blank=True, null=True, validators=[public_url])
    country = models.CharField(max_length=10, blank=True)
    operating_status = models.CharField(
        max_length=20, choices=OperatingStatus.choices, default=OperatingStatus.UNKNOWN, db_index=True
    )
    industry_tags = models.JSONField(default=list, blank=True)
    structured_customer = models.CharField(max_length=200, blank=True, null=True)
    structured_problem = models.TextField(blank=True, null=True)
    structured_tech = models.CharField(max_length=200, blank=True, null=True)
    structured_bm = models.CharField(max_length=100, blank=True, null=True)
    embedding_index = models.PositiveIntegerField(blank=True, null=True, db_index=True)
    embedding_artifact = models.CharField(max_length=64, blank=True)
    source_url = models.URLField(max_length=500, validators=[public_url])
    collected_at = models.DateTimeField(default=timezone.now)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["source_name", "external_id"], name="unique_company_source_id"
            ),
        ]


class CompanySignal(models.Model):
    class Kind(models.TextChoices):
        NAVER_NEWS = "NAVER_NEWS"
        NAVER_TREND = "NAVER_TREND"
        DART_FINANCE = "DART_FINANCE"
        NTS_STATUS = "NTS_STATUS"
        VENTURE_CERT = "VENTURE_CERT"

    company = models.ForeignKey(StartupCompany, on_delete=models.CASCADE, related_name="signals")
    signal_type = models.CharField(max_length=30, choices=Kind.choices, db_index=True)
    title = models.CharField(max_length=300)
    summary = models.TextField()
    raw_payload = models.JSONField(default=dict, blank=True)
    source_name = models.CharField(max_length=50)
    source_url = models.URLField(max_length=500, blank=True, null=True, validators=[public_url])
    published_at = models.DateField(blank=True, null=True)
    collected_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-collected_at", "-pk"]
