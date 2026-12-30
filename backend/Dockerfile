FROM python:3.13-slim

ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /srv

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app

# /datos guarda la base de datos; docker-compose.yml monta ahí un volumen.
RUN useradd --system cafe && mkdir /datos && chown cafe /datos
USER cafe
ENV DATABASE_URL=sqlite:////datos/olor_a_cafe.db

EXPOSE 8000
# El puerto solo es accesible desde nginx, que escribe X-Forwarded-For con la IP
# real del cliente. Si se publica directamente, quitar --forwarded-allow-ips.
CMD ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--forwarded-allow-ips", "*"]
