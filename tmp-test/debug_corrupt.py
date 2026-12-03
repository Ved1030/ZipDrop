import sys, json, subprocess
r = subprocess.run([sys.executable, r'D:\Projects\ZipDrop\backend\compression\pdf_compressor.py', 't_corrupt.pdf', 'o11.pdf', 'target', 'medium', '100', '0', '0'], capture_output=True, text=True, timeout=60)
print('RC', r.returncode)
print('STDOUT', repr(r.stdout[:1500]))
print('STDERR', repr(r.stderr[:500]))
