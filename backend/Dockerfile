FROM python:3.11-slim

WORKDIR /app

# Install system deps for PDF parsing
RUN apt-get update && apt-get install -y \
    libpoppler-cpp-dev \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

RUN mkdir -p uploads

ENV PORT=5003
EXPOSE ${PORT}

# Production: use gunicorn with eventlet worker
CMD ["gunicorn", "--worker-class", "eventlet", "--workers", "1", "--bind", "0.0.0.0:5003", "--timeout", "120", "app:app"]
