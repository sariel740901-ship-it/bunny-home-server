"""
Bunny Home 接口测试 —— 把平时手动检查的动作写成代码。

运行:  pytest tests -v
测线上: BASE_URL=https://你的地址 BUNNY_API_KEY=你的钥匙 pytest tests -v
"""
import pytest

TIMEOUT = 10  # 秒;请求超过这个时间就算失败


# ── 1. 冒烟测试: 服务活着吗? ─────────────────────
def test_health_ok(session, base_url):
    r = session.get(f"{base_url}/health", timeout=TIMEOUT)

    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["service"] == "Bunny Home"
    assert "timestamp" in body


def test_health_is_fast(session, base_url):
    r = session.get(f"{base_url}/health", timeout=TIMEOUT)
    assert r.elapsed.total_seconds() < 2, "健康检查响应超过 2 秒"


# ── 2. 首页能打开 ────────────────────────────────
def test_homepage_returns_html(session, base_url):
    r = session.get(f"{base_url}/", timeout=TIMEOUT)

    assert r.status_code == 200
    assert "text/html" in r.headers["Content-Type"]


# ── 3. 参数化: 每个页面都能打开 ─────────────────
@pytest.mark.parametrize("page", [
    "chat.html",
    "study.html",
    "moments.html",
    "house.html",
    "games.html",
    "starmap.html",
])
def test_static_pages_load(session, base_url, page):
    r = session.get(f"{base_url}/{page}", timeout=TIMEOUT)

    assert r.status_code == 200
    assert "text/html" in r.headers["Content-Type"]


def test_unknown_page_is_404(session, base_url):
    r = session.get(f"{base_url}/no-such-page.html", timeout=TIMEOUT)
    assert r.status_code == 404


# ── 4. 门禁: 没钥匙进不来,有钥匙才能进 ─────────
def test_api_without_key_is_401(session, base_url, api_key):
    if not api_key:
        pytest.skip("没设置 BUNNY_API_KEY,跳过门禁测试")

    r = session.get(f"{base_url}/api/stickers", timeout=TIMEOUT)

    assert r.status_code == 401
    assert r.json()["error"] == "key required"


def test_api_with_wrong_key_is_401(session, base_url, api_key):
    if not api_key:
        pytest.skip("没设置 BUNNY_API_KEY,跳过门禁测试")

    r = session.get(f"{base_url}/api/stickers",
                    headers={"x-api-key": "wrong-key"}, timeout=TIMEOUT)
    assert r.status_code == 401


# ── 5. 表情包接口 + 接口关联 ─────────────────────
def _auth(api_key):
    return {"x-api-key": api_key} if api_key else {}


def test_stickers_list_format(session, base_url, api_key):
    r = session.get(f"{base_url}/api/stickers",
                    headers=_auth(api_key), timeout=TIMEOUT)

    assert r.status_code == 200
    stickers = r.json()
    assert isinstance(stickers, list)
    assert len(stickers) > 0, "表情包列表是空的"
    for s in stickers:
        assert s["name"], "有表情没名字"
        assert s["url"].startswith("/stickers/")


def test_first_sticker_image_loads(session, base_url, api_key):
    # 第一个接口的返回值(url),交给第二个请求用 —— 这就是"接口关联"
    stickers = session.get(f"{base_url}/api/stickers",
                           headers=_auth(api_key), timeout=TIMEOUT).json()
    url = stickers[0]["url"]

    r = session.get(f"{base_url}{url}", timeout=TIMEOUT)

    assert r.status_code == 200
    assert r.headers["Content-Type"].startswith("image/")
