[CmdletBinding()]
param(
    [AllowEmptyString()] [string] $OldPath,
    [Parameter(Mandatory)] [string] $NewPath,
    [switch] $CheckJourney
)

$ErrorActionPreference = 'Stop'
$oldVersion = $env:OLD_VERSION
$newVersion = $env:NEW_VERSION
$binaryName = 'nine-hundred-project.exe'
$debugPort = 9324
$uninstallKeys = @(
    'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*'
    'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*'
    'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*'
    'HKCU:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*'
)

function Stop-Check([string] $Message) {
    $failure = [InvalidOperationException]::new($Message)
    $failure.Data['PublicMessage'] = $Message
    throw $failure
}

function Get-ProjectRegistration {
    Get-ItemProperty -Path $uninstallKeys -ErrorAction SilentlyContinue |
        Where-Object { $_.DisplayName -eq '900Project' }
}

function Show-WebView2Runtime([string] $Phase) {
    $machineKey = 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}'
    $userKey = 'HKCU:\SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}'
    $machineVersion = Get-ItemPropertyValue -LiteralPath $machineKey -Name pv -ErrorAction SilentlyContinue
    $userVersion = Get-ItemPropertyValue -LiteralPath $userKey -Name pv -ErrorAction SilentlyContinue
    if ($machineVersion -notmatch '^\d{1,8}(\.\d{1,8}){3}$') { $machineVersion = 'absent or invalid' }
    if ($userVersion -notmatch '^\d{1,8}(\.\d{1,8}){3}$') { $userVersion = 'absent or invalid' }
    Write-Host "$Phase WebView2 runtime versions (machine $machineVersion, user $userVersion)."
}

function Install-Project([System.IO.FileInfo] $Installer, [string] $Phase) {
    $logPath = $null
    $executable = $Installer.FullName
    $arguments = '/S'
    if ($Installer.Extension -eq '.msi') {
        $logPath = Join-Path $scratch "$Phase-msi.log"
        $executable = Join-Path $env:WINDIR 'System32\msiexec.exe'
        $arguments = '/i "{0}" /qn /norestart /L*v "{1}"' -f $Installer.FullName, $logPath
    }
    $installProcess = Start-Process -FilePath $executable -ArgumentList $arguments -PassThru `
        -RedirectStandardOutput (Join-Path $scratch "$Phase-installer.stdout") `
        -RedirectStandardError (Join-Path $scratch "$Phase-installer.stderr")
    try {
        if (-not $installProcess.WaitForExit(360000)) {
            Stop-Check "$Phase installer did not exit within six minutes."
        }
        $exitCode = $installProcess.ExitCode
        if ($exitCode -ne 0) {
            if ($logPath -and (Test-Path -LiteralPath $logPath -PathType Leaf)) {
                # Print only MSI action names, without the installer log or properties.
                Select-String -LiteralPath $logPath -Pattern 'Action ended [0-9:.]+: [A-Za-z0-9_]+\. Return value 3\.' |
                    Select-Object -Last 8 | ForEach-Object { Write-Host $_.Matches[0].Value }
            }
            if ($exitCode -in 1641, 3010) {
                Stop-Check "$Phase installation requires a restart ($exitCode)."
            }
            Stop-Check "$Phase installation failed ($exitCode)."
        }
        Write-Host "$Phase installer exited successfully."
    } finally {
        $installProcess.Dispose()
    }
}

function Get-InstalledProject([string] $ExpectedVersion, [bool] $MsiExpected) {
    $entries = @(Get-ProjectRegistration)
    if ($entries.Count -ne 1) {
        Stop-Check "Expected one 900Project install registration for $ExpectedVersion. Found $($entries.Count)."
    }
    $entry = $entries[0]
    if ($entry.DisplayVersion -notin @($ExpectedVersion, "$ExpectedVersion.0")) {
        Stop-Check "900Project install registration did not report the expected version $ExpectedVersion."
    }
    if (($entry.WindowsInstaller -eq 1) -ne $MsiExpected) {
        Stop-Check "The registered installer type did not match the $ExpectedVersion package."
    }
    $installDir = ([string] $entry.InstallLocation).Trim().Trim('"')
    if (-not [System.IO.Path]::IsPathRooted($installDir)) {
        $defaultRoot = if ($MsiExpected) { $env:ProgramFiles } else { $env:LOCALAPPDATA }
        $installDir = Join-Path $defaultRoot '900Project'
    }
    $exePath = Join-Path $installDir $binaryName
    if (-not (Test-Path -LiteralPath $exePath -PathType Leaf)) {
        Stop-Check "The $ExpectedVersion installation is missing its desktop executable."
    }
    $exe = Get-Item -LiteralPath $exePath
    $resource = $exe.VersionInfo
    $fileVersion = '{0}.{1}.{2}.{3}' -f $resource.FileMajorPart, $resource.FileMinorPart, $resource.FileBuildPart, $resource.FilePrivatePart
    if ($fileVersion -ne "$ExpectedVersion.0" -and
        -not ($ExpectedVersion -eq '0.1.0' -and $fileVersion -eq '0.0.0.0')) {
        Stop-Check "Expected executable file version $ExpectedVersion.0. Found $fileVersion."
    }
    Write-Host "Installed registration reports $ExpectedVersion and executable file version is $fileVersion."
    return $exe
}

function Test-InstalledLicenses([System.IO.FileInfo] $Exe) {
    $fontSource = Join-Path $PSScriptRoot '../../src-tauri/src/pdf/fonts'
    # The published v0.1.2 MSI replay on pull requests uses the original source filenames.
    $replaysPublishedMsi = $msiExpected -and $env:GITHUB_EVENT_NAME -ceq 'pull_request' -and $newVersion -eq '0.1.2'
    foreach ($license in @(
        @{ Installed = 'Noto-OFL.txt'; Source = 'OFL.txt' }
        @{ Installed = 'Noto-credits.md'; Source = 'README.md' }
    )) {
        $file = if ($replaysPublishedMsi) { $license.Source } else { $license.Installed }
        $installed = Join-Path $Exe.DirectoryName "licenses/$file"
        if (-not (Test-Path -LiteralPath $installed -PathType Leaf)) {
            Stop-Check "The installation is missing $file."
        }
        $original = Join-Path $fontSource $license.Source
        $installedText = [IO.File]::ReadAllText($installed).Replace("`r`n", "`n")
        $sourceText = [IO.File]::ReadAllText($original).Replace("`r`n", "`n")
        if ($installedText -cne $sourceText) {
            Stop-Check "Installed $file differs from the release source."
        }
    }
    Write-Host 'PASS: Installed Noto font license and credits match the release source.'
}

function Test-EmbeddedWebView2([System.IO.FileInfo] $Installer) {
    $extract = Join-Path $scratch 'offline-package'
    & 7z x -y "-o$extract" $Installer.FullName *> $null
    if ($LASTEXITCODE -ne 0) { Stop-Check 'Offline package extraction failed.' }
    $embedded = @(Get-ChildItem -LiteralPath $extract -File -Recurse |
        Where-Object { $_.Length -ge 100MB })
    if ($embedded.Count -ne 1) {
        Stop-Check 'Expected one bundled WebView2 standalone runtime installer of at least 100 MB.'
    }
    $copy = Join-Path $scratch 'bundled-webview2.exe'
    Copy-Item -LiteralPath $embedded[0].FullName -Destination $copy
    $info = (Get-Item -LiteralPath $copy).VersionInfo
    if ("$($info.FileDescription) $($info.ProductName)" -notmatch 'WebView2|Microsoft Edge') {
        Stop-Check 'Unexpected product metadata for the offline runtime.'
    }
    $sig = Get-AuthenticodeSignature -LiteralPath $copy
    if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch '(^|,\s*)O=Microsoft Corporation(,|$)') {
        Stop-Check 'The bundled WebView2 runtime installer does not have a valid Microsoft signature.'
    }
    Write-Host "PASS: Bundled WebView2 runtime has a valid Microsoft signature and SHA-256 $((Get-FileHash -LiteralPath $embedded[0].FullName).Hash)."
}

function Test-InstalledJourney([System.IO.FileInfo] $Exe) {
    $node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
    $journey = Join-Path $PSScriptRoot 'locale-desktop.mjs'
    $stdout = Join-Path $scratch 'journey.stdout'
    $stderr = Join-Path $scratch 'journey.stderr'
    $child = Start-Process -FilePath $node -PassThru `
        -ArgumentList ('"{0}" "{1}" --installed' -f $journey, $Exe.FullName) `
        -RedirectStandardOutput $stdout -RedirectStandardError $stderr
    try {
        if (-not $child.WaitForExit(600000)) { Stop-Check 'Installed Windows journey timed out.' }
        $child.WaitForExit()
        Get-Content -LiteralPath $stderr | Where-Object {
            $_ -cmatch '^FAIL: desktop locale smoke [a-zA-Z0-9 .:()-]+$'
        } | ForEach-Object { Write-Host $_ }
        $output = @(Get-Content -LiteralPath $stdout)
        foreach ($language in 'en', 'fr', 'es', 'ar', 'sw', 'hi') {
            $pass = "PASS: installed Windows journey $language"
            if ($output -cnotcontains $pass) { Stop-Check "Missing installed Windows journey for $language." }
            Write-Host $pass
        }
        $picker = 'PASS: WebView2 verified workspace forms, keyboard focus, and native picker titles in all six languages.'
        if ($child.ExitCode -ne 0 -or $output -cnotcontains $picker) { Stop-Check 'The installed Windows journey failed.' }
        Write-Host $picker
    } finally {
        if (-not $child.HasExited) { $child.Kill($true) }
        $child.Dispose()
    }
}

function Test-ProjectLaunch([System.IO.FileInfo] $Exe, [string] $Version) {
    # Wait for the previous app's WebView2 child process to release the port before upgrading.
    $portWait = [Diagnostics.Stopwatch]::StartNew()
    while (Get-NetTCPConnection -LocalPort $debugPort -State Listen -ErrorAction SilentlyContinue) {
        if ($portWait.Elapsed.TotalSeconds -ge 15) { Stop-Check 'The local WebView2 debug port is already in use.' }
        Start-Sleep -Milliseconds 500
    }

    $priorBrowserArgs = $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS
    $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--remote-debugging-port=$debugPort --remote-debugging-address=127.0.0.1"
    $appProcess = $null
    $workspaceProcess = $null
    try {
        $appProcess = Start-Process -FilePath $Exe.FullName -WorkingDirectory $Exe.DirectoryName -PassThru `
            -RedirectStandardOutput (Join-Path $scratch "$Version-app.stdout") `
            -RedirectStandardError (Join-Path $scratch "$Version-app.stderr")
        $watch = [Diagnostics.Stopwatch]::StartNew()
        $windowObserved = $false
        while ($watch.Elapsed.TotalSeconds -lt 45) {
            $appProcess.Refresh()
            if ($appProcess.HasExited) {
                Stop-Check "900Project $Version exited during launch ($($appProcess.ExitCode))."
            }
            if ($appProcess.MainWindowHandle -ne [IntPtr]::Zero -and
                $appProcess.MainWindowTitle -eq '900Project' -and $appProcess.Responding) {
                $windowObserved = $true
                break
            }
            Start-Sleep -Milliseconds 500
        }
        if (-not $windowObserved) { Stop-Check "900Project $Version showed no responsive window within 45 seconds." }
        if ($appProcess.MainModule.FileName -ne $Exe.FullName) {
            Stop-Check "The running $Version process did not match the installed executable."
        }
        Write-Host "900Project $Version opened a responsive window from its installed executable."

        $listenerWait = [Diagnostics.Stopwatch]::StartNew()
        do {
            $listeners = @(Get-NetTCPConnection -LocalPort $debugPort -State Listen -ErrorAction SilentlyContinue)
            if ($listeners.Count) { break }
            if ($appProcess.HasExited) { Stop-Check "900Project $Version exited before WebView2 CDP was ready." }
            Start-Sleep -Milliseconds 500
        } while ($listenerWait.Elapsed.TotalSeconds -lt 60)
        if ($listeners.Count -eq 0 -or ($listeners | Where-Object { $_.LocalAddress -notin '127.0.0.1', '::1' })) {
            Stop-Check "900Project $Version did not expose a loopback-only WebView2 debug listener."
        }

        $nodeExecutable = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
        $workspaceScript = Join-Path $PSScriptRoot 'workspaces.mjs'
        $workspaceOutput = Join-Path $scratch "$Version-workspace.stdout"
        $workspaceError = Join-Path $scratch "$Version-workspace.stderr"
        $workspaceProcess = Start-Process -FilePath $nodeExecutable `
            -ArgumentList ('"{0}" {1}' -f $workspaceScript, $Version) -PassThru `
            -RedirectStandardOutput $workspaceOutput `
            -RedirectStandardError $workspaceError
        if (-not $workspaceProcess.WaitForExit(360000)) {
            Stop-Check "900Project $Version workspace verification timed out."
        }
        if ($workspaceProcess.ExitCode -ne 0) {
            Get-Content -LiteralPath $workspaceError | Where-Object {
                $_ -cmatch '^FAIL: (arguments|webview2-cdp|installed-window|workspace-cases|webview2-disconnect|native-workspace-(configuration|app-version|pdf-proof-pair|pagination|(plain|encrypted)-(fixture|open-and-preview|backup-size|standalone-backup|relocated-restore|multilingual-pdf)))$'
            } | ForEach-Object { Write-Host $_ }
            Stop-Check "900Project $Version workspace verification failed ($($workspaceProcess.ExitCode))."
        }
        $milestones = @(Get-Content -LiteralPath $workspaceOutput)
        $signed = if ($Version -eq $newVersion) { $env:SIGN_UPDATER } else { $env:OLD_SIGN_UPDATER }
        $updaterState = if ($signed -ceq 'true' -and -not $offline) {
            'enabled'
        } else {
            'disabled'
        }
        $identity = "PASS: installed app reports v$Version with the updater $updaterState"
        if ($milestones -cnotcontains $identity) {
            Stop-Check "The running app did not confirm v$Version with the updater $updaterState over CDP."
        }
        $publicMilestones = @('PASS: installed app rendered the Open workspace form', $identity)
        foreach ($kind in 'plain', 'encrypted') {
            if ($Version -eq $oldVersion) {
                $publicMilestones += "PASS: v$Version created a PIN-protected $kind workspace"
            } else {
                $publicMilestones += "PASS: v$Version verified the $kind workspace, exact backup size and offline restore"
                $publicMilestones += "PASS: v$Version exported both multilingual PDF modes from the $kind restore"
            }
        }
        foreach ($line in $milestones) {
            if ($publicMilestones -ccontains $line) { Write-Host $line }
        }
        Write-Host "PASS: Installed 900Project $Version passed the local workspace checks."
    } finally {
        $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = $priorBrowserArgs
        if ($workspaceProcess) {
            if (-not $workspaceProcess.HasExited) { $workspaceProcess.Kill($true) }
            $workspaceProcess.Dispose()
        }
        if ($appProcess) {
            if (-not $appProcess.HasExited) {
                $closed = $appProcess.CloseMainWindow() -and $appProcess.WaitForExit(10000)
                if (-not $closed -and -not $appProcess.HasExited) {
                    Stop-Process -Id $appProcess.Id -Force -ErrorAction SilentlyContinue
                    if (-not $appProcess.WaitForExit(5000)) { Stop-Check "Could not stop the $Version test process." }
                    Write-Host "Stopped the 900Project $Version test process after the close timeout."
                }
            }
            $appProcess.Dispose()
        }
    }
}

$stage = 'validating the runner and package inputs'
$scratch = $null
try {
    if ($env:GITHUB_ACTIONS -cne 'true' -or $env:RUNNER_ENVIRONMENT -cne 'github-hosted' -or
        $env:OS -ne 'Windows_NT' -or -not [Environment]::Is64BitProcess -or -not $env:RUNNER_TEMP) {
        Stop-Check 'Use a fresh GitHub-hosted Windows x64 Actions runner and 64-bit PowerShell.'
    }
    if ($env:INSTALL_MODE -cnotin 'fresh', 'upgrade', 'legacy' -or $env:VARIANT -cnotin 'windows-online', 'windows-offline') {
        Stop-Check 'Set INSTALL_MODE to fresh, legacy or upgrade and VARIANT to windows-online or windows-offline.'
    }
    if ($env:SIGN_UPDATER -cnotin 'true', 'false') { Stop-Check 'Set SIGN_UPDATER to true or false.' }
    $versionPattern = '\A(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\z'
    if ($newVersion -notmatch $versionPattern) { Stop-Check 'Set NEW_VERSION to a three-part release version without a v prefix.' }
    $hasBaseline = $env:INSTALL_MODE -ne 'fresh'
    $legacy = $env:INSTALL_MODE -eq 'legacy'
    if ($hasBaseline) {
        if ($oldVersion -notmatch $versionPattern -or [version] $oldVersion -ge [version] $newVersion) {
            Stop-Check 'Set OLD_VERSION to a three-part release version older than NEW_VERSION.'
        }
        if (($legacy -and $oldVersion -ne '0.1.0') -or (-not $legacy -and [version] $oldVersion -lt [version] '0.1.1')) {
            Stop-Check 'Use v0.1.0 only for legacy replacement and v0.1.1 or later for workspace upgrades.'
        }
    } elseif ($oldVersion) {
        Stop-Check 'Leave OLD_VERSION empty for a fresh installation.'
    }
    if (@(Get-ProjectRegistration).Count -ne 0 -or (Get-Process -Name 'nine-hundred-project' -ErrorAction SilentlyContinue)) {
        Stop-Check '900Project is already installed or running. Use a fresh runner for each test.'
    }
    $newInstaller = Get-Item -LiteralPath $NewPath
    if ($newInstaller -isnot [System.IO.FileInfo] -or $newInstaller.Extension -notin '.msi', '.exe') {
        Stop-Check 'Provide the verified candidate MSI or EXE.'
    }
    $offline = $env:VARIANT -eq 'windows-offline'
    if (($newInstaller.BaseName -like '*-offline-webview2') -ne $offline) {
        Stop-Check 'The candidate package does not match the selected Windows variant.'
    }
    if ($hasBaseline) {
        $oldInstaller = Get-Item -LiteralPath $OldPath
        if ($oldInstaller -isnot [System.IO.FileInfo] -or $oldInstaller.Extension -ne $newInstaller.Extension -or
            $oldInstaller.FullName -eq $newInstaller.FullName -or
            ($oldInstaller.BaseName -like '*-offline-webview2') -ne $offline) {
            Stop-Check 'Provide a distinct verified baseline package of the same installer type and Windows variant.'
        }
    }
    $scratch = Join-Path $env:RUNNER_TEMP ('900project-installer-' + [Guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $scratch | Out-Null
    $installerSignature = Get-AuthenticodeSignature -LiteralPath $newInstaller.FullName
    Write-Host "Candidate installer signature status: $($installerSignature.Status)."
    if ($offline) {
        $stage = 'verifying the bundled WebView2 runtime'
        Test-EmbeddedWebView2 -Installer $newInstaller
    }

    $msiExpected = $newInstaller.Extension -eq '.msi'
    Show-WebView2Runtime -Phase 'Before installation'
    $installPhase = 'fresh'
    if ($hasBaseline) {
        $stage = 'installing the baseline'
        Install-Project -Installer $oldInstaller -Phase 'baseline'
        $oldExe = Get-InstalledProject -ExpectedVersion $oldVersion -MsiExpected $msiExpected
        $oldHash = (Get-FileHash -LiteralPath $oldExe.FullName).Hash
        Show-WebView2Runtime -Phase 'After baseline installation'
        if ($legacy) {
            Write-Host 'PASS: v0.1.0 installed for replacement only'
            $installPhase = 'replacement'
        } else {
            Test-ProjectLaunch -Exe $oldExe -Version $oldVersion
            $installPhase = 'upgrade'
        }
    }
    $stage = "installing and exercising the v$newVersion candidate"
    Install-Project -Installer $newInstaller -Phase $installPhase
    $newExe = Get-InstalledProject -ExpectedVersion $newVersion -MsiExpected $msiExpected
    $newHash = (Get-FileHash -LiteralPath $newExe.FullName).Hash
    if ($hasBaseline -and ($oldExe.FullName -ne $newExe.FullName -or $oldHash -eq $newHash)) {
        Stop-Check 'The candidate did not replace the baseline executable in place.'
    }
    Write-Host "Installed candidate executable SHA-256: $newHash."
    Test-InstalledLicenses -Exe $newExe
    Show-WebView2Runtime -Phase 'After candidate installation'
    if ($CheckJourney) {
        $stage = 'checking the installed user interface'
        if ($hasBaseline) { Stop-Check 'The journey requires a clean profile.' }
        Write-Host "Candidate installer SHA-256: $((Get-FileHash -LiteralPath $newInstaller.FullName).Hash)."
        Test-InstalledJourney -Exe $newExe
    }
    Test-ProjectLaunch -Exe $newExe -Version $newVersion
    if ($legacy) {
        Write-Host "PASS: Windows $oldVersion to $newVersion in-place replacement and candidate workspace verification."
    } elseif ($hasBaseline) {
        Write-Host "PASS: Windows $oldVersion to $newVersion in-place upgrade and workspace verification."
    } else {
        Write-Host "PASS: Fresh Windows $newVersion installation and workspace verification."
    }
} catch {
    # Preserve actionable test messages without echoing paths, command arguments, or raw child output.
    Write-Host "FAIL while $stage."
    if ($_.Exception.Data.Contains('PublicMessage')) {
        Write-Host $_.Exception.Data['PublicMessage']
    } else {
        Write-Host "Unexpected $($_.Exception.GetType().Name) on test line $($_.InvocationInfo.ScriptLineNumber)."
    }
    exit 1
} finally {
    if ($scratch) { Remove-Item -LiteralPath $scratch -Recurse -Force -ErrorAction SilentlyContinue }
}
