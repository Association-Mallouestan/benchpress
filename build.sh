#!/usr/bin/env bash
set -euo pipefail

BENCHPRESS_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
IMAGE_NAME="${IMAGE_NAME:-benchpress}"

docker build \
  --file "$BENCHPRESS_DIR/Dockerfile" \
  --tag "$IMAGE_NAME" \
  "$BENCHPRESS_DIR"
