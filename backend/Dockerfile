# syntax=docker/dockerfile:1
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    HF_HOME=/opt/hf-cache

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
      build-essential libpq-dev libgl1 libglib2.0-0 libgomp1 curl \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --index-url https://download.pytorch.org/whl/cpu torch torchvision \
    && pip install -r requirements.txt

COPY . .

# Pre-download the AI models into the image (/opt/hf-cache). At runtime HF_HOME points
# at the mounted cache volume; the entrypoint copies this baked cache into it once.
RUN python - <<'PY' || echo "model pre-download skipped (download at first run instead)"
import os
import open_clip
from sentence_transformers import SentenceTransformer
open_clip.create_model_and_transforms(os.environ.get("AI_IMAGE_MODEL", "MobileCLIP2-S0"),
                                      pretrained=os.environ.get("AI_IMAGE_PRETRAINED", "dfndr2b"))
SentenceTransformer(os.environ.get("AI_TEXT_MODEL",
                                   "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"))
PY

COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

EXPOSE 8000
ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
CMD ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
