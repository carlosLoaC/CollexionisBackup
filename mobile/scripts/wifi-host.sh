# shellcheck shell=bash
# wifi-host.sh — Detecta la IP del host alcanzable por el dispositivo de desarrollo
# y valida que phone+host estén en la misma subred /24.
#
# Uso:
#   source ./scripts/wifi-host.sh
#   export REACT_NATIVE_PACKAGER_HOSTNAME="$(detect_wifi_host)"
#
# Política: fail-fast. Si no hay IP válida o el phone no está en la misma red,
# imprime instrucciones y sale con código != 0.

detect_wifi_host() {
  local host_ips phone_ip phone_subnet host_ip
  # Recolecta IPs no-loopback, no-docker, no-veth, no-bridge.
  host_ips=$(ip -4 -o addr show 2>/dev/null \
    | awk '{print $2, $4}' \
    | grep -Ev '^(lo|docker|br-|veth|virbr) ' \
    | awk -F'[ /]' '{print $2}')

  if [ -z "${host_ips}" ]; then
    echo "[wifi-host] ERROR: no se encontró ninguna IP de red en este host." >&2
    return 1
  fi

  # Si adb está disponible y hay un device, usa la IP del phone para elegir la
  # interfaz del host que comparte subred /24 con el dispositivo.
  if command -v adb >/dev/null 2>&1; then
    phone_ip=$(adb shell ip -4 addr show wlan0 2>/dev/null \
      | awk '/inet /{print $2}' | awk -F'/' '{print $1}' | head -n1)
    if [ -n "${phone_ip}" ]; then
      phone_subnet=$(echo "${phone_ip}" | awk -F'.' '{print $1"."$2"."$3}')
      for host_ip in ${host_ips}; do
        case "${host_ip}" in
          "${phone_subnet}".*)
            echo "${host_ip}"
            return 0
            ;;
        esac
      done
      echo "[wifi-host] ERROR: el dispositivo está en ${phone_ip} pero ninguna interfaz del host comparte la subred ${phone_subnet}.0/24." >&2
      echo "[wifi-host] IPs del host detectadas: ${host_ips}" >&2
      echo "[wifi-host] Conecta el teléfono a la misma red Wi-Fi que el PC y reintenta." >&2
      return 2
    fi
    echo "[wifi-host] AVISO: no se pudo leer la IP Wi-Fi del dispositivo (¿Wi-Fi apagado o sin permisos adb?)." >&2
  fi

  # Fallback: primera IP que no sea de docker/loopback.
  host_ip=$(echo "${host_ips}" | head -n1)
  if [ -z "${host_ip}" ]; then
    echo "[wifi-host] ERROR: no se pudo determinar la IP del host." >&2
    return 1
  fi
  echo "${host_ip}"
}
