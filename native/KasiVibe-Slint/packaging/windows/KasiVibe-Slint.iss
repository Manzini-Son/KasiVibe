#ifndef AppVersion
  #error AppVersion must be supplied by the release workflow
#endif
#ifndef BinaryPath
  #error BinaryPath must be supplied by the release workflow
#endif

[Setup]
AppId={{E13848B6-9143-4B37-89C5-20FD8F972F8A}
AppName=KasiVibe-Slint
AppVersion={#AppVersion}
AppPublisher=KasiVibe
DefaultDirName={localappdata}\Programs\KasiVibe-Slint
DefaultGroupName=KasiVibe-Slint
UninstallDisplayIcon={app}\kasivibe-slint.exe
OutputBaseFilename=KasiVibe-Slint-windows-x64-Setup
ArchitecturesAllowed=x64
ArchitecturesInstallIn64BitMode=x64
PrivilegesRequired=lowest
WizardStyle=modern
Compression=lzma2
SolidCompression=yes

[Files]
Source: "{#BinaryPath}"; DestDir: "{app}"; DestName: "kasivibe-slint.exe"; Flags: ignoreversion

[Icons]
Name: "{group}\KasiVibe-Slint"; Filename: "{app}\kasivibe-slint.exe"

[Registry]
Root: HKCU; Subkey: "Software\Classes\kasivibe"; ValueType: string; ValueName: ""; ValueData: "URL:KasiVibe-Slint Protocol"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\kasivibe"; ValueType: string; ValueName: "URL Protocol"; ValueData: ""; Flags: uninsdeletevalue
Root: HKCU; Subkey: "Software\Classes\kasivibe\shell\open\command"; ValueType: string; ValueName: ""; ValueData: """{app}\kasivibe-slint.exe"" ""%1"""; Flags: uninsdeletekey
