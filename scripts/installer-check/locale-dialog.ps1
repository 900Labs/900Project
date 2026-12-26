param(
    [Parameter(Mandatory)] [ValidateSet('AssertClean', 'AssertLoopback', 'DismissPicker')] [string] $Action,
    [Parameter(Mandatory)] [ValidateRange(1, 65535)] [int] $CdpPort,
    [int] $AppProcessId,
    [string] $ProfilePath,
    [string] $Title
)

$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -cne 'true' -or $env:RUNNER_ENVIRONMENT -cne 'github-hosted') {
    throw 'The Windows native smoke requires a GitHub-hosted runner.'
}

if ($Action -eq 'AssertClean') {
    # The Rust directories crate resolves this device data path through a Windows known folder.
    $appData = [Environment]::GetFolderPath('ApplicationData')
    if (-not $appData -or (Test-Path -LiteralPath (Join-Path $appData '900labs\900Project\data'))) {
        throw 'A fresh application data profile is required.'
    }
    if (Get-NetTCPConnection -LocalPort $CdpPort -State Listen -ErrorAction SilentlyContinue) {
        throw 'The CDP port is already in use.'
    }
    exit 0
}

if ($AppProcessId -le 0) { throw 'The launched application process ID is required.' }

if ($Action -eq 'AssertLoopback') {
    if (-not $ProfilePath) { throw 'The private WebView2 profile is required.' }
    $watch = [Diagnostics.Stopwatch]::StartNew()
    do {
        $null = Get-Process -Id $AppProcessId
        $listeners = @(Get-NetTCPConnection -LocalPort $CdpPort -State Listen -ErrorAction SilentlyContinue)
        if ($listeners.Count) { break }
        Start-Sleep -Milliseconds 250
    } while ($watch.Elapsed.TotalSeconds -lt 35)
    if (-not $listeners.Count) { throw 'The CDP port did not open.' }
    foreach ($listener in $listeners) {
        if ($listener.LocalAddress -notin '127.0.0.1', '::1') {
            throw 'The CDP port is not restricted to loopback.'
        }
        $owner = Get-CimInstance Win32_Process -Filter ('ProcessId = {0}' -f $listener.OwningProcess)
        if ($owner.Name -ine 'msedgewebview2.exe' -or
            [string]$owner.CommandLine -notmatch [regex]::Escape($ProfilePath)) {
            throw 'The CDP port does not belong to the private WebView2 instance.'
        }
    }
    exit 0
}

if (-not $Title) { throw 'The expected picker title is required.' }

Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;

// The native union includes fields solely to match the Win32 layout.
#pragma warning disable 0649

public static class LocalePicker {
    private delegate bool WindowVisitor(IntPtr window, IntPtr data);
    [DllImport("user32.dll")] private static extern bool EnumWindows(WindowVisitor visitor, IntPtr data);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr window, StringBuilder text, int length);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetClassName(IntPtr window, StringBuilder name, int length);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] private static extern uint SendInput(uint count, [In] Input[] inputs, int size);

    [StructLayout(LayoutKind.Sequential)]
    private struct Input {
        public uint Type;
        public InputData Data;
    }

    [StructLayout(LayoutKind.Explicit)]
    private struct InputData {
        [FieldOffset(0)] public KeyboardInput Keyboard;
        // INPUT is sized for its largest member, MOUSEINPUT.
        [FieldOffset(0)] public MouseInput Mouse;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct KeyboardInput {
        public ushort VirtualKey;
        public ushort ScanCode;
        public uint Flags;
        public uint Time;
        public UIntPtr ExtraInfo;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct MouseInput {
        public int Dx;
        public int Dy;
        public uint MouseData;
        public uint Flags;
        public uint Time;
        public UIntPtr ExtraInfo;
    }

    public static IntPtr Find(uint expectedProcess, string expectedTitle) {
        IntPtr result = IntPtr.Zero;
        EnumWindows((window, data) => {
            uint process;
            GetWindowThreadProcessId(window, out process);
            if (process != expectedProcess || !IsWindowVisible(window)) return true;
            var name = new StringBuilder(32);
            GetClassName(window, name, name.Capacity);
            if (name.ToString() != "#32770") return true;
            var text = new StringBuilder(256);
            GetWindowText(window, text, text.Capacity);
            if (text.ToString() != expectedTitle) return true;
            result = window;
            return false;
        }, IntPtr.Zero);
        return result;
    }

    public static bool SendEscape(IntPtr window) {
        if (GetForegroundWindow() != window) return false;
        const uint InputKeyboard = 1;
        const ushort Escape = 0x1B;
        const uint KeyUp = 0x0002;
        var inputs = new[] {
            new Input { Type = InputKeyboard, Data = new InputData {
                Keyboard = new KeyboardInput { VirtualKey = Escape },
            } },
            new Input { Type = InputKeyboard, Data = new InputData {
                Keyboard = new KeyboardInput { VirtualKey = Escape, Flags = KeyUp },
            } },
        };
        return SendInput((uint)inputs.Length, inputs, Marshal.SizeOf(typeof(Input))) == (uint)inputs.Length;
    }
}
'@

$watch = [Diagnostics.Stopwatch]::StartNew()
do {
    $picker = [LocalePicker]::Find($AppProcessId, $Title)
    if ($picker -ne [IntPtr]::Zero) { break }
    Start-Sleep -Milliseconds 250
} while ($watch.Elapsed.TotalSeconds -lt 15)
if ($picker -eq [IntPtr]::Zero) { exit 21 }

if ([LocalePicker]::GetForegroundWindow() -ne $picker) {
    $null = [LocalePicker]::SetForegroundWindow($picker)
    Start-Sleep -Milliseconds 250
}
if ([LocalePicker]::GetForegroundWindow() -ne $picker) {
    exit 22
}
if (-not [LocalePicker]::SendEscape($picker)) { exit 23 }
$watch.Restart()
while ([LocalePicker]::Find($AppProcessId, $Title) -ne [IntPtr]::Zero) {
    if ($watch.Elapsed.TotalSeconds -ge 10) { exit 23 }
    Start-Sleep -Milliseconds 250
}
