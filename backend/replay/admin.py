from django.contrib import admin

from .models import Delivery


@admin.register(Delivery)
class DeliveryAdmin(admin.ModelAdmin):
    list_display = ("id", "created_at")
    ordering = ("-created_at",)
    readonly_fields = ("id", "created_at", "fingerprint", "cameras", "observations", "result")

    def has_add_permission(self, request):
        return False
