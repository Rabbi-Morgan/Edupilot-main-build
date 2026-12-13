// Width and height of a PNG or JPEG from its bytes, without an image library. Used to check
// "at least 300 × 300 px" for a school logo (Figma P01.1). Null when the size cannot be read.
export function imageSize(bytes: Buffer): { width: number; height: number } | null {
  // PNG: the IHDR chunk always comes first; width and height are at bytes 16 and 20.
  if (bytes.length >= 24 && bytes.readUInt32BE(0) === 0x89504e47) {
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }
  // JPEG: walk the markers to the first "start of frame" (C0 to CF, except C4, C8 and CC).
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let at = 2;
    while (at + 9 < bytes.length) {
      if (bytes[at] !== 0xff) return null;
      const marker = bytes[at + 1];
      const length = bytes.readUInt16BE(at + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { height: bytes.readUInt16BE(at + 5), width: bytes.readUInt16BE(at + 7) };
      }
      at += 2 + length;
    }
  }
  return null;
}
