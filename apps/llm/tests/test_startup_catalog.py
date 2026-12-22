"""
BDD Suite: effective model catalog.

Given: apps/llm exposes project-specific model presets.
When: the startup catalog is built.
Then: current hosted and local model slugs map to provider model ids.
"""

import pathlib
import sys
import unittest
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

from singlepage import service as singlepage_service
from singlepage.catalog import ModelCatalog, ModelDefinition
from startup import catalog as startup_catalog, service as startup_service
from startup.catalog import build_catalog


class StartupCatalogTest(unittest.TestCase):
    def test_embedding_model_comes_from_gateway_environment(self):
        """
        BDD Scenario: environment-selected Ollama embedding model.

        Given: apps/llm is configured with Qwen3 Embedding 4B.
        When: the startup catalog is built.
        Then: the stable local embedding alias maps to that Ollama model at 768 dimensions.
        """
        catalog = build_catalog(
            embedding_provider_model="qwen3-embedding:4b",
            embedding_dimensions=768,
        )

        model = catalog.get("local/default-embedding")

        self.assertEqual(model.provider, "ollama")
        self.assertEqual(model.provider_model, "qwen3-embedding:4b")
        self.assertEqual(model.dimensions, 768)

    def test_openai_gpt_5_5_is_available(self):
        """
        BDD Scenario: OpenAI GPT-5.5 preset.

        Given: OpenAI GPT-5.5 is an official API model id.
        When: callers request the public SPS slug.
        Then: the catalog maps it to the OpenAI provider model.
        """
        catalog = build_catalog()

        model = catalog.get("openai/gpt-5-5")

        self.assertEqual(model.label, "OpenAI GPT-5.5")
        self.assertEqual(model.provider, "openai")
        self.assertEqual(model.provider_model, "gpt-5.5")
        self.assertEqual(model.task, "chat")

    def test_gateway_uses_project_catalog(self):
        """The effective gateway exposes a model supplied by the Startup catalog."""
        project_model = ModelDefinition(
            id="project/chat",
            label="Project model",
            provider="ollama",
            provider_model="project-chat",
            task="chat",
            local=True,
        )
        settings = SimpleNamespace(
            ollama_embed_model="qwen3-embedding:4b",
            ollama_embed_dimensions=768,
            ollama_url="http://ollama.test",
            anthropic_api_key="",
            openai_api_key="",
            open_ai_api_key="",
            llm_max_loaded_hf_models=1,
        )

        with (
            patch.dict(sys.modules, {"config": SimpleNamespace(settings=settings)}),
            patch.object(singlepage_service, "_service", None),
            patch.object(
                startup_catalog,
                "build_catalog",
                return_value=ModelCatalog([project_model]),
            ) as build_project_catalog,
        ):
            gateway = startup_service.get_service()

            self.assertEqual(
                gateway.get_model("project/chat")["provider_model"], "project-chat"
            )
            self.assertIs(gateway, startup_service.get_service())
            build_project_catalog.assert_called_once_with(
                embedding_provider_model="qwen3-embedding:4b",
                embedding_dimensions=768,
            )

    def test_preload_uses_project_service(self):
        """Configured preloads go through the project's effective service."""
        settings = SimpleNamespace(
            llm_preload_model_ids=" project/chat, ,project/other "
        )
        with (
            patch.dict(sys.modules, {"config": SimpleNamespace(settings=settings)}),
            patch.object(startup_service, "get_service") as get_project_service,
        ):
            startup_service.preload_configured_models()

            get_project_service.return_value.preload.assert_called_once_with(
                ["project/chat", "project/other"]
            )


if __name__ == "__main__":
    unittest.main()
