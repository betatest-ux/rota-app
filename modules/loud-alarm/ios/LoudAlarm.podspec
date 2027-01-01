Pod::Spec.new do |s|
  s.name           = 'LoudAlarm'
  s.version        = '1.0.0'
  s.summary        = 'Rings on silent, with AlarmKit'
  s.license        = 'UNLICENSED'
  s.author         = 'SocialCareKit'
  s.homepage       = 'https://socialcarekit.com'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  # Only iOS 26 has it, and the app runs on older ones too.
  s.weak_frameworks = 'AlarmKit'
  s.dependency 'ExpoModulesCore'
  s.source_files   = '**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
