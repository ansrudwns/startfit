from django.db.models import BooleanField, Q
from django.db.models.expressions import RawSQL
from rest_framework.exceptions import ValidationError
from rest_framework.generics import ListAPIView, RetrieveAPIView
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny

from .models import StartupCompany
from .serializers import StartupCompanyDetailSerializer, StartupCompanySerializer


class CompanyPagination(PageNumberPagination):
    page_size = 12
    page_size_query_param = "page_size"
    max_page_size = 100


class StartupCompanyList(ListAPIView):
    queryset = StartupCompany.objects.order_by("pk")
    serializer_class = StartupCompanySerializer
    permission_classes = [AllowAny]
    pagination_class = CompanyPagination

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params

        term = params.get("q", "").strip()
        if term:
            queryset = queryset.filter(
                Q(company_name__icontains=term)
                | Q(description__icontains=term)
                | Q(summary_ko__icontains=term)
            )

        for param, field, choices in (
            ("source", "source_name", StartupCompany.Source.values),
            ("status", "operating_status", StartupCompany.OperatingStatus.values),
        ):
            values = [value.strip().upper() for value in params.get(param, "").split(",") if value.strip()]
            if values:
                if set(values).difference(choices):
                    raise ValidationError({param: ["지원하는 값만 입력해 주세요."]})
                queryset = queryset.filter(**{f"{field}__in": values})

        industry = params.get("industry", "").strip()
        if industry:
            queryset = queryset.filter(
                RawSQL(
                    "EXISTS (SELECT 1 FROM json_each(industry_tags) WHERE value = %s COLLATE NOCASE)",
                    (industry,),
                    output_field=BooleanField(),
                )
            )
        return queryset


class StartupCompanyDetail(RetrieveAPIView):
    queryset = StartupCompany.objects.prefetch_related("signals")
    serializer_class = StartupCompanyDetailSerializer
    permission_classes = [AllowAny]
