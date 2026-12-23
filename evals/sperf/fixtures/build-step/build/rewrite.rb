class Rewrite
  def initialize(index)
    @index = index
  end

  def call(path)
    expand(File.read(path))
  end

  private

  def expand(source)
    source.gsub(/^use (\w+) from shared$/) { "use #{Regexp.last_match(1)} from #{@index.fetch(Regexp.last_match(1))}" }
  end
end
