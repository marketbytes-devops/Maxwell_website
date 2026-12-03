import hashlib
import io
import json
import logging
import os
import re
import time
from collections import OrderedDict
from typing import Any
from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, UploadFile, status
from pydantic import BaseModel
from PIL import Image
from starlette.concurrency import run_in_threadpool

from app.auth import get_current_admin
from app.config import ROOT_DIR

logger = logging.getLogger("maxsel.ai_extractor")

_LAST_WORKING_MODEL: str | None = None
_EXTRACTION_CACHE: OrderedDict[str, dict] = OrderedDict()
_MAX_CACHE_ITEMS = 60


def _parse_key_list(raw: str | None) -> list[str]:
    if not raw:
        return []
    parts = re.split(r"[\s,;]+", raw.strip())
    return [p.strip() for p in parts if p.strip()]


def _get_active_gemini_keys(header_key: str | None = None, form_key: str | None = None) -> list[str]:
    keys: list[str] = []

    def _add_raw(val: str | None):
        for k in _parse_key_list(val):
            if k not in keys:
                keys.append(k)

    # 1. Header or form keys first (per-user browser key or explicit input)
    _add_raw(header_key)
    _add_raw(form_key)

    # 2. Environment variables (supports comma-separated pool: GEMINI_API_KEY=k1,k2,k3)
    _add_raw(os.getenv("GEMINI_API_KEY"))
    _add_raw(os.getenv("GOOGLE_API_KEY"))

    # 3. .env.local in workspace root
    env_local_path = ROOT_DIR / ".env.local"
    if env_local_path.exists():
        try:
            content = env_local_path.read_text(encoding="utf-8")
            for line in content.splitlines():
                line = line.strip()
                if line.startswith("GEMINI_API_KEY=") or line.startswith("GOOGLE_API_KEY="):
                    k = line.split("=", 1)[1].strip().strip('"').strip("'")
                    _add_raw(k)
        except Exception:
            pass

    return keys


def _get_active_gemini_key(header_key: str | None = None, form_key: str | None = None) -> str:
    keys = _get_active_gemini_keys(header_key=header_key, form_key=form_key)
    return keys[0] if keys else ""


def _discover_active_flash_models(client, exclude: set[str]) -> list[str]:
    """Query Gemini API for active generateContent flash/vision models if static candidates fail."""
    found: list[str] = []
    try:
        for m in client.models.list():
            name = (getattr(m, "name", "") or "").replace("models/", "")
            actions = getattr(m, "supported_actions", None) or []
            lower = name.lower()
            if (
                not name
                or name in exclude
                or "gemini" not in lower
                or any(skip in lower for skip in ("embedding", "imagen", "veo", "tts", "aqa", "robotics", "audio", "omni", "preview"))
            ):
                continue
            if actions and "generateContent" not in actions:
                continue
            if "flash" in lower:
                found.append(name)
        found.sort(reverse=True)
    except Exception as exc:
        logger.warning("Failed to list Gemini models dynamically: %s", exc)
    return found[:4]

router = APIRouter(prefix="/api/admin", tags=["admin-ai-extractor"])

EXTRACTION_SYSTEM_PROMPT = """You are an expert commercial kitchen, bakery, refrigeration, and foodservice equipment catalog specialist.
Analyze this specification sheet / technical table / brochure image.

Extract all equipment details into strict, valid JSON with this exact structure:
{
  "model_no": "Primary model number/identifier detected (e.g. Prodigy – Convex, Prodigy – Pro, F450GL23, BB-3D-GLS)",
  "name": "Product title/name (e.g. Prodigy – Convex, Prodigy – Pro, Western 300L Hard Top Deep Freezer)",
  "description": "If the sheet contains marketing copy, an introductory overview, category subtitle (e.g. 'Modular Electric Convection Ovens', 'Modular Proofing Cabinets'), or descriptive paragraphs explaining construction, features, and applications, extract the complete text here as formatted paragraphs. If the sheet is strictly a technical spec table with NO description paragraphs (like Western or Hoshizaki spec tables), return an empty string \"\". Do NOT hallucinate marketing text if absent.",
  "tags": "Comma-separated keywords (e.g. Convection Oven, Proofing Cabinet, Bakery Equipment, Stainless Steel)",
  "specs": [
    { "key": "Power", "value": "6.0 kW" },
    { "key": "Dimensions (W x D x H)", "value": "840 x 849 x 789 mm" },
    { "key": "Cavity Dimensions (W x D x H)", "value": "663 x 481 x 584 mm" },
    { "key": "Weight", "value": "91.0 kgs." },
    { "key": "Electricals", "value": "3-380V / 50Hz" }
  ],
  "all_models": [
    {
      "model_no": "Model name/number if multiple models appear in table columns (e.g. Prodigy – Convex, Prodigy – Deck)",
      "name": "Product title for this model",
      "description": "Description if model-specific",
      "specs": [
        { "key": "Parameter name", "value": "Value with unit" }
      ]
    }
  ]
}

Extraction Guidelines:
1. Model & Name:
   - Look for the product headline or 'Model :' field (e.g. 'Prodigy – Convex', 'Prodigy – Pro').
   - If both a product family title ('Prodigy – Convex') and subtitle ('Modular Electric Convection Ovens') are present, set `name` to the product title ('Prodigy – Convex') and include the subtitle and full body text in `description`.
   - If the image only has a model code in a table (e.g. 'F450GL23'), set both `model_no` and `name` to that code.
2. Description:
   - Extract the full textual narrative from the sheet if present (e.g. overview, key highlights, suitability for bakeries/cafes/restaurants).
   - If there is NO descriptive text (only tabular data), leave `description` as empty string `""`.
3. Specifications / Key Features:
   - Extract every key feature and specification row (e.g. Power, Weight, Dimensions (W x D x H), Cavity Dimensions (W x D x H), Electricals, Temperature, Trays, Gross Volume, Temperature Range, etc.).
   - Keep key names clean and natural as they appear on the sheet.
4. Multi-model tables:
   - If the image contains multiple models (e.g. multiple columns or side-by-side models), list each model in `all_models` with its specific specs.
5. Return pure, valid JSON ONLY without any markdown code fences or conversational text.
"""


def _save_key_to_local_env(key: str) -> None:
    env_local_path = ROOT_DIR / ".env.local"
    try:
        content = ""
        if env_local_path.exists():
            content = env_local_path.read_text(encoding="utf-8")

        if "GEMINI_API_KEY=" in content:
            new_content = re.sub(r"GEMINI_API_KEY=.*", f"GEMINI_API_KEY={key}", content)
        else:
            new_content = content + f"\nGEMINI_API_KEY={key}\n"

        env_local_path.write_text(new_content, encoding="utf-8")
        os.environ["GEMINI_API_KEY"] = key
    except Exception as e:
        print(f"Warning: Could not save GEMINI_API_KEY to .env.local: {e}")


@router.get("/ai-status")
def get_ai_status(current_user: dict = Depends(get_current_admin)):
    keys = _get_active_gemini_keys()
    key = keys[0] if keys else ""
    return {
        "configured": bool(key),
        "has_key": bool(key),
        "key_count": len(keys),
        "key_preview": f"{key[:4]}...{key[-4:]}" if len(key) >= 8 else None,
    }


@router.post("/set-gemini-key")
def set_gemini_key(
    payload: dict,
    current_user: dict = Depends(get_current_admin),
):
    key = (payload.get("key") or payload.get("api_key") or "").strip()
    if not key:
        raise HTTPException(status_code=400, detail="API key is required")

    _save_key_to_local_env(key)
    return {"success": True, "message": "Gemini API Key configured successfully."}


@router.post("/extract-specs")
async def extract_specs_from_image(
    file: UploadFile = File(...),
    gemini_key: str | None = Form(None),
    x_gemini_key: str | None = Header(None, alias="X-Gemini-Key"),
    current_user: dict = Depends(get_current_admin),
):
    api_keys = _get_active_gemini_keys(header_key=x_gemini_key, form_key=gemini_key)

    if not api_keys:
        return {
            "success": False,
            "requires_key": True,
            "error": "Gemini API Key is not configured. Please enter your Google Gemini API key to enable instant specification scanning.",
        }

    # Validate file type safely (content_type may be None on clipboard paste)
    content_type = (file.content_type or "").lower()
    if content_type and not (content_type.startswith("image/") or content_type == "application/octet-stream"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file must be an image (PNG, JPG, WEBP).",
        )

    image_bytes = await file.read()
    if not image_bytes:
        return {"success": False, "error": "Uploaded file is empty."}

    try:
        image = Image.open(io.BytesIO(image_bytes))
        # Convert RGBA/palette to RGB so JPEG encoding succeeds cleanly
        if image.mode not in ("RGB", "L"):
            image = image.convert("RGB")

        # Downsample high-res images to max 1600px dimension and encode as JPEG
        # Keeps OCR crisp while reducing payload to <300KB and speeding up extraction
        MAX_DIM = 1600
        if max(image.width, image.height) > MAX_DIM:
            image.thumbnail((MAX_DIM, MAX_DIM), Image.Resampling.LANCZOS)

        jpeg_buf = io.BytesIO()
        image.save(jpeg_buf, format="JPEG", quality=85, optimize=True)
        jpeg_bytes = jpeg_buf.getvalue()
    except Exception as e:
        return {"success": False, "error": f"Invalid image format: {e}"}

    # Return cached extraction immediately if the same image was scanned recently
    img_hash = hashlib.sha256(jpeg_bytes).hexdigest()
    cached_payload = _EXTRACTION_CACHE.get(img_hash)
    if cached_payload:
        logger.info("extract-specs cache hit hash=%s", img_hash[:12])
        _EXTRACTION_CACHE.move_to_end(img_hash)
        return {
            "success": True,
            "cached": True,
            "data": cached_payload,
            **cached_payload,
        }

    raw_text = ""
    try:
        try:
            from google import genai
            from google.genai import types
        except ImportError:
            return {
                "success": False,
                "error": "The google-genai library is not installed in the backend environment. Please run: docker compose up -d --build backend",
            }

        image_part = types.Part.from_bytes(data=jpeg_bytes, mime_type="image/jpeg")
        gen_config = types.GenerateContentConfig(response_mime_type="application/json")

        # Put active fast models first (gemini-3.5-flash-lite verified working in ~1.8s)
        base_models = ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-3.5-flash"]
        candidate_models = (
            [_LAST_WORKING_MODEL] + [m for m in base_models if m != _LAST_WORKING_MODEL]
            if _LAST_WORKING_MODEL
            else base_models
        )

        def _is_transient_err(err_str: str) -> bool:
            lower = err_str.lower()
            return any(
                token in lower
                for token in ("429", "503", "504", "unavailable", "deadline_exceeded", "timed out", "timeout")
            )

        def _try_model(client, key_idx: int, m_name: str, deadline: float):
            err = None
            for attempt in range(2):
                if time.perf_counter() >= deadline:
                    return None, err or TimeoutError("Overall extraction deadline reached")
                t0 = time.perf_counter()
                try:
                    logger.info(
                        "extract-specs calling key#%d model=%s attempt=%d img=%dx%d jpeg_kb=%.1f",
                        key_idx + 1,
                        m_name,
                        attempt + 1,
                        image.width,
                        image.height,
                        len(jpeg_bytes) / 1024.0,
                    )
                    resp = client.models.generate_content(
                        model=m_name,
                        contents=[image_part, EXTRACTION_SYSTEM_PROMPT],
                        config=gen_config,
                    )
                    if resp and resp.text:
                        logger.info(
                            "extract-specs success key#%d model=%s elapsed=%.2fs chars=%d",
                            key_idx + 1,
                            m_name,
                            time.perf_counter() - t0,
                            len(resp.text),
                        )
                        return resp, None
                except Exception as exc:
                    err = exc
                    err_str = str(exc)
                    logger.warning(
                        "extract-specs failed key#%d model=%s attempt=%d elapsed=%.2fs err=%s",
                        key_idx + 1,
                        m_name,
                        attempt + 1,
                        time.perf_counter() - t0,
                        err_str,
                    )
                    # Only retry on same model if we have plenty of budget left before Nginx's 60s limit
                    if _is_transient_err(err_str) and attempt == 0 and (deadline - time.perf_counter()) > 12.0:
                        time.sleep(0.8)
                        continue
                    break
            return None, err

        def _call_gemini_sync():
            global _LAST_WORKING_MODEL
            # Keep total wall time under ~44s so Nginx's 60s proxy_read_timeout never returns HTML 504/502
            deadline = time.perf_counter() + 42.0
            err = None
            for key_idx, active_key in enumerate(api_keys):
                if time.perf_counter() >= deadline:
                    break
                client = genai.Client(
                    api_key=active_key,
                    http_options=types.HttpOptions(timeout=22000),
                )
                for m_name in candidate_models:
                    if time.perf_counter() >= deadline:
                        break
                    resp, err = _try_model(client, key_idx, m_name, deadline)
                    if resp and resp.text:
                        _LAST_WORKING_MODEL = m_name
                        return resp, None

                # Dynamic fallback on this key only if time budget remains
                if (deadline - time.perf_counter()) > 8.0:
                    discovered = _discover_active_flash_models(client, set(candidate_models))
                    for m_name in discovered:
                        if time.perf_counter() >= deadline:
                            break
                        resp, err = _try_model(client, key_idx, m_name, deadline)
                        if resp and resp.text:
                            _LAST_WORKING_MODEL = m_name
                            return resp, None

            return None, err

        response, last_err = await run_in_threadpool(_call_gemini_sync)

        if not response or not response.text:
            err_str = str(last_err or "")
            if "RESOURCE_EXHAUSTED" in err_str or "429" in err_str:
                return {
                    "success": False,
                    "error": "Gemini API rate limit reached (requests per minute limit). Please wait 20 seconds, add another free API key, or use Paste Spec Text.",
                }
            if "504" in err_str or "DEADLINE_EXCEEDED" in err_str or "timed out" in err_str.lower():
                return {
                    "success": False,
                    "error": "Google Gemini timed out processing this image (504). Please try again in 10 seconds, crop closer to the table, or use Paste Spec Text.",
                }
            if "503" in err_str or "UNAVAILABLE" in err_str or "high demand" in err_str.lower():
                return {
                    "success": False,
                    "error": "Google Gemini servers are momentarily experiencing high traffic. Please wait 10 seconds and try again, or use Paste Spec Text.",
                }
            return {
                "success": False,
                "error": f"AI extraction error: {err_str or 'No response received from Gemini'}",
            }

        raw_text = (response.text or "").strip()
        # Clean any accidental markdown code fences
        cleaned = re.sub(r"^```(?:json)?\s*", "", raw_text, flags=re.MULTILINE)
        cleaned = re.sub(r"\s*```$", "", cleaned, flags=re.MULTILINE).strip()

        data = json.loads(cleaned)

        # Normalize specs array
        specs = data.get("specs", [])
        if not isinstance(specs, list):
            specs = []

        all_models = data.get("all_models", [])
        if not isinstance(all_models, list):
            all_models = []

        # Normalize tags
        tags_val = data.get("tags", "")
        if isinstance(tags_val, list):
            tags_val = ", ".join(str(t) for t in tags_val)
        elif not isinstance(tags_val, str):
            tags_val = str(tags_val or "")

        result_payload = {
            "model_no": str(data.get("model_no") or "").strip(),
            "name": str(data.get("name") or "").strip(),
            "description": str(data.get("description") or "").strip(),
            "tags": tags_val.strip(),
            "specs": specs,
            "all_models": all_models,
            "raw_detected": len(specs),
        }

        # Cache successful extraction by image hash
        _EXTRACTION_CACHE[img_hash] = result_payload
        if len(_EXTRACTION_CACHE) > _MAX_CACHE_ITEMS:
            _EXTRACTION_CACHE.popitem(last=False)

        # Ensure active key is persisted if passed in request
        if gemini_key:
            _save_key_to_local_env(gemini_key)

        return {
            "success": True,
            "data": result_payload,
            **result_payload,
        }

    except json.JSONDecodeError:
        return {
            "success": False,
            "error": "Could not parse JSON from table scan. Please try a clearer screenshot of the table.",
            "raw": raw_text,
        }
    except Exception as e:
        err_msg = str(e)
        if "API_KEY_INVALID" in err_msg or "403" in err_msg or "unauthenticated" in err_msg.lower():
            return {
                "success": False,
                "requires_key": True,
                "error": "The provided Gemini API Key was invalid or expired. Please check your key at Google AI Studio.",
            }
        return {
            "success": False,
            "error": f"AI Table Scan Error: {err_msg}",
        }
