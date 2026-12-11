"""11/12/2026: nhung van ban (embedding) chay CUC BO cho RAG tai lieu cua Chat bot noi bo - thay Gemini
embedding API (khong con phu thuoc khoa/han ngach cua nha cung cap). Model: multilingual-e5-small
(intfloat, MIT, ho tro tieng Viet) ban ONNX luong tu hoa int8 (~118MB) + sentencepiece.bpe.model (5MB), tai
LUC BUILD IMAGE (xem Dockerfile) - mirror cach nap model khuon mat o app/face.py.

Do RAM that trong image (mem_limit 1g): thu vien `tokenizers` (tokenizer.json) ton ~243MB cho bo tu 250k token,
`sentencepiece` doc thang file .bpe.model chi ~47MB va cho ra CUNG ma token (quy uoc XLM-R ben duoi); tat
arena cua onnxruntime (arena giu lai dinh bo nho cua lo lon nhat, ~110MB) + malloc_trim sau moi lan nhung.

Quy uoc cua E5: van ban phai co tien to "query: " (cau hoi) hoac "passage: " (doan tai lieu); vector =
trung binh last_hidden_state theo attention_mask roi chuan hoa L2 (cosine = tich vo huong).

document-service goi qua POST /api/v1/internal/embeddings (x-internal-secret) - ngoai le duy nhat cua quy
uoc "chi giao tiep qua Kafka" vi cau hoi tim kiem can vector NGAY (Technical_Spec.md muc 23)."""

from __future__ import annotations

import logging
import threading
from pathlib import Path
from typing import Literal

import numpy as np
import onnxruntime as ort
import sentencepiece as spm

from app.face import _release_freed_memory

logger = logging.getLogger("ml-service.embedding")

_MODELS_DIR = Path(__file__).resolve().parent.parent / "models"
_MODEL_PATH = _MODELS_DIR / "multilingual_e5_small_int8.onnx"
_TOKENIZER_PATH = _MODELS_DIR / "multilingual_e5_small_sentencepiece.bpe.model"

# Ma model tra ve kem vector - document-service luu cung moi file de tu index lai khi doi model.
EMBEDDING_MODEL_ID = "multilingual-e5-small-int8"
EMBEDDING_DIMENSIONS = 384
MAX_TOKENS = 512
# 1 doan 800 ky tu ~ 190 token; lo 16 doan giu bo nho tam cua attention nho duoi mem_limit 1g.
_BATCH_SIZE = 16
# Quy uoc ma token XLM-R (giong XLMRobertaTokenizer cua Hugging Face): id sentencepiece + 1, rieng <unk>
# cua sentencepiece (0) -> 3; boc <s>=0 ... </s>=2; <pad>=1.
_BOS_ID, _PAD_ID, _EOS_ID, _UNK_ID = 0, 1, 2, 3

_init_lock = threading.Lock()
# CPU-bound: chi 1 luot suy luan cung luc, 2 luong noi bo - khong chiem het CPU cua may dev.
_inference_lock = threading.Lock()
_session: ort.InferenceSession | None = None
_tokenizer: spm.SentencePieceProcessor | None = None


class EmbeddingUnavailableError(Exception):
    """Thieu file model (dev cuc bo chua tai) - route tra 503 thay vi 500."""


def _load() -> tuple[ort.InferenceSession, spm.SentencePieceProcessor]:
    global _session, _tokenizer
    if _session is None or _tokenizer is None:
        with _init_lock:
            if _session is None or _tokenizer is None:
                if not (_MODEL_PATH.exists() and _TOKENIZER_PATH.exists()):
                    raise EmbeddingUnavailableError(f"Thieu model embedding trong {_MODELS_DIR}")
                options = ort.SessionOptions()
                options.intra_op_num_threads = 2
                options.enable_cpu_mem_arena = False
                options.enable_mem_pattern = False
                tokenizer = spm.SentencePieceProcessor(model_file=str(_TOKENIZER_PATH))
                _session = ort.InferenceSession(str(_MODEL_PATH), options, providers=["CPUExecutionProvider"])
                _tokenizer = tokenizer
    return _session, _tokenizer


def preload_embedding_model() -> bool:
    """Nap 1 lan luc khoi dong (lifespan). Thieu file -> chi canh bao, cac tinh nang khac van chay."""
    try:
        _load()
    except EmbeddingUnavailableError as err:
        logger.warning("%s - RAG tai lieu se tra 503 cho toi khi co model.", err)
        return False
    _release_freed_memory()
    logger.info("Da nap san model embedding %s.", EMBEDDING_MODEL_ID)
    return True


def _token_ids(tokenizer: spm.SentencePieceProcessor, text: str) -> list[int]:
    ids = [i + 1 if i != 0 else _UNK_ID for i in tokenizer.encode(text)]
    return [_BOS_ID, *ids[: MAX_TOKENS - 2], _EOS_ID]


def _embed_batch(session: ort.InferenceSession, tokenizer: spm.SentencePieceProcessor, texts: list[str]) -> np.ndarray:
    encoded = [_token_ids(tokenizer, t) for t in texts]
    width = max(len(ids) for ids in encoded)
    input_ids = np.full((len(encoded), width), _PAD_ID, dtype=np.int64)
    mask = np.zeros((len(encoded), width), dtype=np.int64)
    for row, ids in enumerate(encoded):
        input_ids[row, : len(ids)] = ids
        mask[row, : len(ids)] = 1
    hidden = session.run(
        None,
        {"input_ids": input_ids, "attention_mask": mask, "token_type_ids": np.zeros_like(input_ids)},
    )[0]
    weights = mask[..., None].astype(np.float32)
    pooled = (hidden * weights).sum(axis=1) / np.clip(weights.sum(axis=1), 1e-9, None)
    return pooled / np.clip(np.linalg.norm(pooled, axis=1, keepdims=True), 1e-12, None)


def embed_texts(texts: list[str], kind: Literal["query", "passage"]) -> list[list[float]]:
    session, tokenizer = _load()
    prefixed = [f"{kind}: {t.strip()}" for t in texts]
    vectors: list[np.ndarray] = []
    with _inference_lock:
        for i in range(0, len(prefixed), _BATCH_SIZE):
            vectors.append(_embed_batch(session, tokenizer, prefixed[i : i + _BATCH_SIZE]))
        _release_freed_memory()
    return np.concatenate(vectors).round(6).tolist()
