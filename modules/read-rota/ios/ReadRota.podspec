Pod::Spec.new do |s|
  s.name           = 'ReadRota'
  s.version        = '1.0.0'
  s.summary        = 'Reads the writing in a picture or PDF of a rota'
  s.license        = 'UNLICENSED'
  s.author         = 'SocialCareKit'
  s.homepage       = 'https://socialcarekit.com'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files   = '**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
