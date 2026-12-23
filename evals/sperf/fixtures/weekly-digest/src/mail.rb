require 'json'
require 'net/http'

def send_mail(to, subject, text)
  res = Net::HTTP.post(
    URI(ENV.fetch('MAIL_RELAY_URL')),
    JSON.generate(to: to, subject: subject, text: text),
    'content-type' => 'application/json'
  )
  raise "mail relay: #{res.code}" unless res.is_a?(Net::HTTPSuccess)
end
