"""Convert an equirectangular panorama into Bedrock cubemap faces and pack art."""
from pathlib import Path
import argparse
import numpy as np
from PIL import Image, ImageEnhance


def face_vectors(face: int, u: np.ndarray, v: np.ndarray):
    one = np.ones_like(u)
    if face == 0:
        return one, -v, -u
    if face == 1:
        return -one, -v, u
    if face == 2:
        return u, one, v
    if face == 3:
        return u, -one, -v
    if face == 4:
        return u, -v, one
    return -u, -v, -one


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--size", type=int, default=512)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)

    source = Image.open(args.input).convert("RGB")
    source = ImageEnhance.Contrast(source).enhance(1.08)
    src = np.asarray(source)
    h, w, _ = src.shape
    axis = np.linspace(-1, 1, args.size, endpoint=False) + 1 / args.size
    u, v = np.meshgrid(axis, axis)

    faces = []
    for face in range(6):
        x, y, z = face_vectors(face, u, v)
        norm = np.sqrt(x * x + y * y + z * z)
        lon = np.arctan2(z, x)
        lat = np.arcsin(y / norm)
        px = ((lon / (2 * np.pi) + 0.5) * w).astype(np.int32) % w
        py = np.clip(((0.5 - lat / np.pi) * h).astype(np.int32), 0, h - 1)
        face_image = Image.fromarray(src[py, px]).convert("RGBA")
        face_image.save(args.output / f"cubemap_{face}.png", optimize=True)
        faces.append(face_image)

    atlas = Image.new("RGBA", (args.size * 3, args.size * 2))
    for face, face_image in enumerate(faces):
        atlas.paste(face_image, ((face % 3) * args.size, (face // 3) * args.size))
    entity_path = args.output.parent.parent / "entity" / "space_skybox.png"
    entity_path.parent.mkdir(parents=True, exist_ok=True)
    atlas.save(entity_path, optimize=True)

    square = min(w, h)
    icon = source.crop(((w - square) // 2, (h - square) // 2, (w + square) // 2, (h + square) // 2))
    icon.resize((256, 256), Image.Resampling.LANCZOS).save(args.output.parent.parent.parent / "pack_icon.png")
    item = source.crop((int(w * .36), int(h * .34), int(w * .56), int(h * .74)))
    item_path = args.output.parent.parent / "items" / "planetcraft_star_map.png"
    item_path.parent.mkdir(parents=True, exist_ok=True)
    item.resize((64, 64), Image.Resampling.LANCZOS).save(item_path)



if __name__ == "__main__":
    main()
