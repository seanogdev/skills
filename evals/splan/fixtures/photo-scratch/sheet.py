import os
import shutil
import sys
import tempfile

from images import montage, resize

folder = sys.argv[1]
scratch = tempfile.mkdtemp(prefix="sheet-")
for name in os.listdir(folder):
    resize(os.path.join(folder, name), os.path.join(scratch, name), 300)
montage(scratch, os.path.join(folder, "sheet.jpg"))
shutil.rmtree(scratch)
