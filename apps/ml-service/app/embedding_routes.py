"""11/12/2026: endpoint nhung van ban cho document-service (RAG tai lieu) - xem app/embedding.py.
`def` (khong async) de FastAPI chay suy luan trong threadpool, khong chan event loop cua Kafka consumer."""

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.auth import require_internal_secret
from app.embedding import EMBEDDING_DIMENSIONS, EMBEDDING_MODEL_ID, EmbeddingUnavailableError, embed_texts

router = APIRouter(dependencies=[Depends(require_internal_secret)])


class EmbeddingRequest(BaseModel):
    # Tran 32 doan/lan + 4000 ky tu/doan: chan 1 lan goi chiem CPU qua lau (doan thuc te ~800 ky tu).
    texts: list[str] = Field(min_length=1, max_length=32)
    kind: Literal["query", "passage"]


class EmbeddingResponse(BaseModel):
    model: str
    dimensions: int
    vectors: list[list[float]]


class EmbeddingModelResponse(BaseModel):
    model: str
    dimensions: int


@router.get("/api/v1/internal/embeddings/model", response_model=EmbeddingModelResponse)
def get_embedding_model() -> EmbeddingModelResponse:
    return EmbeddingModelResponse(model=EMBEDDING_MODEL_ID, dimensions=EMBEDDING_DIMENSIONS)


@router.post("/api/v1/internal/embeddings", response_model=EmbeddingResponse)
def post_embeddings(body: EmbeddingRequest) -> EmbeddingResponse:
    if any(len(t) > 4000 for t in body.texts):
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Moi doan toi da 4000 ky tu")
    try:
        vectors = embed_texts(body.texts, body.kind)
    except EmbeddingUnavailableError as err:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(err)) from err
    return EmbeddingResponse(model=EMBEDDING_MODEL_ID, dimensions=EMBEDDING_DIMENSIONS, vectors=vectors)
