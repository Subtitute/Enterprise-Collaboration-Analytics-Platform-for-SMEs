"""11/12/2026: test model embedding cuc bo (app/embedding.py) + endpoint noi bo /api/v1/internal/embeddings.
Phan route khong can model (thay embed_texts bang ban gia); phan ngu nghia chi chay khi co model trong
apps/ml-service/models/ (co san trong image Docker)."""

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app import embedding, embedding_routes
from app.config import INTERNAL_SHARED_SECRET
from app.main import app

SECRET = {"x-internal-secret": INTERNAL_SHARED_SECRET}
requires_model = pytest.mark.skipif(
    not (embedding._MODEL_PATH.exists() and embedding._TOKENIZER_PATH.exists()),
    reason="Thieu model embedding cuc bo - xem Dockerfile.",
)


@pytest.fixture()
def client():
    # Khong dung `with` - bo qua lifespan (DB/Kafka), route nay khong can.
    return TestClient(app)


def test_tu_choi_khi_thieu_bi_mat_noi_bo(client):
    assert client.post("/api/v1/internal/embeddings", json={"texts": ["a"], "kind": "query"}).status_code == 401
    assert client.get("/api/v1/internal/embeddings/model", headers={"x-internal-secret": "sai"}).status_code == 401


def test_kiem_tra_dau_vao(client):
    assert client.post("/api/v1/internal/embeddings", json={"texts": [], "kind": "query"}, headers=SECRET).status_code == 422
    assert client.post("/api/v1/internal/embeddings", json={"texts": ["a"], "kind": "khac"}, headers=SECRET).status_code == 422
    too_long = {"texts": ["x" * 4001], "kind": "passage"}
    assert client.post("/api/v1/internal/embeddings", json=too_long, headers=SECRET).status_code == 422


def test_tra_model_va_vector(client, monkeypatch):
    calls = []

    def fake_embed(texts, kind):
        calls.append((texts, kind))
        return [[0.0] * embedding.EMBEDDING_DIMENSIONS for _ in texts]

    monkeypatch.setattr(embedding_routes, "embed_texts", fake_embed)
    res = client.post("/api/v1/internal/embeddings", json={"texts": ["a", "b"], "kind": "passage"}, headers=SECRET)
    assert res.status_code == 200
    body = res.json()
    assert body["model"] == embedding.EMBEDDING_MODEL_ID and body["dimensions"] == 384 and len(body["vectors"]) == 2
    assert calls == [(["a", "b"], "passage")]


def test_thieu_model_tra_503(client, monkeypatch):
    def missing(_texts, _kind):
        raise embedding.EmbeddingUnavailableError("Thieu model")

    monkeypatch.setattr(embedding_routes, "embed_texts", missing)
    assert client.post("/api/v1/internal/embeddings", json={"texts": ["a"], "kind": "query"}, headers=SECRET).status_code == 503


@requires_model
def test_ma_token_khop_tokenizer_goc_cua_model():
    # Gia tri doi chieu tu tokenizer.json chinh thuc cua model (Hugging Face) ngay 11/12/2026.
    _, tokenizer = embedding._load()
    ids = embedding._token_ids(tokenizer, "passage: Doanh thu quý III tăng 15%.")
    assert ids == [0, 46692, 12, 90610, 4911, 23640, 4830, 11122, 31140, 5, 2]
    assert len(embedding._token_ids(tokenizer, "passage: " + "Doanh thu tăng. " * 400)) == embedding.MAX_TOKENS


@requires_model
def test_cau_hoi_gan_doan_dung_chu_de_nhat():
    passages = [
        "Nhân viên được nghỉ phép năm 12 ngày, đơn nghỉ phép gửi trước 3 ngày cho trưởng phòng duyệt.",
        "Quy trình mua hàng: đơn trên 50 triệu phải được giám đốc phê duyệt.",
    ]
    docs = np.array(embedding.embed_texts(passages, "passage"))
    query = np.array(embedding.embed_texts(["tôi được nghỉ phép bao nhiêu ngày"], "query"))[0]
    assert docs.shape == (2, embedding.EMBEDDING_DIMENSIONS)
    assert np.allclose(np.linalg.norm(docs, axis=1), 1.0, atol=1e-3)
    scores = docs @ query
    assert scores[0] > scores[1]
