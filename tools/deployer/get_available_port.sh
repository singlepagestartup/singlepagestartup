#!/usr/bin/env bash

# Probe the published IPv4 port even on minimal images without netcat.
is_local_port_open() {
  ( : <>"/dev/tcp/127.0.0.1/$1" ) 2>/dev/null
}

get_available_port() {
  local port="$1"
  while [ "$port" -le 65535 ]; do
    if ! is_local_port_open "$port"; then
      printf '%s\n' "$port"
      return 0
    fi
    port=$((port + 1))
  done
  echo "No available local port from $1 through 65535." >&2
  return 1
}
