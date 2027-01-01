"""Publish to TikTok, Instagram Reels, Facebook, etc. through Upload-Post (upload-post.com).

Upload-Post's apps are already approved by TikTok/Meta, so posts go out public
without us passing their app reviews. Needs the secret UPLOAD_POST_API_KEY and,
in config.yaml, the Upload-Post profile name and the platforms to post to.
"""
import requests

from .common import env, log, redact

API = "https://api.upload-post.com/api/upload"


def configured(cfg):
    up = cfg.get("uploadpost") or {}
    return bool(up.get("enabled") and up.get("user") and up.get("platforms") and env("UPLOAD_POST_API_KEY"))


def upload(path, caption, cfg):
    up = cfg["uploadpost"]
    data = [("user", up["user"]), ("title", caption[:2200])]
    data += [("platform[]", p) for p in up["platforms"]]
    with open(path, "rb") as f:
        r = requests.post(API, headers={"Authorization": f"Apikey {env('UPLOAD_POST_API_KEY')}"},
                          data=data, files={"video": ("short.mp4", f, "video/mp4")}, timeout=600)
    try:
        body = r.json()
    except ValueError:
        body = {"raw": r.text[:300]}
    if r.status_code >= 400 or body.get("success") is False:
        raise RuntimeError(redact(f"Upload-Post {r.status_code}: {str(body)[:300]}"))
    log("Upload-Post OK:", redact(str(body)[:300]))
    results = body.get("results") or {}
    ok = [p for p in up["platforms"] if (results.get(p) or {}).get("success", True)]
    return "publicado em " + ", ".join(ok)
