require "json"

package = JSON.parse(File.read(File.join(__dir__, "..", "package.json")))

Pod::Spec.new do |s|
  s.name = "MatchPointDuoLayout"
  s.version = package["version"]
  s.summary = "Public size-class and reserved-region layout signals for MatchPoint Tennis"
  s.description = "Reads UIKit size classes and reserved regions. Hinge status is exposed for effects only."
  s.license = "MIT"
  s.author = "MatchPoint Tennis"
  s.homepage = "https://matchpointclubs.app"
  s.platforms = { :ios => "16.4" }
  s.swift_version = "5.9"
  s.source = { :path => "." }
  s.static_framework = true
  s.source_files = "**/*.swift"
  s.dependency "ExpoModulesCore"
end
