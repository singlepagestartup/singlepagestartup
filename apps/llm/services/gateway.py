from singlepage.service import (
    GatewayService,
    get_service as get_singlepage_service,
    preload_configured_models as preload_singlepage_configured_models,
)


def get_service() -> GatewayService:
    from startup.catalog import build_catalog

    return get_singlepage_service(catalog_builder=build_catalog)


def preload_configured_models() -> None:
    from startup.service import get_service

    preload_singlepage_configured_models(service_reader=get_service)
