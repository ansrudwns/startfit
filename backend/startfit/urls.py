from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/v1/", include("analyses.urls")),
    path("api/v1/datasets/", include("datasets.urls")),
]
