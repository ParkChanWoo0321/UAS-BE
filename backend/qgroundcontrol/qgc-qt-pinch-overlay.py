"""Create an app-only Qt 6.11.1 overlay for QQuickPinchArea's property."""
from hashlib import sha256
from pathlib import Path
import struct
import sys

app_dir, target = map(Path, sys.argv[1:])
app_dir = app_dir.resolve()
original_name = "libQt6Quick.so.6.11.1"
source = app_dir / "usr" / "lib" / original_name
runtime = bytearray(source.read_bytes())
original_hash = "1c1a71c85af9c3855581688076dc00dbda38fbb12e555d46ef3f12b8047f7fc6"

# The build hash pins the exact ELF layout from the official v5.1.5 AppImage.
# These offsets belong to QQuickPinchArea's Qt moc metadata in .rodata, and the
# name and flag are verified before adding QtMocConstants::PropertyFlags::Override.
if sha256(runtime).hexdigest() != original_hash:
    sys.exit("Unrecognized Qt build. Leave the official binary untouched.")
metadata, strings = 0x608820, 0x608944
property_count, property_table = struct.unpack_from("<II", runtime, metadata + 24)
matches = []
for i in range(property_count):
    start = metadata + 4 * (property_table + 5 * i)
    index, _type, flags = struct.unpack_from("<III", runtime, start)
    offset, length = struct.unpack_from("<II", runtime, strings + 8 * index)
    if runtime[strings + offset : strings + offset + length] == b"enabled":
        matches.append((start + 8, flags))

if matches != [(0x608870, 0x15103)]:
    sys.exit("Unexpected moc property metadata.")
offset, prior_flags = matches[0]
struct.pack_into("<I", runtime, offset, prior_flags | 0x40)

# Use the original launcher/plugins and other libraries via links. The only
# differing binary is the build-pinned Qt Quick copy in this parallel directory.
target.mkdir()
for item in app_dir.iterdir():
    if item.name != "usr":
        (target / item.name).symlink_to(item)
usr = target / "usr"
usr.mkdir()
for item in (app_dir / "usr").iterdir():
    if item.name != "lib":
        (usr / item.name).symlink_to(item)
lib = usr / "lib"
lib.mkdir()
for item in (app_dir / "usr" / "lib").iterdir():
    if item.name not in {original_name, "libQt6Quick.so.6"}:
        (lib / item.name).symlink_to(item)
(lib / original_name).write_bytes(runtime)
(lib / "libQt6Quick.so.6").symlink_to(original_name)
print(sha256(runtime).hexdigest(), lib / original_name)
