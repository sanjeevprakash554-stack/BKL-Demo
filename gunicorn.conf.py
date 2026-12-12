"""
Gunicorn WSGI configuration for BKL Association Flask backend.
Single worker + 4 threads keeps SQLite WAL writes and in-memory
session revocation / rate-limiting state consistent across requests.
"""

import os

bind = f"0.0.0.0:{os.getenv('PORT', '5000')}"
workers = 1
threads = int(os.getenv("GUNICORN_THREADS", "4"))
worker_class = "gthread"
timeout = 60
graceful_timeout = 30
keepalive = 5

accesslog = "-"
errorlog = "-"
loglevel = os.getenv("LOG_LEVEL", "info")

