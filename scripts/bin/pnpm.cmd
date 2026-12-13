@echo off
rem Use the same Node runtime for nested workspace scripts as common.ps1.
node "%STUDENTMART_PNPM_ENTRY%" %*
