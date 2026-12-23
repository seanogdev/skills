require 'digest'

PART = 8 * 1024 * 1024

def upload(path, store)
  File.open(path, 'rb') do |file|
    id = store.begin(path)
    parts = []
    while (buffer = file.read(PART))
      sha256 = Digest::SHA256.hexdigest(buffer)
      parts << store.put(id, parts.size + 1, buffer, sha256)
    end
    store.complete(id, parts)
  end
end
