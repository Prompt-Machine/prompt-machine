#!/bin/bash
# Update icons across all deployed tools and main platform
# Usage: ./update-icons.sh <path-to-icon.png>

set -e

if [ $# -eq 0 ]; then
    echo "Usage: $0 <path-to-icon.png>"
    echo "Example: $0 /path/to/icon.png"
    exit 1
fi

ICON_PATH="$1"

if [ ! -f "$ICON_PATH" ]; then
    echo "Error: Icon file not found: $ICON_PATH"
    exit 1
fi

echo "📦 Updating icons from: $ICON_PATH"

# Check if ImageMagick is installed
if ! command -v convert &> /dev/null; then
    echo "⚠️  ImageMagick not found. Installing..."
    apt-get update && apt-get install -y imagemagick
fi

# Create temp directory for processing
TEMP_DIR=$(mktemp -d)
echo "🔧 Processing icons in: $TEMP_DIR"

# Generate different sizes
echo "🎨 Generating icon-192.png..."
convert "$ICON_PATH" -resize 192x192 "$TEMP_DIR/icon-192.png"

echo "🎨 Generating icon-512.png..."
convert "$ICON_PATH" -resize 512x512 "$TEMP_DIR/icon-512.png"

echo "🎨 Generating badge-72.png..."
convert "$ICON_PATH" -resize 72x72 "$TEMP_DIR/badge-72.png"

echo "🎨 Generating favicon.ico..."
convert "$ICON_PATH" -resize 32x32 "$TEMP_DIR/favicon.ico"

# Update main platform icons
echo "📋 Updating main platform icons..."
cp "$TEMP_DIR/icon-192.png" /opt/prompt-machine/frontend/images/
cp "$TEMP_DIR/icon-512.png" /opt/prompt-machine/frontend/images/
cp "$TEMP_DIR/badge-72.png" /opt/prompt-machine/frontend/images/
cp "$TEMP_DIR/favicon.ico" /opt/prompt-machine/frontend/public/

# Update all deployed tools
echo "📋 Updating deployed tools..."
DEPLOYED_COUNT=0

for tool_dir in /opt/prompt-machine/deployed-tools/*/; do
    if [ -d "$tool_dir" ]; then
        tool_name=$(basename "$tool_dir")
        echo "  ↳ Updating: $tool_name"

        # Create images directory if it doesn't exist
        mkdir -p "$tool_dir/images"

        # Copy icons
        cp "$TEMP_DIR/icon-192.png" "$tool_dir/images/"
        cp "$TEMP_DIR/icon-512.png" "$tool_dir/images/"

        # Copy favicon if tool has root-level HTML
        if [ -f "$tool_dir/index.html" ]; then
            cp "$TEMP_DIR/favicon.ico" "$tool_dir/"
        fi

        ((DEPLOYED_COUNT++))
    fi
done

# Cleanup
rm -rf "$TEMP_DIR"

echo ""
echo "✅ Icons updated successfully!"
echo "   • Main platform: /opt/prompt-machine/frontend/images/"
echo "   • Deployed tools: $DEPLOYED_COUNT tools updated"
echo ""
echo "🔄 Restart the server to apply changes:"
echo "   pm2 restart prompt-machine-api"
