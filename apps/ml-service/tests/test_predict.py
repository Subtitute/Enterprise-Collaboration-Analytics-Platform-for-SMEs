"""11/12/2026: kiem thu cac mo hinh phan tich nen (app/predict.py) tren du lieu tong hop co quy luat ro."""

from datetime import date, datetime, timedelta, timezone

from app.predict import DealRecord, TaskRecord, forecast_revenue, score_deals, score_task_risk

TODAY = date(2026, 12, 11)


def _at(day: date, hour: int = 10) -> datetime:
    return datetime(day.year, day.month, day.day, hour, tzinfo=timezone.utc)


# ---------------------------------------------------------------- doanh thu


def test_du_bao_doanh_thu_hoc_duoc_quy_luat_ngay_trong_tuan():
    # Ngay thuong ban 1.000.000, cuoi tuan 3.000.000 - 90 ngay lich su.
    daily = {}
    for i in range(90):
        day = TODAY - timedelta(days=i)
        daily[day] = 3_000_000.0 if day.weekday() >= 5 else 1_000_000.0
    result = forecast_revenue(daily, TODAY)
    assert result["method"] == "ridge"
    assert result["historyDays"] == 90
    assert result["wape"] is not None and result["wape"] < 0.1
    forecast = {item["date"]: item["forecast"] for item in result["series"] if item["forecast"] is not None}
    assert len(forecast) == 30
    saturday = next(d for d in forecast if date.fromisoformat(d).weekday() == 5)
    monday = next(d for d in forecast if date.fromisoformat(d).weekday() == 0)
    assert forecast[saturday] > forecast[monday] * 2
    # 30 ngay thuc te + 30 ngay du bao cho bieu do.
    assert len(result["series"]) == 60


def test_du_bao_doanh_thu_it_du_lieu_dung_trung_binh():
    daily = {TODAY - timedelta(days=3): 600_000.0, TODAY: 300_000.0}
    result = forecast_revenue(daily, TODAY)
    assert result["method"] == "average"
    # Lich su ngan hon 30 ngay -> chia 30 ngay, du bao = doanh thu 30 ngay qua (khong nhan 900.000/4 ngay x 30).
    assert result["next30"] == 900_000.0
    assert result["last30"] == 900_000.0

    # Lich su 60 ngay: 600.000 / 60 ngay = 10.000/ngay x 30.
    longer = forecast_revenue({TODAY - timedelta(days=59): 500_000.0, TODAY: 100_000.0}, TODAY)
    assert longer["method"] == "average"
    assert longer["next30"] == 300_000.0


def test_du_bao_doanh_thu_khong_co_du_lieu():
    result = forecast_revenue({}, TODAY)
    assert result["method"] == "none"
    assert result["next30"] == 0
    assert all(item["forecast"] is None for item in result["series"])


# ---------------------------------------------------------------- deal


def _deal(i: int, outcome: str, last_open: int, value: float = 50_000_000, probability: int | None = None, close: date | None = None):
    return DealRecord(
        deal_id=f"d{i}",
        title=f"Deal {i}",
        value=value,
        probability=probability if probability is not None else (100 if outcome == "WON" else 0 if outcome == "LOST" else last_open),
        last_open_probability=last_open,
        stage_name=None,
        outcome=outcome,
        stage_changes=2,
        expected_close_date=close,
    )


def test_xac_suat_thang_deal_hoc_tu_lich_su_thang_thua():
    closed = [_deal(i, "WON", 80) for i in range(6)] + [_deal(10 + i, "LOST", 20) for i in range(6)]
    open_deals = [_deal(100, "OPEN", 80), _deal(101, "OPEN", 20), _deal(102, "OPEN", 0, probability=0)]
    result = score_deals(closed + open_deals, TODAY)
    assert result["method"] == "logistic"
    assert result["trainedOn"] == 12
    assert result["winRate"] == 0.5
    probs = {item["dealId"]: item["winProbability"] for item in result["items"]}
    assert probs["d100"] > 0.5 > probs["d101"]
    # Giai doan 0% khong duoc mo hinh day len.
    assert probs["d102"] == 0.0


def test_it_deal_da_chot_dung_xac_suat_giai_doan_va_loc_theo_ngay_chot():
    deals = [
        _deal(1, "WON", 60),
        _deal(2, "OPEN", 50, value=10_000_000, close=TODAY + timedelta(days=10)),
        _deal(3, "OPEN", 50, value=40_000_000, close=TODAY + timedelta(days=90)),
    ]
    result = score_deals(deals, TODAY)
    assert result["method"] == "stage"
    assert result["openCount"] == 2
    assert result["pipelineOpenValue"] == 50_000_000
    # Chi deal du kien chot trong 30 ngay toi: 10.000.000 x 0,5.
    assert result["pipelineWeighted"] == 5_000_000


# ---------------------------------------------------------------- cong viec


def _task(i: int, assignee: str, created: date, due: date, done: date | None) -> TaskRecord:
    return TaskRecord(
        task_id=f"t{i}",
        project_id="p1",
        title=f"Viec {i}",
        assignee_id=assignee,
        created_at=_at(created),
        due_date=due,
        done_at=_at(done) if done else None,
    )


def test_rui_ro_tre_han_hoc_tu_nguoi_hay_tre():
    tasks = []
    start = TODAY - timedelta(days=120)
    for i in range(15):
        created = start + timedelta(days=i * 6)
        # "slow" luon nop tre 3 ngay, "fast" luon nop som 1 ngay.
        tasks.append(_task(i, "slow", created, created + timedelta(days=5), created + timedelta(days=8)))
        tasks.append(_task(100 + i, "fast", created, created + timedelta(days=5), created + timedelta(days=4)))
    tasks.append(_task(500, "slow", TODAY - timedelta(days=1), TODAY + timedelta(days=4), None))
    tasks.append(_task(501, "fast", TODAY - timedelta(days=1), TODAY + timedelta(days=4), None))
    result = score_task_risk(tasks, TODAY)
    assert result["method"] == "logistic"
    assert result["trainedOn"] == 30
    assert result["lateRate"] == 0.5
    assert result["upcomingCount"] == 2
    ids = [item["taskId"] for item in result["items"]]
    assert ids == ["t500"]
    assert result["items"][0]["risk"] >= 0.5


def test_rui_ro_tre_han_it_du_lieu_dung_quy_tac():
    tasks = [
        _task(1, "a", TODAY - timedelta(days=20), TODAY - timedelta(days=15), TODAY - timedelta(days=10)),
        _task(2, "a", TODAY - timedelta(days=9), TODAY - timedelta(days=2), None),
        _task(3, "a", TODAY - timedelta(days=1), TODAY + timedelta(days=3), None),
        _task(4, "b", TODAY - timedelta(days=1), TODAY + timedelta(days=30), None),
    ]
    result = score_task_risk(tasks, TODAY)
    assert result["method"] == "rule"
    assert result["overdueOpen"] == 1
    # Viec 4 han qua 14 ngay toi nen chua xet.
    assert result["upcomingCount"] == 1
