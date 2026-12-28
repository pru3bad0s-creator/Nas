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
if [ ! -f /etc/samba/smb.conf.nas-video-backup ]; then cp /etc/samba/smb.conf /etc/samba/smb.conf.nas-video-backup; fi
cat > /etc/samba/smb.conf <<'EOF'
[global]
   server role = standalone server
   workgroup = WORKGROUP
   security = user
   map to guest = never
   server min protocol = SMB2
   server max protocol = SMB3
   disable netbios = yes
   smb ports = 445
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
echo "Define una contraseña SMB para nasuser:"
smbpasswd -a nasuser
testparm -s
systemctl enable --now smbd
systemctl restart smbd
echo "Samba habilitado. Recurso: \\IP_DEL_HOST\Videos"
echo "Configura NAS_DATA_DIR=/var/lib/nas-video en Deployments."
echo "Reinicia el proceso de Deployments para que tome el grupo nasvideo si corresponde."
