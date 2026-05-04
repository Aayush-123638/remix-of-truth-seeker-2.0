# Optional local deploy to Supabase (Lovable Cloud users: sync functions + secrets in Lovable instead).
# Requires SUPABASE_ACCESS_TOKEN - not the anon publishable key.
# Create token: https://supabase.com/dashboard/account/tokens
# Add to .env: SUPABASE_ACCESS_TOKEN="sbp_..."

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $root ".env"

function Import-DotEnv {
  param([string]$Path)
  if (-not (Test-Path $Path)) { return }
  Get-Content $Path | ForEach-Object {
    $line = $_.Trim()
    if ($line -eq "" -or $line.StartsWith("#")) { return }
    $eq = $line.IndexOf("=")
    if ($eq -lt 1) { return }
    $key = $line.Substring(0, $eq).Trim()
    $val = $line.Substring($eq + 1).Trim()
    if (($val.StartsWith('"') -and $val.EndsWith('"')) -or ($val.StartsWith("'") -and $val.EndsWith("'"))) {
      $val = $val.Substring(1, $val.Length - 2)
    }
    Set-Item -Path "env:$key" -Value $val
  }
}

Import-DotEnv $envFile

$ref = "jzejwcrxjgprrwgasghx"
if (-not $env:SUPABASE_ACCESS_TOKEN) {
  Write-Error 'Missing SUPABASE_ACCESS_TOKEN. Add it to .env (Supabase Dashboard - Account - Access Tokens) then run: npm run supabase:deploy'
}

Push-Location $root
try {
  $secretArgs = @()
  if ($env:GROQ_API_KEY) { $secretArgs += "GROQ_API_KEY=$($env:GROQ_API_KEY)" }
  if ($env:WHOISXML_API_KEY) { $secretArgs += "WHOISXML_API_KEY=$($env:WHOISXML_API_KEY)" }
  if ($secretArgs.Count -gt 0) {
    Write-Host "Setting Supabase function secrets ($($secretArgs.Count) key(s))..."
    & npx --yes supabase@latest secrets set --project-ref $ref @secretArgs
  } else {
    Write-Host "No GROQ_API_KEY or WHOISXML_API_KEY in .env - skipping secrets set (use Dashboard - Edge Functions - Secrets if needed)."
  }

  Write-Host "Deploying analyze-news..."
  & npx --yes supabase@latest functions deploy analyze-news --project-ref $ref
  Write-Host "Deploying analyze-phishing..."
  & npx --yes supabase@latest functions deploy analyze-phishing --project-ref $ref
  Write-Host "Done."
}
finally {
  Pop-Location
}
