Extra drivers for the quiz stick, built for one exact kernel (the name ends in its version).
build-image.sh copies them onto the stick (drivers/), and /etc/local.d/buzz-display.start loads the one
matching the running kernel at start-up.

ms91xx-7.3.10-0-lts.ko
  MacroSilicon USB-to-HDMI/VGA adapters (ABLEWE and similar): USB IDs 345f:9132, 345f:9133, 345f:9135,
  534d:6021, 534d:0821. Open-source driver from github.com/rhgndf/ms912x (GPL-2.0, commit 871f68b),
  built against Alpine's linux-lts-dev 7.3.10-r0. A new kernel needs it built again.
  Its source code is in ms912x-src (unchanged from that commit), under the GNU General Public License
  version 2: see ms912x-src/LICENSE. To build it for another kernel: make -C /lib/modules/<version>/build M=$PWD
