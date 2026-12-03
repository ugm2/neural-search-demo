# The React app
FROM node:24-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

# The API, which also serves the React app
FROM python:3.12-slim

WORKDIR /app

COPY ./requirements.txt /app/requirements.txt
COPY ./packages.txt /app/packages.txt

RUN apt-get update && xargs -r -a /app/packages.txt apt-get install -y --no-install-recommends && rm -rf /var/lib/apt/lists/*
# CPU-only torch: Spaces on cpu-basic have no GPU, and the CUDA wheels add gigabytes to the image.
RUN pip3 install --no-cache-dir --extra-index-url https://download.pytorch.org/whl/cpu -r /app/requirements.txt

# User
RUN useradd -m -u 1000 user
USER user
ENV HOME=/home/user
ENV PATH=$HOME/.local/bin:$PATH

WORKDIR $HOME/app
COPY --chown=user core core
COPY --chown=user scripts scripts
# The models go in the image rather than on the Space's disk, so that disk can't fill up
# Plain HTTP downloads: the Xet downloader buffers gigabytes in memory for the answer model and
# the build ran out of memory (3.4 GB peak with Xet, 0.75 GB without)
RUN PYTHONPATH=. HF_HUB_DISABLE_XET=1 python scripts/download_models.py
COPY --chown=user api api
COPY --chown=user --from=web /web/dist web/dist

EXPOSE 8501
CMD ["uvicorn", "api.main:app", "--host", "0.0.0.0", "--port", "8501"]
