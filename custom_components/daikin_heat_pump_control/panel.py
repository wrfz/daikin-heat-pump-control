"""Frontend module, card and sidebar panel."""

from functools import partial
import hashlib
from pathlib import Path
from typing import Any, Final

import probatio

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.core import HomeAssistant
from homeassistant.loader import async_get_integration

from .const import (
    CONF_SHOW_DEBUG_PANEL,
    CONF_SHOW_PANEL,
    DEBUG_PANEL_ELEMENT,
    DEBUG_PANEL_ICON,
    DEBUG_PANEL_TITLE,
    DEBUG_PANEL_URL_PATH,
    DOMAIN,
    FRONTEND_MODULE,
    FRONTEND_URL,
    PANEL_ELEMENT,
    PANEL_ICON,
    PANEL_URL_PATH,
)
from .runtime import DaikinConfigEntry

FRONTEND_DIR: Final = Path(__file__).parent / "frontend"

# Sidebar titles by system language; Home Assistant does not translate the
# title of a custom panel per user.
PANEL_TITLES: Final[dict[str, str]] = {
    "de": "Wärmepumpe",
    "en": "Heat pump",
    "fr": "Pompe à chaleur",
    "it": "Pompa di calore",
}

LAYOUTS: Final = ("auto", "light", "dark", "petrol")

# Version of the frontend files since the start of Home Assistant (key in hass.data).
DATA_FRONTEND_VERSION: Final = f"{DOMAIN}_frontend_version"

_COLOR = probatio.All(
    [probatio.All(int, probatio.Range(min=0, max=255))],
    probatio.Length(min=3, max=3),
)
_PERCENT = probatio.All(probatio.Coerce(float), probatio.Range(min=0, max=100))

# Appearance of the dashboard, shared by the card configuration and the panel.
APPEARANCE_SCHEMA: Final = probatio.Schema(
    {
        probatio.Optional("layout"): probatio.In(LAYOUTS),
        probatio.Optional("animations"): bool,
        probatio.Optional("background"): {
            probatio.Optional("show"): bool,
            probatio.Optional("color"): _COLOR,
            probatio.Optional("opacity"): _PERCENT,
        },
        probatio.Optional("box"): {
            probatio.Optional("fill"): _COLOR,
            probatio.Optional("fill_opacity"): _PERCENT,
            probatio.Optional("border"): _COLOR,
            probatio.Optional("border_opacity"): _PERCENT,
        },
        probatio.Optional("text"): {
            probatio.Optional("value_color"): _COLOR,
            probatio.Optional("label_color"): _COLOR,
        },
    }
)


def panel_title(language: str) -> str:
    """Return the sidebar title for a language such as `de` or `de-CH`."""
    return PANEL_TITLES.get(
        language.split("-", maxsplit=1)[0].lower(), PANEL_TITLES["en"]
    )


def _content_hash() -> str:
    """Return a short hash over all frontend files."""
    digest = hashlib.sha256()
    for path in sorted(FRONTEND_DIR.iterdir()):
        if path.is_file():
            digest.update(path.name.encode())
            digest.update(path.read_bytes())
    return digest.hexdigest()[:12]


async def async_frontend_version(hass: HomeAssistant) -> str:
    """Return the version of the frontend files: integration version and hash.

    Taken once per start of Home Assistant: the pages load the module with it
    until the next start, also when the files change in between.
    """
    if (version := hass.data.get(DATA_FRONTEND_VERSION)) is None:
        integration = await async_get_integration(hass, DOMAIN)
        content = await hass.async_add_executor_job(_content_hash)
        version = hass.data[DATA_FRONTEND_VERSION] = f"{integration.version}-{content}"
    return str(version)


def frontend_version(hass: HomeAssistant) -> str | None:
    """Return the version of the frontend files, None before the setup."""
    version = hass.data.get(DATA_FRONTEND_VERSION)
    return None if version is None else str(version)


async def async_module_url(hass: HomeAssistant) -> str:
    """Return the URL of the module.

    The files are served with long cache headers, and the module loads the
    layouts with its own query string. The query holds a hash of the files, so
    a browser loads changed layouts even when the version stays the same. A
    page still running an older module sees the difference to `frontend` of
    the WebSocket answers and offers a reload.
    """
    return f"{FRONTEND_URL}/{FRONTEND_MODULE}?v={await async_frontend_version(hass)}"


async def async_setup_frontend(hass: HomeAssistant) -> None:
    """Serve the frontend files and load the module on every page."""
    await hass.http.async_register_static_paths(
        [StaticPathConfig(FRONTEND_URL, str(FRONTEND_DIR), cache_headers=True)]
    )
    frontend.add_extra_js_url(hass, await async_module_url(hass))


async def async_register_panel(hass: HomeAssistant, entry: DaikinConfigEntry) -> None:
    """Add the panels to the sidebar that are switched on.

    The dashboard panel is on by default, the debug panel (admins only) off.
    """
    module_url = await async_module_url(hass)
    config: dict[str, Any] = {"entry_id": entry.entry_id}
    panels: list[tuple[str, str, str, str, bool]] = []
    if entry.options.get(CONF_SHOW_PANEL, True):
        panels.append(
            (
                PANEL_URL_PATH,
                PANEL_ELEMENT,
                panel_title(hass.config.language),
                PANEL_ICON,
                False,
            )
        )
    if entry.options.get(CONF_SHOW_DEBUG_PANEL, False):
        panels.append(
            (
                DEBUG_PANEL_URL_PATH,
                DEBUG_PANEL_ELEMENT,
                DEBUG_PANEL_TITLE,
                DEBUG_PANEL_ICON,
                True,
            )
        )
    for url_path, element, title, icon, require_admin in panels:
        await panel_custom.async_register_panel(
            hass,
            frontend_url_path=url_path,
            webcomponent_name=element,
            sidebar_title=title,
            sidebar_icon=icon,
            module_url=module_url,
            config=config,
            require_admin=require_admin,
        )
        entry.async_on_unload(partial(_remove_panel, hass, url_path))


def _remove_panel(hass: HomeAssistant, url_path: str) -> None:
    frontend.async_remove_panel(hass, url_path, warn_if_unknown=False)
