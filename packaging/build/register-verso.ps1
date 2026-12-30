# Optional per-user Open With registration for the portable Windows binary.
# Never write the default value of either extension or the UserChoice key.
$ErrorActionPreference = 'Stop'
$binary = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot 'verso.exe')).Path
foreach ($type in @('verso', 'versopack')) {
    $program = "Elcomware.Verso.$type"
    $root = [Microsoft.Win32.Registry]::CurrentUser
    $command = $root.CreateSubKey("Software\Classes\$program\shell\open\command")
    try { $command.SetValue('', ('"{0}" "%1"' -f $binary)) } finally { $command.Dispose() }
    $handlers = $root.CreateSubKey("Software\Classes\.$type\OpenWithProgids")
    try { $handlers.SetValue($program, [byte[]]@(), [Microsoft.Win32.RegistryValueKind]::None) }
    finally { $handlers.Dispose() }
}
