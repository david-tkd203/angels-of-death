FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends libjpeg62-turbo zlib1g \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

RUN sed -i 's/\r$//' /app/entrypoint.sh \
    && chmod +x /app/entrypoint.sh \
    && addgroup --system aod \
    && adduser --system --ingroup aod aod \
    && mkdir -p /data /app/media /app/staticfiles \
    && chown -R aod:aod /app /data

USER aod

EXPOSE 8000

ENTRYPOINT ["/app/entrypoint.sh"]
