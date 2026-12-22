# Seeds a demo project for Tripwire: creates the Payments (PAY) project if it is missing, then creates
# open epics and moves their due dates, so every move is recorded in Jira's real history.
#
# It does NOT fake past work. Jira does not allow backdating created or resolved dates, so finished
# history comes from the labelled fictional sample inside the app ("Your data" tab).
#
# Run it yourself:  powershell -ExecutionPolicy Bypass -File scripts\seed-demo.ps1
# It asks for your Atlassian email and an API token (https://id.atlassian.com/manage-profile/security/api-tokens).
# The token is only kept in memory for this run and is never written to disk.

param(
  [string]$Site = 'https://one-atlas-dlkx.atlassian.net',
  [string]$ProjectKey = 'PAY',
  [string]$ProjectName = 'Payments'
)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$email = Read-Host 'Atlassian account email'
$secure = Read-Host 'API token (input hidden)' -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
$token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
$auth = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes("${email}:${token}"))
$token = $null
$headers = @{ Authorization = "Basic $auth"; Accept = 'application/json' }

function Invoke-Jira([string]$Method, [string]$Path, $Body = $null) {
  $req = @{ Method = $Method; Uri = "$Site$Path"; Headers = $headers }
  if ($null -ne $Body) {
    $req.ContentType = 'application/json; charset=utf-8'
    $req.Body = [Text.Encoding]::UTF8.GetBytes(($Body | ConvertTo-Json -Depth 8))
  }
  Invoke-RestMethod @req
}

function Get-JiraError($err) {
  try {
    $reader = New-Object IO.StreamReader($err.Exception.Response.GetResponseStream())
    return $reader.ReadToEnd()
  } catch { return $err.Exception.Message }
}

# 1. Who am I (also checks the credentials)
try { $me = Invoke-Jira GET '/rest/api/3/myself' }
catch { Write-Host "Login failed. Check the email and token. $(Get-JiraError $_)" -ForegroundColor Red; exit 1 }
Write-Host "Signed in as $($me.displayName)"

# 2. Project: use it if it exists, otherwise create a team-managed Scrum project
$project = $null
try { $project = Invoke-Jira GET "/rest/api/3/project/$ProjectKey" } catch { }
if (-not $project) {
  Write-Host "Creating project $ProjectName ($ProjectKey)..."
  try {
    Invoke-Jira POST '/rest/api/3/project' @{
      key = $ProjectKey; name = $ProjectName; projectTypeKey = 'software'
      projectTemplateKey = 'com.pyxis.greenhopper.jira:gh-simplified-agility-scrum'
      leadAccountId = $me.accountId
    } | Out-Null
    Start-Sleep -Seconds 5
    $project = Invoke-Jira GET "/rest/api/3/project/$ProjectKey"
  } catch {
    Write-Host "Could not create the project: $(Get-JiraError $_)" -ForegroundColor Red
    Write-Host "Create it by hand (Create project > Scrum > Team-managed, name $ProjectName, key $ProjectKey) and run this again."
    exit 1
  }
}
Write-Host "Project: $($project.name) ($($project.key))"

# 3. Epic issue type, and whether Due date can be set on it
$meta = Invoke-Jira GET "/rest/api/3/issue/createmeta/$ProjectKey/issuetypes"
$types = if ($meta.issueTypes) { $meta.issueTypes } else { $meta.values }
$epic = $types | Where-Object { $_.name -eq 'Epic' } | Select-Object -First 1
if (-not $epic) { Write-Host "No Epic work type in $ProjectKey. Types found: $(($types | ForEach-Object name) -join ', ')" -ForegroundColor Red; exit 1 }
$fieldMeta = Invoke-Jira GET "/rest/api/3/issue/createmeta/$ProjectKey/issuetypes/$($epic.id)"
$fields = if ($fieldMeta.fields) { $fieldMeta.fields } else { $fieldMeta.values }
if (-not ($fields | Where-Object { $_.fieldId -eq 'duedate' -or $_.key -eq 'duedate' })) {
  Write-Host "Warning: Due date is not on the Epic create screen in $ProjectKey. Trying anyway." -ForegroundColor Yellow
}

# 4. Open epics and their due date history. The first date is the promise; each later date is a move.
$epics = @(
  @{ summary = 'Migrate payments gateway';      trail = @('2026-12-30', '2027-01-15', '2027-02-10') },
  @{ summary = 'Refund API v2';                 trail = @('2027-01-08', '2027-01-22') },
  @{ summary = 'Checkout fraud rules engine';   trail = @('2027-01-12', '2027-01-26') },
  @{ summary = 'PCI DSS audit evidence pack';   trail = @('2027-01-31') },
  @{ summary = 'Multi-currency payouts';        trail = @('2027-02-20') }
)

foreach ($e in $epics) {
  $jql = "project = $ProjectKey AND issuetype = Epic AND summary ~ `"$($e.summary)`""
  $found = Invoke-Jira POST '/rest/api/3/search/jql' @{ jql = $jql; fields = @('summary'); maxResults = 5 }
  if ($found.issues | Where-Object { $_.fields.summary -eq $e.summary }) {
    Write-Host "Skip: '$($e.summary)' already exists"
    continue
  }
  try {
    $created = Invoke-Jira POST '/rest/api/3/issue' @{ fields = @{
      project = @{ key = $ProjectKey }; issuetype = @{ id = $epic.id }; summary = $e.summary; duedate = $e.trail[0]
    } }
  } catch { Write-Host "Could not create '$($e.summary)': $(Get-JiraError $_)" -ForegroundColor Red; continue }
  Write-Host "Created $($created.key) '$($e.summary)' due $($e.trail[0])"
  for ($i = 1; $i -lt $e.trail.Count; $i++) {
    Start-Sleep -Seconds 2   # separate history entries
    try {
      Invoke-Jira PUT "/rest/api/3/issue/$($created.key)" @{ fields = @{ duedate = $e.trail[$i] } } | Out-Null
      Write-Host "   moved to $($e.trail[$i])"
    } catch { Write-Host "   could not move to $($e.trail[$i]): $(Get-JiraError $_)" -ForegroundColor Red }
  }
}

$auth = $null; $headers = $null
Write-Host ''
Write-Host "Done. Open $Site/browse/$ProjectKey-1 , click the project name in the breadcrumb, then More > Tripwire > Broken promises > Refresh." -ForegroundColor Green
