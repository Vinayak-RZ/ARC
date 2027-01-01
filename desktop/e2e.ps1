<#
End-to-end check of the real desktop app on Windows. Nothing is mocked: it presses the buttons of the
Tauri window and of the system folder picker through UI Automation, then looks at the files on disk.

  cargo build --manifest-path desktop/src-tauri/Cargo.toml
  powershell -File desktop/e2e.ps1 -Folder <folder> -Server <electrical-engineer.exe> [-Shot out.png]

For an installed Arc, which carries its own server, pass -Exe <its arc-desktop.exe> and no -Server.

The folder needs a lecture3.pdf with the line "A 24 V source drives a 6 ohm resistor. Find the current."
#>
param([Parameter(Mandatory)][string]$Folder, [string]$Server, [string]$Shot, [string]$Exe)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Drawing
Add-Type -Namespace Win -Name Api -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr dc, uint flags);
[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr SendMessage(IntPtr h, uint msg, IntPtr w, string text);
[DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
'@
[void][Win.Api]::SetProcessDPIAware()
$AE = [System.Windows.Automation.AutomationElement]
$Down = [System.Windows.Automation.TreeScope]::Descendants
$Type = [System.Windows.Automation.ControlType]
$Folder = (Resolve-Path $Folder).Path
if ($Server) { $Server = (Resolve-Path $Server).Path }
if (-not $Exe) { $Exe = "$PSScriptRoot/src-tauri/target/debug/arc-desktop.exe" }
$Exe = (Resolve-Path $Exe).Path
$Pdf = Join-Path $Folder 'lecture3.pdf'
$Base = Join-Path ([IO.Path]::GetTempPath()) ("arc-shell-" + [Guid]::NewGuid().ToString('N').Substring(0, 8))
# With no Desktop in its home, the system picker opens with "Location is not available".
[void](New-Item -ItemType Directory "$Base\home\Desktop", "$Base\home\Documents", "$Base\home\Downloads")

function Assert-That($ok, $what) { if (-not $ok) { throw "FAILED: $what" }; Write-Output "ok   $what" }

function Wait-For($what, [scriptblock]$probe, $seconds = 40) {
    $until = (Get-Date).AddSeconds($seconds)
    do {
        try { $hit = & $probe } catch { $hit = $null }
        if ($hit) { return $hit }
        Start-Sleep -Milliseconds 250
    } while ((Get-Date) -lt $until)
    throw "FAILED: timed out waiting for $what"
}

function Find-Element($root, $type, [string]$like) {
    $cond = New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, $type)
    foreach ($el in $root.FindAll($Down, $cond)) { if ($el.Current.Name -like $like) { return $el } }
}

function Test-Shown([string]$words) {
    $c = New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, $Type::Document)
    $text = $script:Window.FindFirst($Down, $c).GetCurrentPattern([System.Windows.Automation.TextPattern]::Pattern)
    $text.DocumentRange.GetText(-1).Contains($words)
}

function Invoke-Element($what, $root, [string]$like) {
    $el = Wait-For "button '$what'" { $e = Find-Element $root $Type::Button $like; if ($e -and $e.Current.IsEnabled) { $e } }
    $el.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
}

function Start-Arc {
    $psi = New-Object System.Diagnostics.ProcessStartInfo $Exe
    $psi.UseShellExecute = $false
    $psi.EnvironmentVariables['USERPROFILE'] = "$Base\home"
    $psi.EnvironmentVariables['ARC_HOME'] = "$Base/arc"
    if ($Server) { $psi.EnvironmentVariables['ARC_SERVER'] = $Server }
    $psi.EnvironmentVariables['EE_NO_SEED'] = '1'
    $psi.EnvironmentVariables['WEBVIEW2_USER_DATA_FOLDER'] = "$Base/webview"
    $script:App = [System.Diagnostics.Process]::Start($psi)
    [void](Wait-For 'the Arc window' { $script:App.Refresh(); $script:App.MainWindowHandle -ne 0 })
    $script:Window = $AE::FromHandle($script:App.MainWindowHandle)
    [void](Wait-For 'Arc to load' { Find-Element $script:Window $Type::Button 'Workspaces' })
}

function Get-Port {
    $all = Get-CimInstance Win32_Process
    $ids = @($script:App.Id)
    for ($i = 0; $i -lt 4; $i++) { $ids += ($all | Where-Object { $ids -contains $_.ParentProcessId }).ProcessId }
    (Get-NetTCPConnection -State Listen -LocalAddress 127.0.0.1 | Where-Object { $ids -contains $_.OwningProcess } | Select-Object -First 1).LocalPort
}

function Test-Up($port) {
    try { (Invoke-WebRequest "http://127.0.0.1:$port/api/health" -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200 } catch { $false }
}

function Save-Shot($path) {
    $r = $script:Window.Current.BoundingRectangle
    $bmp = New-Object System.Drawing.Bitmap ([int]$r.Width), ([int]$r.Height)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $dc = $g.GetHdc()
    [void][Win.Api]::PrintWindow($script:App.MainWindowHandle, $dc, 2)
    $g.ReleaseHdc($dc)
    $bmp.Save($path)
}

try {
    if (Test-Path "$Pdf.arc.json") { throw "FAILED: $Pdf.arc.json is already there; use a fresh folder" }
    $before = (Get-FileHash $Pdf).Hash
    Start-Arc
    $port = Get-Port
    try { Invoke-WebRequest "http://127.0.0.1:$port/api/workspaces" -UseBasicParsing | Out-Null; $code = 200 } catch { $code = [int]$_.Exception.Response.StatusCode }
    Assert-That ($code -eq 403) 'another program cannot read workspaces'

    Invoke-Element 'Workspaces' $Window 'Workspaces'
    Invoke-Element 'Open a folder' $Window 'Open a folder'
    $dialog = Wait-For 'the system folder picker' {
        $c = New-Object System.Windows.Automation.PropertyCondition($AE::NameProperty, 'Open a workspace folder')
        $found = $AE::RootElement.FindFirst([System.Windows.Automation.TreeScope]::Children, $c)
        if ($found) { $found } else { $Window.FindFirst($Down, $c) }
    }
    # The picker's own field and button are plain Win32 controls: set the text, then click.
    function Find-Control($id, $class) {
        $c = New-Object System.Windows.Automation.AndCondition(
            (New-Object System.Windows.Automation.PropertyCondition($AE::AutomationIdProperty, $id)),
            (New-Object System.Windows.Automation.PropertyCondition($AE::ClassNameProperty, $class)))
        [IntPtr](Wait-For "the picker's $class" { $dialog.FindFirst($Down, $c).Current.NativeWindowHandle })
    }
    [void][Win.Api]::SendMessage((Find-Control '1152' 'Edit'), 0x000C, [IntPtr]::Zero, $Folder)
    [void][Win.Api]::PostMessage((Find-Control '1' 'Button'), 0x00F5, [IntPtr]::Zero, [IntPtr]::Zero)
    Invoke-Element 'lecture3.pdf' $Window 'lecture3.pdf*'
    Assert-That $true 'the system picker opened the folder and the PDF is listed'

    # Select the sentence on the page, the way assistive software does.
    # A page that is still rendering drops the selection, so select again until the form appears.
    # (TextPattern.FindText returns wrong offsets in WebView2, so go through the line's own element.)
    $rights = Wait-For 'the rights checkbox' {
        $c = New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, $Type::Document)
        $text = $Window.FindFirst($Down, $c).GetCurrentPattern([System.Windows.Automation.TextPattern]::Pattern)
        $text.RangeFromChild((Find-Element $Window $Type::Text 'A 24 V source*')).Select()
        Start-Sleep -Milliseconds 700
        Find-Element $Window $Type::CheckBox 'I have the right*'
    } 15
    $rights.GetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern).Toggle()
    Invoke-Element 'Solve this' $Window 'Solve this'
    $side = Wait-For 'the sidecar' { if (Test-Path "$Pdf.arc.json") { Get-Content "$Pdf.arc.json" -Raw -Encoding UTF8 | ConvertFrom-Json } }
    Assert-That ($side.entries[-1].result.value -eq 4 -and -not $side.entries[-1].result.unchecked) 'the sidecar holds a verified 4 A'
    Assert-That ((Get-FileHash $Pdf).Hash -eq $before) 'the PDF is unchanged'
    [void](Wait-For 'the Verified badge' { Test-Shown 'Verified' })
    if ($Shot) { Save-Shot $Shot }

    # A crash, not a polite close: the server must still go away.
    $App.Kill(); $App.WaitForExit()
    [void](Wait-For 'the server to exit' { -not (Test-Up $port) } 10)
    Assert-That $true 'the server exits with the window'

    Start-Arc
    Invoke-Element 'Workspaces' $Window 'Workspaces'
    Invoke-Element 'the recent folder' $Window "$(Split-Path $Folder -Leaf)*"
    Invoke-Element 'lecture3.pdf' $Window 'lecture3.pdf *'
    [void](Wait-For 'the saved result' { Test-Shown 'Verified' })
    Assert-That $true 'after a restart the workspace, its files and the result are there'
    Write-Output 'desktop app: pass'
}
catch {
    # What the page held when it failed: the PDF line, and what was selected.
    try {
        $line = Find-Element $Window $Type::Text 'A 24 V source*'
        Write-Output "line element: $(if ($line) { $line.Current.Name } else { 'not found' })"
        $c = New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, $Type::Document)
        $picked = $Window.FindFirst($Down, $c).GetCurrentPattern([System.Windows.Automation.TextPattern]::Pattern).GetSelection()
        Write-Output "selected text: $(($picked | ForEach-Object { $_.GetText(-1) }) -join ' | ')"
        $c = New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, $Type::Text)
        foreach ($el in $Window.FindAll($Down, $c)) { if ($el.Current.Name -like '*could not*') { Write-Output "shown: $($el.Current.Name)" } }
    } catch { Write-Output "could not read the page: $_" }
    if ($Shot -and $App -and -not $App.HasExited) { Save-Shot $Shot }
    throw
}
finally {
    if ($App -and -not $App.HasExited) { $App.Kill() }
}
