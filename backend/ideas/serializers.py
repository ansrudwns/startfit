from django.db import transaction
from rest_framework import serializers

from analyses.models import AnalysisReport
from ideas.models import IdeaVersion, StartupIdea


class IdeaVersionSerializer(serializers.ModelSerializer):
    latest_report_id = serializers.SerializerMethodField()

    def get_latest_report_id(self, obj):
        if hasattr(obj, "annotated_latest_report_id"):
            return obj.annotated_latest_report_id
        report = (
            AnalysisReport.objects.filter(
                idea_version=obj,
                status=AnalysisReport.Status.COMPLETED,
            )
            .order_by("-created_at", "-pk")
            .first()
        )
        return report.pk if report else None

    class Meta:
        model = IdeaVersion
        fields = (
            "id",
            "version_no",
            "problem_statement",
            "solution_summary",
            "target_customer",
            "core_technology",
            "revenue_model",
            "preparation_stage",
            "has_funding_need",
            "has_mvp",
            "structured_keywords",
            "search_queries",
            "missing_fields",
            "latest_report_id",
            "created_at",
        )


class IdeaCreateSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=150)
    problem_statement = serializers.CharField()
    solution_summary = serializers.CharField()
    target_customer = serializers.CharField(max_length=200)
    core_technology = serializers.CharField(max_length=200, required=False, allow_blank=True, allow_null=True)
    revenue_model = serializers.CharField(max_length=100, required=False, allow_blank=True, allow_null=True)
    preparation_stage = serializers.ChoiceField(
        choices=IdeaVersion.PreparationStage.choices,
        default=IdeaVersion.PreparationStage.IDEA,
    )
    has_funding_need = serializers.BooleanField(default=True)
    has_mvp = serializers.BooleanField(default=False)

    def _clean_text(self, value):
        cleaned = (value or "").strip()
        if not cleaned:
            raise serializers.ValidationError("필수 입력 항목입니다.")
        return cleaned

    def validate_title(self, value):
        return self._clean_text(value)

    def validate_problem_statement(self, value):
        return self._clean_text(value)

    def validate_solution_summary(self, value):
        return self._clean_text(value)

    def validate_target_customer(self, value):
        return self._clean_text(value)

    def create(self, validated_data):
        user = self.context["request"].user
        with transaction.atomic():
            idea = StartupIdea.objects.create(
                user=user,
                title=validated_data["title"],
                latest_version_no=1,
            )
            IdeaVersion.objects.create(
                idea=idea,
                version_no=1,
                problem_statement=validated_data["problem_statement"],
                solution_summary=validated_data["solution_summary"],
                target_customer=validated_data["target_customer"],
                core_technology=(validated_data.get("core_technology") or "").strip() or None,
                revenue_model=(validated_data.get("revenue_model") or "").strip() or None,
                preparation_stage=validated_data["preparation_stage"],
                has_funding_need=validated_data["has_funding_need"],
                has_mvp=validated_data["has_mvp"],
            )
        return idea


class IdeaListSerializer(serializers.ModelSerializer):
    current_version = serializers.SerializerMethodField()
    latest_report_id = serializers.SerializerMethodField()

    def _get_latest_version(self, obj):
        versions = list(obj.versions.all())
        if not versions:
            return None
        return next((v for v in versions if v.version_no == obj.latest_version_no), versions[0])

    def get_current_version(self, obj):
        version = self._get_latest_version(obj)
        return IdeaVersionSerializer(version).data if version else None

    def get_latest_report_id(self, obj):
        if hasattr(obj, "annotated_latest_report_id"):
            return obj.annotated_latest_report_id
        report = (
            AnalysisReport.objects.filter(
                idea_version__idea=obj,
                status=AnalysisReport.Status.COMPLETED,
            )
            .order_by("-created_at", "-pk")
            .first()
        )
        return report.pk if report else None

    class Meta:
        model = StartupIdea
        fields = (
            "id",
            "title",
            "latest_version_no",
            "current_version",
            "latest_report_id",
            "created_at",
            "updated_at",
        )


class IdeaDetailSerializer(serializers.ModelSerializer):
    versions = IdeaVersionSerializer(many=True, read_only=True)
    latest_report_id = serializers.SerializerMethodField()

    def get_latest_report_id(self, obj):
        if hasattr(obj, "annotated_latest_report_id"):
            return obj.annotated_latest_report_id
        report = (
            AnalysisReport.objects.filter(
                idea_version__idea=obj,
                status=AnalysisReport.Status.COMPLETED,
            )
            .order_by("-created_at", "-pk")
            .first()
        )
        return report.pk if report else None

    class Meta:
        model = StartupIdea
        fields = (
            "id",
            "title",
            "latest_version_no",
            "latest_report_id",
            "versions",
            "created_at",
            "updated_at",
        )


class IdeaUpdateSerializer(serializers.Serializer):
    DISALLOWED_BODY_FIELDS = (
        "problem_statement",
        "solution_summary",
        "target_customer",
        "core_technology",
        "revenue_model",
        "preparation_stage",
        "has_funding_need",
        "has_mvp",
    )
    title = serializers.CharField(max_length=150, required=False)

    def validate(self, attrs):
        raw_input = self.initial_data if isinstance(self.initial_data, dict) else {}
        disallowed = [field for field in self.DISALLOWED_BODY_FIELDS if field in raw_input]
        if disallowed:
            raise serializers.ValidationError(
                {
                    field: [
                        "아이디어 본문 수정은 PATCH가 아닌 새 버전 생성(POST /api/v1/ideas/{id}/versions/)을 이용해 주세요."
                    ]
                    for field in disallowed
                }
            )
        if "title" not in attrs:
            raise serializers.ValidationError({"title": ["수정할 제목을 입력해 주세요."]})
        cleaned_title = attrs["title"].strip()
        if not cleaned_title:
            raise serializers.ValidationError({"title": ["제목을 비워둘 수 없습니다."]})
        attrs["title"] = cleaned_title
        return attrs

    @transaction.atomic
    def update(self, instance, validated_data):
        if instance.title == validated_data["title"]:
            return instance
        instance.title = validated_data["title"]
        instance.save(update_fields=["title", "updated_at"])
        # The shared title feeds both AI-01 and the embedding for every version.
        instance.versions.update(
            structured_keywords={}, search_queries={}, missing_fields=[], embedding_vector=None
        )
        return instance


class IdeaVersionCreateSerializer(serializers.Serializer):
    problem_statement = serializers.CharField()
    solution_summary = serializers.CharField()
    target_customer = serializers.CharField(max_length=200)
    core_technology = serializers.CharField(max_length=200, required=False, allow_blank=True, allow_null=True)
    revenue_model = serializers.CharField(max_length=100, required=False, allow_blank=True, allow_null=True)
    preparation_stage = serializers.ChoiceField(
        choices=IdeaVersion.PreparationStage.choices,
        default=IdeaVersion.PreparationStage.IDEA,
    )
    has_funding_need = serializers.BooleanField(default=True)
    has_mvp = serializers.BooleanField(default=False)

    def create(self, validated_data):
        idea = self.context["idea"]
        with transaction.atomic():
            locked = StartupIdea.objects.select_for_update().get(pk=idea.pk)
            next_no = locked.latest_version_no + 1
            version = IdeaVersion.objects.create(
                idea=locked,
                version_no=next_no,
                problem_statement=validated_data["problem_statement"].strip(),
                solution_summary=validated_data["solution_summary"].strip(),
                target_customer=validated_data["target_customer"].strip(),
                core_technology=(validated_data.get("core_technology") or "").strip() or None,
                revenue_model=(validated_data.get("revenue_model") or "").strip() or None,
                preparation_stage=validated_data["preparation_stage"],
                has_funding_need=validated_data["has_funding_need"],
                has_mvp=validated_data["has_mvp"],
            )
            locked.latest_version_no = next_no
            locked.save(update_fields=["latest_version_no", "updated_at"])
        return version
