# Builds the IVVHOA Android app: dist\IVVHOA-AttendTrack.apk
#   powershell -ExecutionPolicy Bypass -File mobile\android\build-apk.ps1
# Tools (JDK 21, Android SDK, Gradle cache) live in K:\android-build-tools
# because drive C: is full. The first run creates the signing key
# (ivvhoa-release.jks + keystore.properties, not in git): BACK THEM UP,
# every future update must be signed with the same key.
param(
  [string]$WebsiteUrl = 'https://ivvhoa.onrender.com',
  [string]$Tools = 'K:\android-build-tools'
)
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$env:JAVA_HOME = Join-Path $Tools 'jdk'
$env:ANDROID_HOME = Join-Path $Tools 'sdk'
$env:GRADLE_USER_HOME = Join-Path $Tools 'gradle-home'
Set-Content -Encoding ascii (Join-Path $here 'local.properties') ("sdk.dir=" + ($env:ANDROID_HOME -replace '\\', '/'))

$ks = Join-Path $here 'ivvhoa-release.jks'
if (-not (Test-Path $ks)) {
  $bytes = New-Object byte[] 24
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $pw = [Convert]::ToBase64String($bytes) -replace '[+/=]', ''
  & (Join-Path $env:JAVA_HOME 'bin\keytool.exe') -genkeypair -keystore $ks -alias ivvhoa -keyalg RSA -keysize 2048 -validity 10000 -storepass $pw -keypass $pw -dname 'CN=IVVHOA AttendTrack, O=Isla Verde Village HOA, L=Iligan City, C=PH'
  if ($LASTEXITCODE) { throw 'Could not create the signing key.' }
  Set-Content -Encoding ascii (Join-Path $here 'keystore.properties') @('storeFile=ivvhoa-release.jks', "storePassword=$pw", 'keyAlias=ivvhoa', "keyPassword=$pw")
}

Push-Location $here
try {
  & .\gradlew.bat assembleRelease --no-daemon "-PwebsiteUrl=$WebsiteUrl"
  if ($LASTEXITCODE) { throw 'The Android build failed.' }
} finally { Pop-Location }

$dist = Join-Path $here '..\..\dist'
New-Item -ItemType Directory -Force $dist | Out-Null
$apk = Join-Path $dist 'IVVHOA-AttendTrack.apk'
Copy-Item (Join-Path $here 'app\build\outputs\apk\release\app-release.apk') $apk -Force
# The website's "Download for Android" button serves this copy (commit it).
$web = Join-Path $here '..\..\frontend\public\downloads'
New-Item -ItemType Directory -Force $web | Out-Null
Copy-Item $apk (Join-Path $web 'IVVHOA-AttendTrack.apk') -Force
Write-Host "APK ready: $((Resolve-Path $apk).Path)"
