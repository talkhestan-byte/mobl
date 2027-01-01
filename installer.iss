[Setup]
AppId={{7A6D8C18-1E24-4E58-9B1A-6C3F2B8A1101}
AppName=Saya Mobl
AppVersion=1.0.0
AppPublisher=Saya Mobl
DefaultDirName={autopf}\Saya Mobl
DefaultGroupName=Saya Mobl
OutputDir=Output
OutputBaseFilename=SayaMobl-Setup
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=admin
UninstallDisplayIcon={app}\SayaMobl.exe

[Files]
Source: "package\SayaMobl.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "package\index.html"; DestDir: "{app}"; Flags: ignoreversion
Source: "package\styles.css"; DestDir: "{app}"; Flags: ignoreversion
Source: "package\app.js"; DestDir: "{app}"; Flags: ignoreversion
Source: "package\dashbord.png"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\سایا مبل"; Filename: "{app}\SayaMobl.exe"; WorkingDir: "{app}"
Name: "{commondesktop}\سایا مبل"; Filename: "{app}\SayaMobl.exe"; WorkingDir: "{app}"

[Run]
Filename: "{app}\SayaMobl.exe"; Description: "اجرای سایا مبل"; Flags: postinstall nowait
