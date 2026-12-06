from django.contrib import admin
from django.urls import path

from .views import delivery_detail, reconstruct

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/reconstruct/", reconstruct, name="reconstruct"),
    path("api/deliveries/", reconstruct, {"save": True}, name="save-delivery"),
    path("api/deliveries/<uuid:pk>/", delivery_detail, name="delivery-detail"),
]
