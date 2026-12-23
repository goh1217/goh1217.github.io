# Speaks each job in a JSON file with a voice installed in Windows. Jobs: [{ voice, rate, text, out }]
param([string]$Jobs)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[void][Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime]
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0].MakeGenericMethod([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
$voices = @{}; foreach ($v in [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices) { $voices[$v.DisplayName.Replace('Microsoft ', '')] = $v }
$s = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
foreach ($j in (Get-Content -Raw -Encoding UTF8 $Jobs | ConvertFrom-Json)) {
  if (-not $voices[$j.voice]) { throw "This computer has no voice called $($j.voice)" }
  $s.Voice = $voices[$j.voice]; $s.Options.SpeakingRate = $j.rate
  $t = $asTask.Invoke($null, @($s.SynthesizeTextToStreamAsync($j.text))); $t.Wait()
  $in = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($t.Result); $f = [IO.File]::Create($j.out); $in.CopyTo($f); $f.Close(); $in.Dispose()
}
