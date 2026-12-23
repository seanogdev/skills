step :fetch_dependencies do
  store.download("deps-#{checksum('deps.lock')}.tar", into: 'deps/')
  sh 'bin/install --missing-only'
end

step :test do
  sh 'bin/test'
end
