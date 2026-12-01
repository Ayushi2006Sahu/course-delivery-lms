$base = "http://localhost:4000/api"

$r = Invoke-RestMethod -Method Post -Uri "$base/auth/login" -ContentType "application/json" -Body '{"email":"instructor@example.com","password":"Instructor123"}'
$global:h = @{ Authorization = "Bearer $($r.token)" }

$l = Invoke-RestMethod -Method Post -Uri "$base/auth/login" -ContentType "application/json" -Body '{"email":"test@example.com","password":"password123"}'
$global:lh = @{ Authorization = "Bearer $($l.token)" }

Write-Host "Ready: `$h = instructor, `$lh = learner"