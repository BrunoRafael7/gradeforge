#!/bin/sh
set -e
python manage.py seed
exec gunicorn config.wsgi:application --bind 0.0.0.0:8000 --workers ${GUNICORN_WORKERS:-3} --threads 4 --timeout 300 --access-logfile -
