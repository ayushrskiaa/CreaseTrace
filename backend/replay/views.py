import hashlib
import json

import numpy as np
from django.shortcuts import get_object_or_404

from .models import Delivery
from rest_framework import serializers, status
from rest_framework.decorators import api_view
from rest_framework.response import Response


class ObservationSerializer(serializers.Serializer):
    time = serializers.FloatField(min_value=0)
    a = serializers.ListField(child=serializers.FloatField(min_value=0, max_value=32768), min_length=2, max_length=2)
    b = serializers.ListField(child=serializers.FloatField(min_value=0, max_value=32768), min_length=2, max_length=2)


class ReconstructionSerializer(serializers.Serializer):
    cameras = serializers.ListField(
        child=serializers.ListField(
            child=serializers.ListField(
                child=serializers.FloatField(min_value=-1e12, max_value=1e12), min_length=4, max_length=4
            ),
            min_length=3,
            max_length=3,
        ),
        min_length=2,
        max_length=2,
    )
    observations = ObservationSerializer(many=True, min_length=2, max_length=500)
    bounce_time = serializers.FloatField(min_value=0, required=False, allow_null=True)

    def validate(self, data):
        cameras = np.asarray(data["cameras"])
        observations = data["observations"]
        time_values = [sample["time"] for sample in observations]
        coordinates = [sample[view] for sample in observations for view in ("a", "b")]
        bounce_time = data.get("bounce_time")
        if not all(np.isfinite(values).all() for values in (cameras, time_values, coordinates)):
            raise serializers.ValidationError("Camera values, timestamps, and points must be finite.")
        if bounce_time is not None and bounce_time not in time_values:
            raise serializers.ValidationError("The bounce must match a marked pair.")
        if len(set(time_values)) != len(time_values):
            raise serializers.ValidationError("Use one observation pair per timestamp.")
        camera_scales = np.linalg.norm(cameras[:, 2, :3], axis=1)
        if (
            not np.isfinite(camera_scales).all()
            or np.any(camera_scales == 0)
            or any(np.linalg.matrix_rank(camera[:, :3]) < 3 for camera in cameras)
        ):
            raise serializers.ValidationError("Both camera projection matrices must be valid.")
        cameras = cameras / camera_scales[:, None, None]
        centers = [np.linalg.solve(camera[:, :3], -camera[:, 3]) for camera in cameras]
        if np.linalg.norm(centers[0] - centers[1]) < 1e-8:
            raise serializers.ValidationError("Use two camera matrices from distinct positions.")
        data["cameras"] = cameras
        return data


def triangulate(cameras, observation):
    rows = []
    for camera, view in zip(cameras, ("a", "b")):
        x, y = observation[view]
        rows.extend((x * camera[2] - camera[0], y * camera[2] - camera[1]))
    _, _, right = np.linalg.svd(np.asarray(rows))
    homogeneous = right[-1]
    if abs(homogeneous[3]) < 1e-10:
        raise ValueError("A marked pair does not produce a finite 3D point.")
    homogeneous = homogeneous / homogeneous[3]
    errors = []
    for camera, view in zip(cameras, ("a", "b")):
        pixel = camera @ homogeneous
        if pixel[2] <= 1e-8:
            raise ValueError("A point is behind a camera. Check calibration and matching frames.")
        errors.append(float(np.linalg.norm(pixel[:2] / pixel[2] - observation[view])))
    return {
        "time": observation["time"],
        "position": homogeneous[:3].tolist(),
        "reprojection_error_px": errors,
    }


@api_view(["POST"])
def reconstruct(request, save=False):
    serializer = ReconstructionSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    data = serializer.validated_data
    observations = sorted(data["observations"], key=lambda observation: observation["time"])
    try:
        points = [triangulate(data["cameras"], observation) for observation in observations]
    except (ValueError, np.linalg.LinAlgError) as error:
        return Response({"detail": str(error)}, status=status.HTTP_400_BAD_REQUEST)
    bounce = next((point for point in points if point["time"] == data.get("bounce_time")), None)
    result = {"points": points, "bounce": bounce}
    if not save:
        return Response(result)

    snapshot = {"cameras": data["cameras"].tolist(), "observations": observations, "result": result}
    encoded = json.dumps(snapshot, sort_keys=True, allow_nan=False).encode()
    delivery, created = Delivery.objects.get_or_create(
        fingerprint=hashlib.sha256(encoded).hexdigest(), defaults=snapshot
    )
    return Response({**result, "id": delivery.pk}, status=201 if created else 200)


@api_view(["GET"])
def delivery_detail(request, pk):
    delivery = get_object_or_404(Delivery, pk=pk)
    return Response({
        "id": delivery.pk, "created_at": delivery.created_at,
        "cameras": delivery.cameras, "observations": delivery.observations,
        **delivery.result,
    })
