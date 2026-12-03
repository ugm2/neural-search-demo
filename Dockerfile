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

WORKDIR $HOME
RUN mkdir app
WORKDIR $HOME/app
COPY --chown=user . $HOME/app

EXPOSE 8501
CMD ["streamlit", "run", "app.py"]
