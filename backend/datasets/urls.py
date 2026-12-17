from django.urls import path

from .views import StartupCompanyDetail, StartupCompanyList

app_name = "datasets"

urlpatterns = [
    path("startups/", StartupCompanyList.as_view(), name="startup-list"),
    path("startups/<int:pk>/", StartupCompanyDetail.as_view(), name="startup-detail"),
]
