from urllib.request import ProxyHandler, build_opener

from seeds import config


def fetch_bytes(url):
    handlers = [ProxyHandler({"https": config.PROXY})] if config.PROXY else []
    with build_opener(*handlers).open(url, timeout=config.TIMEOUT) as response:
        return response.read()
