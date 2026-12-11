"""11/12/2026: cac mo hinh du bao TU HUAN LUYEN tren du lieu cua chinh doanh nghiep (scikit-learn, chay
local, khong can khoa AI ngoai). Ham thuan (khong doc DB) de de kiem thu - du lieu do app/predictions.py
nap tu read-model cua ml-service.

- forecast_revenue: Ridge tren (xu huong + ngay trong tuan) cua doanh thu ban hang theo ngay, kiem tra
  lai (backtest) tren 14 ngay cuoi.
- score_deals: LogisticRegression tren cac deal da chot (thang/thua) -> xac suat thang cua deal dang mo,
  tuc la "hieu chinh" xac suat cau hinh cua giai doan theo ty le thang thuc te cua doanh nghiep; doanh
  thu pipeline 30 ngay toi = tong gia tri x xac suat thang.
- score_task_risk: LogisticRegression du bao cong viec tre han tu dieu kien LUC TAO (so ngay duoc giao,
  ty le tre truoc do va so viec dang om cua nguoi thuc hien).

Thieu du lieu (it mau hoac chi 1 lop) thi KHONG huan luyen tren mau qua nho ma dung quy tac don gian,
truong `method` cho biet cach da dung."""

import math
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone

import numpy as np
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.preprocessing import StandardScaler

VN_TZ = timezone(timedelta(hours=7))
HORIZON_DAYS = 30
SALES_HISTORY_DAYS = 180
BACKTEST_DAYS = 14
MIN_SALES_DAYS = 10
MIN_SALES_SPAN_DAYS = 28
MIN_CLOSED_DEALS = 10
MIN_TASK_SAMPLES = 20
TASK_LOOKAHEAD_DAYS = 14
TASK_RISK_THRESHOLD = 0.4
TOP_ITEMS = 8


def vn_date(moment: datetime) -> date:
    return moment.astimezone(VN_TZ).date()


def _two_classes(labels: list[int]) -> bool:
    return 0 < sum(labels) < len(labels)


# ---------------------------------------------------------------- doanh thu


def _weekday_features(days: np.ndarray, weekdays: np.ndarray) -> np.ndarray:
    onehot = np.eye(7)[weekdays]
    return np.column_stack([days / 30.0, onehot])


def forecast_revenue(daily: dict[date, float], today: date) -> dict:
    start = today - timedelta(days=SALES_HISTORY_DAYS - 1)
    observed = {d: v for d, v in daily.items() if start <= d <= today}
    first_sale = min(observed) if observed else None
    last30 = sum(v for d, v in observed.items() if d > today - timedelta(days=30))

    method, next30, wape, forecast_days = "none", 0.0, None, []
    if first_sale is not None:
        span = (today - first_sale).days + 1
        dates = [first_sale + timedelta(days=i) for i in range(span)]
        values = np.array([observed.get(d, 0.0) for d in dates])
        if len(observed) >= MIN_SALES_DAYS and span >= MIN_SALES_SPAN_DAYS:
            method = "ridge"
            idx = np.arange(span, dtype=float)
            wd = np.array([d.weekday() for d in dates])

            def fit_predict(train_end: int, future_idx: np.ndarray, future_wd: np.ndarray) -> np.ndarray:
                model = Ridge(alpha=1.0).fit(_weekday_features(idx[:train_end], wd[:train_end]), values[:train_end])
                return np.clip(model.predict(_weekday_features(future_idx, future_wd)), 0, None)

            back = fit_predict(span - BACKTEST_DAYS, idx[-BACKTEST_DAYS:], wd[-BACKTEST_DAYS:])
            actual = values[-BACKTEST_DAYS:]
            wape = round(float(np.abs(back - actual).sum() / actual.sum()), 3) if actual.sum() > 0 else None
            future_dates = [today + timedelta(days=i) for i in range(1, HORIZON_DAYS + 1)]
            future = fit_predict(
                span,
                np.arange(span, span + HORIZON_DAYS, dtype=float),
                np.array([d.weekday() for d in future_dates]),
            )
            forecast_days = list(zip(future_dates, future.tolist()))
        else:
            method = "average"
            # 11/12/2026: chia it nhat 30 ngay - lich su ngan (vd 2 ngay) khong bi nhan len thanh 15 lan;
            # khi do du bao 30 ngay toi = doanh thu 30 ngay qua.
            per_day = float(values.sum()) / max(span, HORIZON_DAYS)
            forecast_days = [(today + timedelta(days=i), per_day) for i in range(1, HORIZON_DAYS + 1)]
        next30 = float(sum(v for _, v in forecast_days))

    series = [
        {"date": (today - timedelta(days=i)).isoformat(), "actual": round(observed.get(today - timedelta(days=i), 0.0), 2), "forecast": None}
        for i in range(29, -1, -1)
    ] + [{"date": d.isoformat(), "actual": None, "forecast": round(v, 2)} for d, v in forecast_days]

    return {
        "method": method,
        "historyDays": len(observed),
        "last30": round(last30, 2),
        "next30": round(next30, 2),
        "wape": wape,
        "series": series,
    }


# ---------------------------------------------------------------- deal


@dataclass
class DealRecord:
    deal_id: str
    title: str | None
    value: float
    probability: int
    last_open_probability: int
    stage_name: str | None
    outcome: str
    stage_changes: int
    expected_close_date: date | None


def _deal_features(deal: DealRecord) -> list[float]:
    return [math.log1p(max(deal.value, 0.0)), deal.last_open_probability / 100.0, float(deal.stage_changes)]


def score_deals(deals: list[DealRecord], today: date) -> dict:
    closed = [d for d in deals if d.outcome in ("WON", "LOST")]
    open_deals = [d for d in deals if d.outcome == "OPEN"]
    labels = [1 if d.outcome == "WON" else 0 for d in closed]

    method = "stage"
    win_probs = [d.probability / 100.0 for d in open_deals]
    if len(closed) >= MIN_CLOSED_DEALS and _two_classes(labels) and open_deals:
        method = "logistic"
        scaler = StandardScaler().fit([_deal_features(d) for d in closed])
        model = LogisticRegression(max_iter=1000).fit(scaler.transform([_deal_features(d) for d in closed]), labels)
        # Xac suat giai doan van la "tran tren tu nhien": deal o giai doan 0% khong duoc mo hinh day len.
        win_probs = [
            float(p) if d.probability > 0 else 0.0
            for d, p in zip(open_deals, model.predict_proba(scaler.transform([_deal_features(d) for d in open_deals]))[:, 1])
        ]

    horizon = today + timedelta(days=HORIZON_DAYS)
    weighted = sum(
        d.value * p for d, p in zip(open_deals, win_probs) if d.expected_close_date is None or d.expected_close_date <= horizon
    )
    items = sorted(
        (
            {
                "dealId": d.deal_id,
                "title": d.title,
                "value": round(d.value, 2),
                "stageName": d.stage_name,
                "stageProbability": d.probability,
                "winProbability": round(p, 3),
                "expectedCloseDate": d.expected_close_date.isoformat() if d.expected_close_date else None,
            }
            for d, p in zip(open_deals, win_probs)
        ),
        key=lambda item: item["value"] * item["winProbability"],
        reverse=True,
    )[:TOP_ITEMS]
    return {
        "method": method,
        "trainedOn": len(closed) if method == "logistic" else 0,
        "winRate": round(sum(labels) / len(closed), 3) if closed else None,
        "openCount": len(open_deals),
        "pipelineWeighted": round(weighted, 2),
        "pipelineOpenValue": round(sum(d.value for d in open_deals), 2),
        "items": items,
    }


# ---------------------------------------------------------------- cong viec


@dataclass
class TaskRecord:
    task_id: str
    project_id: str | None
    title: str | None
    assignee_id: str | None
    created_at: datetime
    due_date: date | None
    done_at: datetime | None


def _task_features(task: TaskRecord, same_assignee: list[TaskRecord]) -> list[float]:
    allotted = min(max((task.due_date - vn_date(task.created_at)).days, 0), 60)
    finished_before = [
        t for t in same_assignee if t is not task and t.due_date and t.done_at and t.done_at < task.created_at
    ]
    late_before = sum(1 for t in finished_before if vn_date(t.done_at) > t.due_date)
    late_rate = (late_before + 1) / (len(finished_before) + 3)
    load = sum(
        1 for t in same_assignee if t is not task and t.created_at < task.created_at and (t.done_at is None or t.done_at > task.created_at)
    )
    return [float(allotted), late_rate, float(load)]


def score_task_risk(tasks: list[TaskRecord], today: date) -> dict:
    by_assignee: dict[str, list[TaskRecord]] = {}
    for t in tasks:
        if t.assignee_id:
            by_assignee.setdefault(t.assignee_id, []).append(t)

    train_x, train_y, candidates = [], [], []
    for t in tasks:
        if not t.assignee_id or not t.due_date:
            continue
        features = _task_features(t, by_assignee[t.assignee_id])
        if t.done_at is not None:
            train_x.append(features)
            train_y.append(1 if vn_date(t.done_at) > t.due_date else 0)
        elif t.due_date < today:
            train_x.append(features)
            train_y.append(1)
        elif t.due_date <= today + timedelta(days=TASK_LOOKAHEAD_DAYS):
            candidates.append((t, features))

    method = "rule"
    risks = [0.6 * f[1] + 0.4 * min(f[2] / 8.0, 1.0) for _, f in candidates]
    if len(train_x) >= MIN_TASK_SAMPLES and _two_classes(train_y) and candidates:
        method = "logistic"
        scaler = StandardScaler().fit(train_x)
        model = LogisticRegression(max_iter=1000).fit(scaler.transform(train_x), train_y)
        risks = model.predict_proba(scaler.transform([f for _, f in candidates]))[:, 1].tolist()

    items = sorted(
        (
            {
                "taskId": t.task_id,
                "projectId": t.project_id,
                "title": t.title,
                "assigneeId": t.assignee_id,
                "dueDate": t.due_date.isoformat(),
                "risk": round(float(r), 3),
            }
            for (t, _), r in zip(candidates, risks)
            if r >= TASK_RISK_THRESHOLD
        ),
        key=lambda item: item["risk"],
        reverse=True,
    )[:TOP_ITEMS]
    return {
        "method": method,
        "trainedOn": len(train_x) if method == "logistic" else 0,
        "lateRate": round(sum(train_y) / len(train_y), 3) if train_y else None,
        "overdueOpen": sum(1 for t in tasks if t.done_at is None and t.due_date and t.due_date < today),
        "upcomingCount": len(candidates),
        "items": items,
    }
