$ErrorActionPreference = 'Stop'
$envFile = Join-Path $PSScriptRoot '.env'
if (Test-Path -LiteralPath $envFile) {
    throw 'Ya existe un archivo .env en la raíz. Conserva sus claves y credenciales.'
}

$rsa = [System.Security.Cryptography.RSA]::Create(2048)
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try {
    $passwordBytes = [byte[]]::new(24)
    $rng.GetBytes($passwordBytes)
    $password = [Convert]::ToBase64String($passwordBytes)
    $settings = @(
        'ADMIN_USERNAME=administrador'
        "ADMIN_PASSWORD=$password"
        "JWT_PRIVATE_KEY=$([Convert]::ToBase64String($rsa.ExportPkcs8PrivateKey()))"
        "JWT_PUBLIC_KEY=$([Convert]::ToBase64String($rsa.ExportSubjectPublicKeyInfo()))"
    )
    $stream = [IO.File]::Open($envFile, 'CreateNew', 'Write', 'None')
    try {
        $writer = [IO.StreamWriter]::new($stream)
        try { $settings | ForEach-Object { $writer.WriteLine($_) } }
        finally { $writer.Dispose() }
    } finally { $stream.Dispose() }
} finally {
    $rng.Dispose()
    $rsa.Dispose()
}
Write-Output 'Configuración local guardada en .env. Para el primer ingreso usa ADMIN_USERNAME y ADMIN_PASSWORD de ese archivo.'
