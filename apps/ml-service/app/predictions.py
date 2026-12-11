"""11/12/2026: phan tich nen - khong con cho nguoi dung bam nut. Moi su kien lien quan (app/kafka_consumer.py)
danh dau to chuc "can tinh lai"; vong lap nen (app/main.py) cu PREDICTION_INTERVAL_SECONDS lai huan luyen
va du bao cho cac to chuc do (app/predict.py + phat hien bat thuong app/anomaly.py), roi phat ket qua len
topic ml.events (su kien ml.predictions_updated) - analytics-service luu lai va day len trang Phan tich.
Khong goi HTTP xuyen service: ket qua di qua Kafka nhu moi du lieu khac cua he thong.

Khoi dong lai thi danh dau moi to chuc de tinh lai 1 lan (danh dau nam trong bo nho)."""

import asyncio
import json
import logging
import uuid
from datetime import date, datetime, timezone

from aiokafka import AIOKafkaProducer
from sqlalchemy import text

from app.anomaly import detect_anomalies
from app.config import KAFKA_BROKER, ML_EVENTS_TOPIC, PREDICTION_INTERVAL_SECONDS
from app.db import SessionLocal
from app.features import compute_employee_features
from app.predict import DealRecord, TaskRecord, forecast_revenue, score_deals, score_task_risk, vn_date

logger = logging.getLogger("ml-service.predictions")

EVENT_TYPE = "ml.predictions_updated"
_FIRST_RUN_DELAY_SECONDS = 30
_dirty: set[str] = set()


def mark_dirty(organization_id: str) -> None:
    _dirty.add(organization_id)


def _as_date(value) -> date | None:
    if value is None:
        return None
    return vn_date(value) if isinstance(value, datetime) else value


def load_tasks(session, organization_id: str) -> list[TaskRecord]:
    rows = session.execute(
        text(
            """
            WITH removed AS (
                SELECT task_id FROM fact_task_events
                WHERE organization_id = :org_id AND event_type = 'task.deleted' AND task_id IS NOT NULL
                UNION
                SELECT t.task_id FROM fact_task_events t
                JOIN fact_task_events p ON p.organization_id = t.organization_id
                    AND p.event_type = 'project.deleted' AND p.project_id = t.project_id
                WHERE t.organization_id = :org_id AND t.task_id IS NOT NULL
            )
            SELECT task_id, event_type, time, project_id, assignee_id, to_status, due_date, title
            FROM fact_task_events
            WHERE organization_id = :org_id AND task_id IS NOT NULL
                AND task_id NOT IN (SELECT task_id FROM removed)
            ORDER BY time
            """
        ),
        {"org_id": organization_id},
    ).fetchall()

    tasks: dict[str, TaskRecord] = {}
    pending: dict[str, dict] = {}
    for row in rows:
        task_id = str(row.task_id)
        if row.event_type == "task.created":
            tasks[task_id] = TaskRecord(
                task_id=task_id,
                project_id=str(row.project_id) if row.project_id else None,
                title=row.title,
                assignee_id=None,
                created_at=row.time,
                due_date=_as_date(row.due_date),
                done_at=None,
            )
            for key, value in pending.pop(task_id, {}).items():
                setattr(tasks[task_id], key, value)
            continue
        target = tasks.get(task_id)
        changes = {}
        if row.event_type == "task.assigned" and row.assignee_id:
            changes["assignee_id"] = str(row.assignee_id)
        elif row.event_type == "task.status_changed":
            changes["done_at"] = row.time if row.to_status == "DONE" else None
        if target:
            for key, value in changes.items():
                setattr(target, key, value)
        else:
            pending.setdefault(task_id, {}).update(changes)
    return list(tasks.values())


def load_deals(session, organization_id: str) -> list[DealRecord]:
    rows = session.execute(
        text(
            """
            SELECT deal_id, title, value, probability, last_open_probability, stage_name, outcome,
                stage_changes, expected_close_date
            FROM fact_deals
            WHERE organization_id = :org_id AND NOT deleted
            """
        ),
        {"org_id": organization_id},
    ).fetchall()
    return [
        DealRecord(
            deal_id=str(r.deal_id),
            title=r.title,
            value=float(r.value or 0),
            probability=int(r.probability or 0),
            last_open_probability=int(r.last_open_probability or 0),
            stage_name=r.stage_name,
            outcome=r.outcome,
            stage_changes=int(r.stage_changes or 0),
            expected_close_date=r.expected_close_date,
        )
        for r in rows
    ]


def load_daily_sales(session, organization_id: str) -> dict[date, float]:
    rows = session.execute(
        text(
            """
            SELECT (purchased_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day, sum(amount) AS total
            FROM fact_sales
            WHERE organization_id = :org_id AND NOT deleted AND purchased_at >= now() - interval '200 days'
            GROUP BY 1
            """
        ),
        {"org_id": organization_id},
    ).fetchall()
    return {r.day: float(r.total) for r in rows}


def compute_predictions(organization_id: str) -> dict:
    session = SessionLocal()
    try:
        today = vn_date(datetime.now(timezone.utc))
        tasks = load_tasks(session, organization_id)
        deals = load_deals(session, organization_id)
        daily = load_daily_sales(session, organization_id)
        employees = compute_employee_features(session, organization_id, "30d", None)
    finally:
        session.close()

    anomalies = detect_anomalies(employees)
    return {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "revenue": forecast_revenue(daily, today),
        "deals": score_deals(deals, today),
        "tasks": score_task_risk(tasks, today),
        "anomalies": {
            "sampleSize": len(employees),
            "items": [
                {
                    "userId": a.user_id,
                    "metrics": a.metrics,
                    "topDeviation": {
                        "metric": a.top_deviation.metric,
                        "value": a.top_deviation.value,
                        "teamAverage": a.top_deviation.team_average,
                        "direction": a.top_deviation.direction,
                    },
                }
                for a in anomalies
            ],
        },
    }


def build_envelope(organization_id: str, payload: dict) -> dict:
    """Cung dinh dang DomainEvent (packages/common-dto/src/events/event-envelope.ts)."""
    return {
        "eventId": str(uuid.uuid4()),
        "eventType": EVENT_TYPE,
        "occurredAt": datetime.now(timezone.utc).isoformat(),
        "organizationId": organization_id,
        "producer": "ml-service",
        "payload": payload,
    }


def _all_organization_ids() -> list[str]:
    session = SessionLocal()
    try:
        rows = session.execute(text("SELECT DISTINCT organization_id FROM dim_user")).fetchall()
        return [str(r[0]) for r in rows]
    finally:
        session.close()


async def run_prediction_loop(stop_event: asyncio.Event) -> None:
    producer: AIOKafkaProducer | None = None
    delay = _FIRST_RUN_DELAY_SECONDS
    try:
        _dirty.update(await asyncio.to_thread(_all_organization_ids))
    except Exception as err:  # noqa: BLE001
        logger.error("Khong doc duoc danh sach to chuc de tinh du bao luc khoi dong: %s", err)
    while not stop_event.is_set():
        try:
            await asyncio.wait_for(stop_event.wait(), timeout=delay)
            break
        except asyncio.TimeoutError:
            pass
        delay = PREDICTION_INTERVAL_SECONDS
        organizations = list(_dirty)
        _dirty.clear()
        for organization_id in organizations:
            try:
                payload = await asyncio.to_thread(compute_predictions, organization_id)
                if producer is None:
                    producer = AIOKafkaProducer(bootstrap_servers=KAFKA_BROKER)
                    await producer.start()
                envelope = build_envelope(organization_id, payload)
                # default=float: so kieu numpy (np.int64...) tu mo hinh van ghi duoc ra JSON.
                await producer.send_and_wait(
                    ML_EVENTS_TOPIC, json.dumps(envelope, default=float).encode("utf-8"), key=organization_id.encode("utf-8")
                )
                logger.info("Da phat du bao cho to chuc %s len %s", organization_id, ML_EVENTS_TOPIC)
            except Exception as err:  # noqa: BLE001
                # Giu danh dau de thu lai o chu ky sau (Kafka/DB tam thoi loi).
                _dirty.add(organization_id)
                logger.error("Tinh/phat du bao cho to chuc %s loi: %s", organization_id, err)
                producer = await _stop_quietly(producer)
    await _stop_quietly(producer)


async def _stop_quietly(producer: AIOKafkaProducer | None) -> None:
    if producer is not None:
        try:
            await producer.stop()
        except Exception as err:  # noqa: BLE001
            logger.warning("Dong Kafka producer loi: %s", err)
    return None
