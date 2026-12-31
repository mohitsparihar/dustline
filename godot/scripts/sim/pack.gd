extends RefCounted
## Reads the compressed data files written by tools/import_bake.gd.


static func read(path: String):
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		push_error("missing " + path)
		return null
	var size := f.get_32()
	var z := f.get_buffer(f.get_length() - 4)
	return bytes_to_var(z.decompress(size, FileAccess.COMPRESSION_ZSTD))
