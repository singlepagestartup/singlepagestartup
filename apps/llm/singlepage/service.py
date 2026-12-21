from __future__ import annotations

import time
import uuid
from typing import TYPE_CHECKING, Callable

from .catalog import (
    ModelCatalog,
    ModelDefinition,
    ModelTask,
    UnknownModelError,
    build_catalog,
)
from .errors import GatewayError
from .providers import (
    AnthropicProvider,
    HuggingFaceModelManager,
    HuggingFaceProvider,
    OllamaProvider,
    OpenAIProvider,
)

if TYPE_CHECKING:
    from .schemas import ChatCompletionRequest, EmbeddingRequest


class GatewayService:
    def __init__(
        self,
        catalog: ModelCatalog,
        ollama_url: str,
        anthropic_api_key: str,
        openai_api_key: str,
        max_loaded_hf_models: int = 1,
    ):
        self.catalog = catalog
        hf_manager = HuggingFaceModelManager(max_loaded_hf_models)
        self.providers = {
            "ollama": OllamaProvider(ollama_url),
            "anthropic": AnthropicProvider(anthropic_api_key),
            "openai": OpenAIProvider(openai_api_key),
            "huggingface": HuggingFaceProvider(hf_manager),
        }

    def list_models(self, task: ModelTask | None = None) -> dict:
        return {
            "object": "list",
            "data": [model.to_public_dict() for model in self.catalog.list(task)],
        }

    def get_model(self, model_id: str) -> dict:
        try:
            return self.catalog.get(model_id).to_public_dict()
        except UnknownModelError as error:
            raise GatewayError(
                str(error),
                status_code=404,
                error_type="not_found_error",
                details={"available_models": error.available_ids},
            ) from error

    def chat_completion(self, request: ChatCompletionRequest) -> dict:
        if request.stream:
            raise GatewayError(
                "Streaming chat completions are not supported by local LLM gateway yet.",
                status_code=400,
                error_type="unsupported_parameter",
            )

        model = self._get_model(request.model, task="chat")
        provider = self.providers[model.provider]
        result = provider.chat(
            model=model,
            messages=request.messages,
            temperature=request.temperature,
            max_tokens=request.max_tokens,
        )

        return {
            "id": f"chatcmpl-{uuid.uuid4().hex}",
            "object": "chat.completion",
            "created": int(time.time()),
            "model": model.id,
            "provider": model.provider,
            "provider_model": model.provider_model,
            "choices": [
                {
                    "index": 0,
                    "message": {
                        "role": "assistant",
                        "content": result.text,
                    },
                    "finish_reason": "stop",
                }
            ],
            "usage": result.usage.model_dump() if result.usage else None,
        }

    def embeddings(self, request: EmbeddingRequest) -> dict:
        model = self._get_model(request.model, task="embedding")
        inputs = request.input if isinstance(request.input, list) else [request.input]
        provider = self.providers[model.provider]
        result = provider.embed(model=model, inputs=inputs)

        if len(result.embeddings) != len(inputs):
            raise GatewayError(
                f"Embedding provider returned {len(result.embeddings)} vectors for {len(inputs)} inputs.",
                status_code=500,
                error_type="provider_error",
            )

        if model.dimensions is not None:
            for index, embedding in enumerate(result.embeddings):
                if len(embedding) != model.dimensions:
                    raise GatewayError(
                        f"Embedding {index} has {len(embedding)} dimensions; expected {model.dimensions}.",
                        status_code=500,
                        error_type="provider_error",
                    )

        return {
            "object": "list",
            "model": model.id,
            "provider": model.provider,
            "provider_model": model.provider_model,
            "data": [
                {
                    "object": "embedding",
                    "embedding": embedding,
                    "index": index,
                }
                for index, embedding in enumerate(result.embeddings)
            ],
            "usage": result.usage.model_dump() if result.usage else None,
        }

    def preload(self, model_ids: list[str]) -> None:
        for model_id in model_ids:
            model = self._get_model(model_id, task="chat")
            if model.provider != "huggingface" or model.task != "chat":
                continue

            provider = self.providers["huggingface"]
            provider.manager.get(model)

    def _get_model(self, model_id: str, task: ModelTask) -> ModelDefinition:
        try:
            model = self.catalog.get(model_id)
        except UnknownModelError as error:
            raise GatewayError(
                str(error),
                status_code=404,
                error_type="not_found_error",
                details={"available_models": error.available_ids},
            ) from error

        if model.task != task:
            raise GatewayError(
                f"Model {model_id} has task {model.task}, expected {task}.",
                status_code=400,
                error_type="invalid_request_error",
            )

        return model


_service: GatewayService | None = None


def get_service(
    catalog_builder: Callable[..., ModelCatalog] = build_catalog,
) -> GatewayService:
    global _service

    from config import settings

    if _service is None:
        _service = GatewayService(
            catalog=catalog_builder(
                embedding_provider_model=settings.ollama_embed_model,
                embedding_dimensions=settings.ollama_embed_dimensions,
            ),
            ollama_url=settings.ollama_url,
            anthropic_api_key=settings.anthropic_api_key,
            openai_api_key=settings.openai_api_key or settings.open_ai_api_key,
            max_loaded_hf_models=settings.llm_max_loaded_hf_models,
        )

    return _service


def preload_configured_models(
    service_reader: Callable[[], GatewayService] = get_service,
) -> None:
    from config import settings

    model_ids = [
        model_id.strip()
        for model_id in settings.llm_preload_model_ids.split(",")
        if model_id.strip()
    ]

    if model_ids:
        service_reader().preload(model_ids)
