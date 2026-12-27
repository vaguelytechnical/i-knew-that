#!/bin/bash
# Builds buzz-quiz-stick.img: a ready-to-write USB stick image of the quiz stick (Alpine Linux,
# running from memory). Run on a Linux PC with internet, as root:
#     bash build-image.sh WORKDIR [WIFI_PASSWORD]
# Needs: curl, bsdtar, mtools, dosfstools, syslinux, fdisk (sfdisk), xz, openssl.
# WORKDIR gets the Alpine download, the packages and the finished image.
set -euo pipefail

WORK=$(realpath "${1:?usage: build-image.sh WORKDIR [WIFI_PASSWORD]}")
WIFI_PASS=${2:-buzz-$(shuf -i 1000-9999 -n 1)}
WIFI_NAME="I Knew That!"
VER=3.25.1                                   # Alpine release
BRANCH=v${VER%.*}
MIRROR=https://dl-cdn.alpinelinux.org/alpine
HERE=$(cd "$(dirname "$0")" && pwd)
GAME_SRC=$(dirname "$HERE")                  # the game folder this script is in
QUIZZES=${BUZZ_QUIZZES:-$GAME_SRC/quizzes}   # which quizzes go on the stick
NODE_MODULES=${BUZZ_NODE_MODULES:-$GAME_SRC/node_modules}
PART_MB=3600                                 # FAT32 partition: fits a 4 GB stick, leaves room for music
# Optional: a newer kernel than the download's (update-kernel -M output with boot/), the public key its
# modloop is signed with, and extra drivers built for that kernel (*.ko)
KERNEL_DIR=${BUZZ_KERNEL_DIR:-}
MODLOOP_PUBKEY=${BUZZ_MODLOOP_PUBKEY:-}
DRIVERS_DIR=${BUZZ_DRIVERS_DIR:-$HERE/drivers}
LABEL=BUZZQUIZ
AP_IP=192.168.4.1
PKGS="alpine-base eudev udev-init-scripts udev-init-scripts-openrc nodejs cage wlr-randr chromium mesa-dri-gallium mesa-egl
  mesa-gbm seatd seatd-openrc font-dejavu font-noto-emoji dbus pipewire pipewire-pulse wireplumber pulseaudio-utils
  alsa-ucm-conf hostapd hostapd-openrc dnsmasq dnsmasq-openrc iw wireless-regdb libusb eudev-libs agetty doas rsync unzip"

mkdir -p "$WORK" && cd "$WORK"
step() { printf '\n== %s\n' "$*"; }

step "Alpine $VER download"
ISO=alpine-standard-$VER-x86_64.iso
[ -f "$ISO" ] || curl -fsSLO "$MIRROR/$BRANCH/releases/x86_64/$ISO"
rm -rf iso && mkdir iso && bsdtar -xf "$ISO" -C iso && chmod -R u+w iso

step "Package installer (signature checked against Alpine's keys)"
if [ ! -x apktool/sbin/apk.static ]; then
  curl -fsSL -o idx.tar.gz "$MIRROR/$BRANCH/main/x86_64/APKINDEX.tar.gz"
  mkdir -p idx && tar xzf idx.tar.gz -C idx 2>/dev/null || true
  v=$(awk '/^P:apk-tools-static$/{f=1} f&&/^V:/{print substr($0,3); exit}' idx/APKINDEX)
  curl -fsSL -o apk-tools-static.apk "$MIRROR/$BRANCH/main/x86_64/apk-tools-static-$v.apk"
  mkdir -p apktool && tar xzf apk-tools-static.apk -C apktool 2>/dev/null || true
fi
KEYS=$WORK/keys
mkdir -p "$KEYS"
# Alpine's public keys come in the download (the alpine-keys package); use the real key files from it
if [ ! -s "$KEYS/alpine-devel@lists.alpinelinux.org-6165ee59.rsa.pub" ]; then
  rm -rf kp && mkdir -p kp && tar xzf iso/apks/x86_64/alpine-keys-*.apk -C kp 2>/dev/null || true
  find kp -name '*.rsa.pub' -type f -size +300c -path '*x86_64*' -exec cp {} "$KEYS/" \;
  [ -s "$KEYS/alpine-devel@lists.alpinelinux.org-6165ee59.rsa.pub" ] || find kp -name '*.rsa.pub' -type f -size +300c -exec cp {} "$KEYS/" \;
fi
for s in apktool/sbin/apk.static.SIGN.RSA.sha256.*.pub; do
  openssl dgst -sha256 -verify "$KEYS/${s##*sha256.}" -signature "$s" apktool/sbin/apk.static
done
APK=$WORK/apktool/sbin/apk.static

step "Installing the packages (and keeping copies for the stick)"
rm -rf root && mkdir -p root/etc/apk/keys cache
cp "$KEYS"/*.pub root/etc/apk/keys/
printf '%s/%s/main\n%s/%s/community\n' "$MIRROR" "$BRANCH" "$MIRROR" "$BRANCH" > root/etc/apk/repositories
# shellcheck disable=SC2086
$APK --root "$WORK/root" --initdb --cache-dir "$WORK/cache" --update-cache add $PKGS
mkdir -p km && $APK --root "$WORK/root" fetch -o "$WORK/km" kbd-bkeymaps >/dev/null && mkdir -p km/x && tar xzf km/kbd-bkeymaps-*.apk -C km/x 2>/dev/null || true

step "Settings (these go in the stick's buzzquiz.apkovl.tar.gz)"
E=root/etc
echo buzzquiz > $E/hostname
printf '127.0.0.1\tbuzzquiz localhost\n::1\t\tlocalhost\n' > $E/hosts
ln -sfn /media/buzz/cache $E/apk/cache
sed -i '/^LBU_MEDIA=/d' $E/lbu/lbu.conf; echo "LBU_MEDIA=buzz" >> $E/lbu/lbu.conf
cat > $E/fstab <<EOF
tmpfs	/	tmpfs	rw,size=75%	0 0
LABEL=$LABEL	/media/buzz	vfat	noauto,ro	0 0
EOF
cat > $E/network/interfaces <<EOF
auto lo
iface lo inet loopback

auto wlan0
iface wlan0 inet static
	address $AP_IP
	netmask 255.255.255.0
EOF
cat > $E/hostapd/hostapd.conf <<EOF
# I Knew That! stick: the PC's own Wi-Fi (host panel > Settings > This unit changes the name and password)
interface=wlan0
driver=nl80211
ssid=$WIFI_NAME
utf8_ssid=1
country_code=GB
hw_mode=g
channel=6
ieee80211n=1
wmm_enabled=1
auth_algs=1
wpa=2
wpa_key_mgmt=WPA-PSK
rsn_pairwise=CCMP
wpa_passphrase=$WIFI_PASS
EOF
chmod 0600 $E/hostapd/hostapd.conf
cat > $E/dnsmasq.conf <<EOF
# I Knew That! stick: hands out addresses to phones and tablets on the PC's own Wi-Fi (wlan0)
interface=wlan0
bind-dynamic
dhcp-range=192.168.4.10,192.168.4.250,255.255.255.0,12h
dhcp-authoritative
EOF
cat > $E/local.d/buzz-network.start <<'EOF'
#!/bin/sh
# I Knew That! stick: internet through the network cable whenever one is plugged in (never holds up start-up)
ip link set eth0 up 2>/dev/null
udhcpc -b -S -i eth0 -p /run/udhcpc.buzz.pid >/dev/null 2>&1
EOF
chmod 0755 $E/local.d/buzz-network.start
sed -i -E 's#^tty1::respawn:.*#tty1::respawn:/sbin/agetty --autologin buzz --noclear tty1 linux#' $E/inittab
cat > $E/profile.d/buzz-kiosk.sh <<'EOF'
# I Knew That! stick: the first screen shows the audience display
if [ "$(id -un)" = buzz ] && [ "$(tty)" = /dev/tty1 ] && [ -z "${WAYLAND_DISPLAY:-}" ]; then
  exec /etc/buzz-quiz/kiosk
fi
EOF
mkdir -p $E/sysctl.d $E/udev/rules.d $E/acpi/PWRF $E/buzz-quiz $E/keymap
echo 'net.ipv4.ip_unprivileged_port_start=80' > $E/sysctl.d/buzz-quiz.conf
cat > $E/udev/rules.d/70-buzz-quiz.rules <<'EOF'
# Sony Buzz! dongles (wired and wireless)
SUBSYSTEM=="hidraw", ATTRS{idVendor}=="054c", ATTRS{idProduct}=="0002|1000", MODE="0666"
SUBSYSTEM=="usb", ATTRS{idVendor}=="054c", ATTRS{idProduct}=="0002|1000", MODE="0666"
EOF
DOAS=$E/doas.conf; [ -d $E/doas.d ] && DOAS=$E/doas.d/buzz-quiz.conf
cat >> $DOAS <<'EOF'
# I Knew That! stick: the host panel's Restart PC, Shut down PC, saving and Wi-Fi buttons (nothing else)
permit nopass buzz as root cmd /sbin/poweroff
permit nopass buzz as root cmd /sbin/reboot
permit nopass buzz as root cmd /etc/buzz-quiz/save
permit nopass buzz as root cmd /etc/buzz-quiz/set-wifi
EOF
chmod 0400 $DOAS
printf '#!/bin/sh\npoweroff\n' > $E/acpi/PWRF/00000080; chmod 0755 $E/acpi/PWRF/00000080
printf 'MEDIA=/media/buzz\nGAME=/opt/buzz-quiz\n' > $E/buzz-quiz/buzz.conf
for f in kiosk kiosk-session load save set-wifi wifi-watch report; do install -m 0755 "$HERE/files/$f" $E/buzz-quiz/$f; done
install -m 0755 "$HERE/files/buzz-firmware.initd" $E/init.d/buzz-firmware
install -m 0755 "$HERE/files/buzz-wifi-config.initd" $E/init.d/buzz-wifi-config
install -m 0755 "$HERE/files/buzz-display.start" $E/local.d/buzz-display.start
install -m 0755 "$HERE/files/buzz-report.start" $E/local.d/buzz-report.start
install -m 0755 "$HERE/files/buzz-wifi.start" $E/local.d/buzz-wifi.start
if [ -n "$MODLOOP_PUBKEY" ]; then install -m 0644 "$MODLOOP_PUBKEY" $E/apk/keys/; fi
install -m 0755 "$HERE/files/buzz-quiz.initd" $E/init.d/buzz-quiz
install -m 0755 "$HERE/files/buzz-save.initd" $E/init.d/buzz-save
# Alpine's save tool (lbu) skips /etc/init.d unless told otherwise: keep the stick's own services
chroot root /bin/busybox sh -c 'lbu include /etc/init.d/buzz-quiz /etc/init.d/buzz-save /etc/init.d/buzz-firmware /etc/init.d/buzz-wifi-config'
grep -q '^+etc/init.d/buzz-quiz$' $E/apk/protected_paths.d/lbu.list
# UK keyboard and time
cp km/x/usr/share/bkeymaps/gb/gb.bmap.gz $E/keymap/gb.bmap.gz 2>/dev/null && echo 'KEYMAP=/etc/keymap/gb.bmap.gz' > $E/conf.d/loadkmap
cp /usr/share/zoneinfo/Europe/London $E/localtime 2>/dev/null && echo Europe/London > $E/timezone
cat > $E/motd <<'EOF'

  quiz stick (Alpine Linux, running from memory). Ctrl+Alt+F1 goes back to the quiz.
  Logs: /var/log/buzz-quiz.log and /tmp/buzz-kiosk-log.txt     Restart the game: rc-service buzz-quiz restart
  Save game changes to the stick now: /etc/buzz-quiz/save      Save system changes (files in /etc): lbu commit

EOF
# The account that runs the quiz (no password: it only signs in by itself on the first screen),
# and root with no password for maintenance at the keyboard (nothing can log in over the network)
chroot root /bin/busybox adduser -D -g "I Knew That!" -s /bin/sh buzz 2>/dev/null || true
for g in audio video input seat netdev; do chroot root /bin/busybox addgroup buzz "$g" 2>/dev/null || true; done
sed -i -E 's#^root:[^:]*:#root::#' $E/shadow
# What starts when
rl() { mkdir -p $E/runlevels/"$2"; ln -sfn /etc/init.d/"$1" $E/runlevels/"$2"/"$1"; }
for s in devfs dmesg udev udev-trigger udev-settle udev-postmount modloop buzz-firmware; do rl $s sysinit; done
for s in modules sysctl hostname bootmisc syslog hwclock networking loadkmap; do rl $s boot; done
for s in acpid local seatd buzz-wifi-config hostapd dnsmasq buzz-save buzz-quiz; do rl $s default; done
for s in mount-ro killprocs savecache; do rl $s shutdown; done
rm -f $E/.default_boot_services
# The settings archive: all of /etc, as Alpine's lbu would save it
mkdir -p stick
tar -C root -czf stick/buzzquiz.apkovl.tar.gz etc

step "The game"
rm -rf stick/buzz-quiz && mkdir -p stick/buzz-quiz
( cd "$GAME_SRC" && tar --exclude=./node_modules --exclude=./quizzes --exclude=./data --exclude=./.git -cf - . ) | tar -xf - -C stick/buzz-quiz
cp -R "$QUIZZES" stick/buzz-quiz/quizzes
cp -R "$NODE_MODULES" stick/buzz-quiz/node_modules
mkdir -p stick/buzz-quiz/data
cat > stick/buzz-quiz/data/appliance.json <<EOF
{
  "wifi": "hotspot",
  "wifiName": "$WIFI_NAME",
  "wifiPass": "$WIFI_PASS",
  "address": "$AP_IP"
}
EOF

step "Start-up files"
cp -R iso/boot iso/efi iso/apks iso/.alpine-release stick/
rm -f stick/boot/syslinux/isolinux.bin stick/boot/syslinux/boot.cat stick/boot/syslinux/isohdpfx.bin
if [ -n "$KERNEL_DIR" ]; then rm -f stick/boot/config-* stick/boot/System.map-*; cp -R "$KERNEL_DIR"/boot/. stick/boot/; fi
if ls "$DRIVERS_DIR"/*.ko >/dev/null 2>&1; then mkdir -p stick/drivers && cp "$DRIVERS_DIR"/*.ko stick/drivers/; fi
# Classic network names (eth0, wlan0) every time, and a short boot menu wait
sed -i -E 's/(modules=[^ ]+)/\1 net.ifnames=0/' stick/boot/syslinux/syslinux.cfg stick/boot/grub/grub.cfg
cp -R cache stick/cache

step "Disk image"
rm -f part.img buzz-quiz-stick.img
truncate -s "${PART_MB}M" part.img
mkfs.vfat -F 32 -n "$LABEL" part.img >/dev/null
( cd stick && mcopy -s -i ../part.img -- * .alpine-release ::/ )
syslinux --install --directory /boot/syslinux part.img
truncate -s "$((PART_MB + 1))M" buzz-quiz-stick.img
printf 'label: dos\nstart=2048, type=c, bootable\n' | sfdisk -q buzz-quiz-stick.img
dd if=/usr/lib/syslinux/mbr/mbr.bin of=buzz-quiz-stick.img bs=440 count=1 conv=notrunc status=none
dd if=part.img of=buzz-quiz-stick.img bs=1M seek=1 conv=notrunc,sparse status=none
rm -f part.img
echo "Wi-Fi: $WIFI_NAME / $WIFI_PASS" > wifi.txt

step "Done: $WORK/buzz-quiz-stick.img  (Wi-Fi '$WIFI_NAME', password $WIFI_PASS)"
du -h --apparent-size buzz-quiz-stick.img; du -sh stick
