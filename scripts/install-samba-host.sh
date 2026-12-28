#!/usr/bin/env bash
set -euo pipefail
RUNTIME_USER="${1:-}"
if [[ -z "$RUNTIME_USER" ]] || ! id "$RUNTIME_USER" >/dev/null 2>&1; then
  echo "Uso: sudo bash scripts/install-samba-host.sh <usuario-runtime-node>" >&2
  echo "Indica el usuario Linux real que ejecuta Node.js en HomeDroid Deployments." >&2
  exit 2
fi
apt-get update
DEBIAN_FRONTEND=noninteractive apt-get install -y samba
getent group nas-users >/dev/null || groupadd --system nas-users
usermod -aG nas-users "$RUNTIME_USER"
install -d -o root -g nas-users -m 2770 /var/lib/nas-video
install -d -o root -g root -m 0755 /usr/local/lib/nas-video
install -m 0755 "$(dirname "$0")/nas-smb-user.js" /usr/local/lib/nas-video/nas-smb-user.js
cat >/etc/samba/smb.conf <<'SMBCONF'
[global]
   workgroup = WORKGROUP
   server role = standalone server
   security = user
   map to guest = never
   server min protocol = SMB2
   server max protocol = SMB3
   smb ports = 445
   log file = /var/log/samba/log.%m
   max log size = 1000

[HOMEDROID_NAS]
   path = /var/lib/nas-video/share
   browseable = yes
   read only = no
   guest ok = no
   valid users = @nas-users
   force group = nas-users
   create mask = 0660
   directory mask = 2770
   follow symlinks = yes
   wide links = yes
   unix extensions = no
SMBCONF
printf '%s ALL=(root) NOPASSWD: /usr/bin/node /usr/local/lib/nas-video/nas-smb-user.js\n' "$RUNTIME_USER" >/etc/sudoers.d/nas-smb-user
chmod 0440 /etc/sudoers.d/nas-smb-user
visudo -cf /etc/sudoers.d/nas-smb-user
testparm -s >/dev/null
systemctl enable --now smbd
systemctl restart smbd
echo "Samba configurado. Recurso: \\\\HOST\\HOMEDROID_NAS (TCP 445)."
echo "Reinicia Node.js para aplicar el grupo nas-users al proceso."
echo "Restringe TCP 445 a tu LAN en el firewall; nunca lo publiques en Internet."
