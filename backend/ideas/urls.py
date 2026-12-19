from django.urls import path

from .views import (
    DraftQuestionView,
    IdeaDetailView,
    IdeaListCreateView,
    IdeaVersionCompareView,
    IdeaVersionCreateView,
)

app_name = "ideas"

urlpatterns = [
    path("", IdeaListCreateView.as_view(), name="idea-list-create"),
    path("draft-questions/", DraftQuestionView.as_view(), name="draft-questions"),
    path("<int:idea_id>/", IdeaDetailView.as_view(), name="idea-detail"),
    path("<int:idea_id>/versions/", IdeaVersionCreateView.as_view(), name="idea-version-create"),
    path("<int:idea_id>/compare/", IdeaVersionCompareView.as_view(), name="idea-compare"),
]
