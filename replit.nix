{pkgs}: {
  deps = [
    pkgs.chromium
    pkgs.cairo
    pkgs.pango
    pkgs.cups
    pkgs.wayland
    pkgs.libGL
    pkgs.mesa
    pkgs.alsa-lib
    pkgs.libdrm
    pkgs.expat
    pkgs.libxkbcommon
    pkgs.xorg.libXrandr
    pkgs.xorg.libXfixes
    pkgs.xorg.libXext
    pkgs.xorg.libXdamage
    pkgs.xorg.libXcomposite
    pkgs.xorg.libxcb
    pkgs.xorg.libX11
    pkgs.at-spi2-atk
    pkgs.atk
    pkgs.dbus
    pkgs.nspr
    pkgs.nss
    pkgs.glib
  ];
}
