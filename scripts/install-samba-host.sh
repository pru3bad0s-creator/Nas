#!/bin/sh
# Ejecutar una sola vez en el HOST Linux de la LAN, no dentro de un contenedor.
set -eu
if [ "$(id -u)" -ne 0 ]; then echo "Ejecutar con sudo: sudo sh scripts/install-samba-host.sh"; exit 1; fi
if ! command -v apt-get >/dev/null 2>&1; then echo "Este instalador requiere Debian/Ubuntu con apt."; exit 1; fi
apt-get update
DEBIAN_FRONTEND=noninteractive apt-get install -y samba
getent group nasvideo >/dev/null 2>&1 || groupadd --system nasvideo
id nasuser >/dev/null 2>&1 || useradd --system --no-create-home --gid nasvideo --shell /usr/sbin/nologin nasuser
usermod -aG nasvideo nasuser
if [ -n "${SUDO_USER:-}" ] && [ "$SUDO_USER" != "root" ]; then usermod -aG nasvideo "$SUDO_USER"; fi
install -d -o nasuser -g nasvideo -m 2770 /var/lib/nas-video/videos
if grep -q '^\[Videos\]' /etc/samba/smb.conf; then
  echo "Ya existe un recurso [Videos] en smb.conf. No se modifica para evitar sobrescribir tu configuración."
  exit 1
fi
cat >> /etc/samba/smb.conf <<'EOF'

[Videos]
   path = /var/lib/nas-video/videos
   browseable = yes
   read only = no
   guest ok = no
   valid users = nasuser
   force user = nasuser
   force group = nasvideo
   create mask = 0660
   directory mask = 2770
EOF
# Ajustes SMB2/SMB3 sin eliminar otras opciones del host.
if ! grep -q '^   server min protocol' /etc/samba/smb.conf; then
  sed -i '/^\[global\]/a\   server min protocol = SMB2\n   server max protocol = SMB3\n   map to guest = never' /etc/samba/smb.conf
fi
echo "Define una contraseña SMB para nasuser:"
smbpasswd -a nasuser
testparm -s
systemctl enable --now smbd
systemctl restart smbd
echo "Samba habilitado. Recurso: \\IP_DEL_HOST\Videos"
echo "Configura NAS_DATA_DIR=/var/lib/nas-video en Deployments."
echo "Reinicia el proceso de Deployments para que tome el grupo nasvideo si corresponde."
