"""
conftest.py —— 所有测试共用的 fixture(准备工作)放在这里,
pytest 会自动加载,测试文件里不用 import。
"""
import os

import pytest
import requests


@pytest.fixture(scope="session")
def base_url():
    """服务地址。默认测本地;想测线上就设环境变量 BASE_URL。"""
    return os.environ.get("BASE_URL", "http://localhost:3000").rstrip("/")


@pytest.fixture(scope="session")
def api_key():
    """家门钥匙。没设的话,和"钥匙"相关的测试会自动跳过。"""
    return os.environ.get("BUNNY_API_KEY", "")


@pytest.fixture(scope="session")
def session():
    """一个复用连接的 requests 会话,整个测试只开一次(scope=session)。"""
    with requests.Session() as s:
        yield s          # yield 前 = 准备,yield 后 = 收尾
