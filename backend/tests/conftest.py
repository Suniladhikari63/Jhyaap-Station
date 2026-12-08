import os
import secrets


os.environ["APP_ENV"] = "development"
os.environ.setdefault("SECRET_KEY", secrets.token_hex(32))
os.environ.setdefault("BACKEND_API_KEY", secrets.token_hex(32))
os.environ["REDIS_URL"] = "memory://"
