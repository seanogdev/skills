require 'date'
require 'json'
require_relative 'mail'

def load_data(name)
  JSON.parse(File.read(File.join(__dir__, '..', 'data', "#{name}.json")))
end

def run(today = Date.today)
  branches = load_data('branches')
  branches.each do |branch|
    loans = load_data('loans').select { |l| l['branch_id'] == branch['id'] && Date.parse(l['due']) < today }
    lines = []
    loans.each do |loan|
      member = load_data('members').find { |m| m['id'] == loan['member_id'] }
      lines << "#{member['name']}: #{loan['title']} (due #{loan['due']})"
    end
    send_mail(branch['manager_email'], "Overdue at #{branch['name']}", lines.join("\n"))
    sleep 0.5
  end
end
