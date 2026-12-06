<#
  Local preview server + project editor backend. Never deployed (Jekyll skips "_" folders).

  Usage (from the repo root or anywhere):
    powershell -ExecutionPolicy Bypass -File _admin\serve.ps1            # opens the editor
    powershell -ExecutionPolicy Bypass -File _admin\serve.ps1 -NoBrowser
    powershell -ExecutionPolicy Bypass -File _admin\serve.ps1 -Port 8090

  Serves the site at http://localhost:<Port>/ and the editor at /_admin/.
  If the port is taken by another program, the next free port is used (shown on start).
  Write endpoints only accept requests from this origin with the per-session token,
  and only touch data/projects.json and images/projects/**.
#>
param([int]$Port = 8080, [switch]$NoBrowser)

$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$Token = [guid]::NewGuid().ToString('N')

$Mime = @{
  '.html'='text/html; charset=utf-8'; '.css'='text/css; charset=utf-8'; '.js'='text/javascript; charset=utf-8'
  '.json'='application/json; charset=utf-8'; '.svg'='image/svg+xml'; '.png'='image/png'; '.jpg'='image/jpeg'
  '.jpeg'='image/jpeg'; '.webp'='image/webp'; '.gif'='image/gif'; '.ico'='image/x-icon'; '.pdf'='application/pdf'
  '.md'='text/plain; charset=utf-8'; '.txt'='text/plain; charset=utf-8'; '.woff2'='font/woff2'
}

function Send($ctx, [int]$code, [byte[]]$bytes, [string]$type) {
  $res = $ctx.Response
  $res.StatusCode = $code
  if ($type) { $res.ContentType = $type }
  $res.Headers['Cache-Control'] = 'no-store'
  if ($ctx.Request.HttpMethod -eq 'HEAD') { $res.OutputStream.Close(); return }
  $res.ContentLength64 = $bytes.Length
  if ($bytes.Length) { $res.OutputStream.Write($bytes, 0, $bytes.Length) }
  $res.OutputStream.Close()
}
function SendText($ctx, [int]$code, [string]$text, [string]$type = 'text/plain; charset=utf-8') {
  Send $ctx $code ([Text.Encoding]::UTF8.GetBytes($text)) $type
}
function SendJson($ctx, [int]$code, $obj) {
  SendText $ctx $code ($obj | ConvertTo-Json -Compress -Depth 5) 'application/json; charset=utf-8'
}

# Resolve a site-relative path safely inside $Root. Returns $null if it escapes.
function SafePath([string]$rel) {
  $rel = [Uri]::UnescapeDataString($rel).TrimStart('/').Replace('/', '\')
  $full = [IO.Path]::GetFullPath((Join-Path $Root $rel))
  if (-not $full.StartsWith($Root, [StringComparison]::OrdinalIgnoreCase)) { return $null }
  return $full
}
function IsWritable([string]$rel) {
  $rel = $rel.TrimStart('/').Replace('\', '/')
  return ($rel -eq 'data/projects.json') -or ($rel -match '^images/projects/[a-z0-9-]+/[a-z0-9._-]+\.(jpg|jpeg|png|webp)$')
}
function ReadBody($req) {
  $ms = New-Object IO.MemoryStream
  $req.InputStream.CopyTo($ms)
  return $ms.ToArray()
}

# Take the requested port, or the next free one if something else (e.g. a VS Code
# live-server extension) already has it.
$listener = $null
for ($p = $Port; $p -lt $Port + 20; $p++) {
  if (Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue) { continue }
  $try = New-Object Net.HttpListener
  $try.Prefixes.Add("http://localhost:$p/")
  try { $try.Start(); $listener = $try; break } catch { $try.Close() }
}
if (-not $listener) { Write-Host "  No free port between $Port and $($Port + 19)." -ForegroundColor Red; exit 1 }
if ($p -ne $Port) { Write-Host "  Port $Port is in use by another program, using $p instead." -ForegroundColor DarkYellow }
$Port = $p
$SiteOrigin = "http://localhost:$Port"
Write-Host ""
Write-Host "  Site    $SiteOrigin/" -ForegroundColor Gray
Write-Host "  Editor  $SiteOrigin/_admin/" -ForegroundColor Yellow
Write-Host "  Root    $Root" -ForegroundColor DarkGray
Write-Host "  Ctrl+C to stop." -ForegroundColor DarkGray
Write-Host ""
if (-not $NoBrowser) { Start-Process "$SiteOrigin/_admin/" }

try {
  while ($listener.IsListening) {
    # Wait in short slices instead of a blocking GetContext(), so Ctrl+C can stop the script.
    $pending = $listener.GetContextAsync()
    while (-not $pending.AsyncWaitHandle.WaitOne(200)) { }
    $ctx = $pending.GetAwaiter().GetResult()
    $req = $ctx.Request
    $path = $req.Url.AbsolutePath
    try {
      # ---------- Editor API ----------
      if ($path.StartsWith('/__api/')) {
        $reqOrigin = $req.Headers['Origin']
        if ($path -eq '/__api/token' -and $req.HttpMethod -eq 'GET') {
          # Same-origin fetches send no Origin on GET in some browsers; reject cross-site ones that do.
          if ($reqOrigin -and $reqOrigin -ne $SiteOrigin) { SendText $ctx 403 'Forbidden'; continue }
          SendJson $ctx 200 @{ token = $Token }; continue
        }
        if ($reqOrigin -ne $SiteOrigin -or $req.Headers['X-Editor-Token'] -ne $Token) { SendText $ctx 403 'Forbidden'; continue }

        $rel = $req.QueryString['path']
        if (-not $rel -or -not (IsWritable $rel)) { SendText $ctx 400 "Path not allowed: $rel"; continue }
        $full = SafePath $rel
        if (-not $full) { SendText $ctx 400 'Bad path'; continue }

        if ($path -eq '/__api/file' -and $req.HttpMethod -eq 'PUT') {
          $bytes = ReadBody $req
          if ($rel -eq 'data/projects.json') {
            # Validate JSON before overwriting; keep one backup.
            $null = [Text.Encoding]::UTF8.GetString($bytes) | ConvertFrom-Json
            if (Test-Path $full) { Copy-Item $full "$full.bak" -Force }
          }
          New-Item -ItemType Directory -Force (Split-Path $full) | Out-Null
          [IO.File]::WriteAllBytes($full, $bytes)
          Write-Host ("  wrote  {0} ({1:N0} bytes)" -f $rel, $bytes.Length) -ForegroundColor Green
          SendJson $ctx 200 @{ ok = $true; path = $rel }; continue
        }
        if ($path -eq '/__api/file' -and $req.HttpMethod -eq 'DELETE') {
          if ($rel -eq 'data/projects.json') { SendText $ctx 400 'Refusing to delete project data'; continue }
          if (Test-Path $full) { Remove-Item $full -Force; Write-Host "  deleted $rel" -ForegroundColor DarkYellow }
          $dir = Split-Path $full
          if ((Test-Path $dir) -and -not (Get-ChildItem $dir -Force)) { Remove-Item $dir -Force }
          SendJson $ctx 200 @{ ok = $true }; continue
        }
        SendText $ctx 405 'Method not allowed'; continue
      }

      # ---------- Static files ----------
      if ($req.HttpMethod -ne 'GET' -and $req.HttpMethod -ne 'HEAD') { SendText $ctx 405 'Method not allowed'; continue }
      $full = SafePath $path
      if ($full -and (Test-Path $full -PathType Container)) { $full = Join-Path $full 'index.html' }
      if (-not $full -or -not (Test-Path $full -PathType Leaf)) { SendText $ctx 404 "Not found: $path"; continue }
      $ext = [IO.Path]::GetExtension($full).ToLower()
      $type = $Mime[$ext]; if (-not $type) { $type = 'application/octet-stream' }
      if ($req.HttpMethod -eq 'HEAD') { $ctx.Response.ContentType = $type; $ctx.Response.ContentLength64 = (Get-Item $full).Length; $ctx.Response.OutputStream.Close(); continue }
      Send $ctx 200 ([IO.File]::ReadAllBytes($full)) $type
    } catch {
      Write-Host "  error  $path  $($_.Exception.Message)" -ForegroundColor Red
      try { SendText $ctx 500 $_.Exception.Message } catch {}
    }
  }
} finally {
  $listener.Stop()
  $listener.Close()
  Write-Host "  Stopped." -ForegroundColor DarkGray
}
