import subprocess


def resize(source, target, width):
    subprocess.run(["magick", source, "-resize", str(width), target], check=True)


def montage(folder, target):
    subprocess.run(["magick", "montage", f"{folder}/*", target], check=True)
