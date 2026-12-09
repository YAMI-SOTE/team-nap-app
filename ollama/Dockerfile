# CPU-only Ollama — see docs/deployment/docker-images.md.
#
# The official image (~4.9GB) ships NVIDIA CUDA v12/v13 and Jetson
# libraries (~3.7GB) in /usr/lib/ollama/cuda_*. Our servers have no GPU,
# so Ollama never loads them. This copies the same binary and CPU
# runners onto plain Ubuntu without those folders.
#
# `latest` is cached after the first build; to pick up a new Ollama
# release run `docker compose build --pull ollama`.
# Need a GPU later? Point compose back at `image: ollama/ollama:latest`.
FROM ollama/ollama:latest AS upstream
RUN rm -rf /usr/lib/ollama/cuda_*

FROM ubuntu:24.04
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates \
 && rm -rf /var/lib/apt/lists/*
COPY --from=upstream /usr/bin/ollama /usr/bin/ollama
COPY --from=upstream /usr/lib/ollama /usr/lib/ollama
ENV OLLAMA_HOST=0.0.0.0:11434
EXPOSE 11434
ENTRYPOINT ["/usr/bin/ollama"]
CMD ["serve"]
