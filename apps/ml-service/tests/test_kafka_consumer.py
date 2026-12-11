"""24/09/2026: unit test cho cac ham thuan (khong can Kafka/Postgres that) cua app/kafka_consumer.py
- xac thuc envelope + parse UUID, cung tinh than voi kafka-consumer.service.spec.ts phia Node
(kiem tra rieng "message xau" khong lam sap consumer)."""

from app.kafka_consumer import _as_uuid_or_none, _is_valid_envelope

VALID_ENVELOPE = {
    "eventId": "11111111-1111-1111-1111-111111111111",
    "eventType": "task.created",
    "occurredAt": "2026-09-24T00:00:00.000Z",
    "organizationId": "22222222-2222-2222-2222-222222222222",
    "producer": "project-task-service",
    "payload": {"taskId": "33333333-3333-3333-3333-333333333333"},
}


def test_envelope_hop_le():
    assert _is_valid_envelope(VALID_ENVELOPE) is True


def test_envelope_thieu_eventId():
    bad = {**VALID_ENVELOPE, "eventId": ""}
    assert _is_valid_envelope(bad) is False


def test_envelope_thieu_organizationId():
    bad = dict(VALID_ENVELOPE)
    del bad["organizationId"]
    assert _is_valid_envelope(bad) is False


def test_envelope_payload_khong_phai_dict():
    bad = {**VALID_ENVELOPE, "payload": "khong-phai-dict"}
    assert _is_valid_envelope(bad) is False


def test_envelope_khong_phai_dict():
    assert _is_valid_envelope("khong-phai-dict") is False
    assert _is_valid_envelope(None) is False


def test_as_uuid_or_none_hop_le():
    assert _as_uuid_or_none("11111111-1111-1111-1111-111111111111") == "11111111-1111-1111-1111-111111111111"


def test_as_uuid_or_none_khong_hop_le():
    assert _as_uuid_or_none("khong-phai-uuid") is None
    assert _as_uuid_or_none(None) is None
    assert _as_uuid_or_none("") is None


def test_deal_updated_chi_sua_ten_gia_tri_ngay_chot():
    # 11/12/2026: deal.updated khong dung toi outcome/giai doan (deal da thang van la WON).
    from unittest.mock import MagicMock

    from app.kafka_consumer import _handle_deal_updated

    session = MagicMock()
    deal_id = "1ba33d53-ae95-44fd-acb8-e0c1e5e2e95f"
    _handle_deal_updated(session, "org", {"dealId": deal_id, "title": "Moi", "value": 5_000_000, "expectedCloseDate": None})
    sql, params = session.execute.call_args.args
    assert "outcome" not in str(sql)
    assert params["value"] == 5_000_000 and params["expected_close_date"] is None and params["title"] == "Moi"

    session.reset_mock()
    _handle_deal_updated(session, "org", {"dealId": "khong-phai-uuid"})
    session.execute.assert_not_called()
