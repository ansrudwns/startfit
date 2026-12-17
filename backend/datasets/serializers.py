from rest_framework import serializers

from .models import CompanySignal, PatentRecord, StartupCompany


class CompanySignalSerializer(serializers.ModelSerializer):
    class Meta:
        model = CompanySignal
        fields = (
            "id",
            "signal_type",
            "title",
            "summary",
            "source_name",
            "source_url",
            "published_at",
            "collected_at",
        )


class StartupCompanySerializer(serializers.ModelSerializer):
    summary_ko = serializers.SerializerMethodField()

    def get_summary_ko(self, company):
        if company.summary_ko is not None:
            return company.summary_ko
        if company.source_name == StartupCompany.Source.KDB_NEXTROUND:
            return company.one_liner
        return None
    class Meta:
        model = StartupCompany
        fields = (
            "id",
            "company_name",
            "summary_ko",
            "structured_customer",
            "structured_tech",
            "operating_status",
            "industry_tags",
            "country",
            "source_name",
            "collected_at",
        )


class StartupCompanyDetailSerializer(StartupCompanySerializer):
    signals = CompanySignalSerializer(many=True, read_only=True)

    class Meta(StartupCompanySerializer.Meta):
        fields = StartupCompanySerializer.Meta.fields + (
            "description",
            "homepage_url",
            "source_url",
            "structured_problem",
            "structured_bm",
            "signals",
        )


class PatentRecordSerializer(serializers.ModelSerializer):
    class Meta:
        model = PatentRecord
        fields = (
            "id",
            "application_no",
            "title",
            "abstract",
            "ipc_code",
            "applicant_name",
            "application_date",
            "legal_status",
            "detail_url",
            "updated_at",
        )
