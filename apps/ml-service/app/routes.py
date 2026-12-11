"""24/09/2026: GET /api/v1/health (healthcheck, mirror /api/v1/health cua cac service Node) va
POST /api/v1/ml/anomalies?range=7d|30d|quarter (Layer 3 Anomaly Detection, THEO YEU CAU bam nut -
khong tu dong, mirror UX "Tao tom tat bao cao" da co, xem AnalyticsPage.tsx).

24/10/2026: bo sung 4 endpoint Face recognition cho cham cong (/api/v1/ml/face/*) - xem
app/face.py cho pipeline, va Technical_Spec.md (muc bo sung cung ngay) cho thiet ke day du."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import text

from app.anomaly import detect_anomalies
from app.auth import AuthContext, get_auth_context, require_ml_view
from app.db import SessionLocal
from app.features import compute_employee_features

router = APIRouter()


@router.get("/api/v1/health")
def health() -> dict:
    return {"status": "ok"}


class DeviationOut(BaseModel):
    metric: str
    value: float
    teamAverage: float
    direction: str


class AnomalyOut(BaseModel):
    userId: str
    metrics: dict
    topDeviation: DeviationOut


class AnomaliesResponse(BaseModel):
    range: str
    generatedAt: str
    sampleSize: int
    anomalies: list[AnomalyOut]


@router.post("/api/v1/ml/anomalies", response_model=AnomaliesResponse)
def post_anomalies(
    range_key: str = Query(..., alias="range", pattern="^(7d|30d|quarter)$"),
    ctx: AuthContext = Depends(get_auth_context),
) -> AnomaliesResponse:
    require_ml_view(ctx)

    session = SessionLocal()
    try:
        department_ids: list[str] | None = None
        # 08/12/2026: pham vi theo vai tro - toan doanh nghiep khong loc; pham vi phong ban = cac phong
        # trong JWT (gom phong con) + phong dang phu trach; vai tro ca nhan khong co gi de so sanh -> 403.
        if ctx.data_scope != "organization":
            # 24/09/2026: Manager CHI xem duoc nhan vien thuoc (cac) phong ban minh phu trach -
            # mirror dung pham vi hien thi cua AnalyticsService.getDrillDown()/getRecentActivity().
            rows = session.execute(
                text(
                    "SELECT department_id FROM dim_department_manager "
                    "WHERE organization_id = :org_id AND manager_id = :manager_id"
                ),
                {"org_id": ctx.organization_id, "manager_id": ctx.user_id},
            ).fetchall()
            managed = [str(r[0]) for r in rows if r[0] is not None]
            in_scope = ctx.scope_department_ids if ctx.data_scope == "department" else []
            department_ids = list(dict.fromkeys([*in_scope, *managed])) if in_scope else []
            if not department_ids:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Ban khong phu trach phong ban nao nen khong the xem Phat hien bat thuong",
                )

        employees = compute_employee_features(session, ctx.organization_id, range_key, department_ids)
    finally:
        session.close()

    anomalies = detect_anomalies(employees)

    return AnomaliesResponse(
        range=range_key,
        generatedAt=datetime.now(timezone.utc).isoformat(),
        sampleSize=len(employees),
        anomalies=[
            AnomalyOut(
                userId=a.user_id,
                metrics=a.metrics,
                topDeviation=DeviationOut(
                    metric=a.top_deviation.metric,
                    value=a.top_deviation.value,
                    teamAverage=a.top_deviation.team_average,
                    direction=a.top_deviation.direction,
                ),
            )
            for a in anomalies
        ],
    )


# 26/10/2026: 4 route /api/v1/ml/face/* (24/10/2026) chuyen sang app/face_routes.py - mo rong thanh kho
# anh nhan dien + dong y (Technical_Spec.md muc 27), giu nguyen duong dan cu cho client.
