# Mac-style Fullscreen — build & install helpers
ID      := mac-fullscreen
VERSION := $(shell grep -oP '"Version":\s*"\K[^"]+' package/metadata.json)
OUT     := $(ID)-$(VERSION).kwinscript

.PHONY: build install uninstall reload clean

build: $(OUT)

$(OUT): $(shell find package -type f)
	rm -f $@
	cd package && zip -qr ../$@ .
	@echo "Built $@"

# Install (or upgrade) for the current user, then reload KWin scripts.
install:
	kpackagetool6 --type=KWin/Script -i package 2>/dev/null || kpackagetool6 --type=KWin/Script -u package
	kwriteconfig6 --file kwinrc --group Plugins --key $(ID)Enabled true
	$(MAKE) reload

uninstall:
	kwriteconfig6 --file kwinrc --group Plugins --key $(ID)Enabled false
	qdbus6 org.kde.KWin /KWin reconfigure
	kpackagetool6 --type=KWin/Script -r $(ID)

# Toggle the script off and on so KWin picks up code changes. The pause matters:
# re-enabling immediately leaves the global shortcut bound to the old instance.
reload:
	kwriteconfig6 --file kwinrc --group Plugins --key $(ID)Enabled false
	qdbus6 org.kde.KWin /KWin reconfigure
	sleep 3
	kwriteconfig6 --file kwinrc --group Plugins --key $(ID)Enabled true
	qdbus6 org.kde.KWin /KWin reconfigure

clean:
	rm -f *.kwinscript
